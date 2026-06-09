import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId, beginTransaction, commitTransaction, rollbackTransaction } from '../lib/database.js'
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery } from '../lib/utils.js'
import { InventoryItem, InventoryAlert, InventoryTransaction, ApiResponse, PaginationParams } from '../lib/types.js'

const router = Router()

const createInventorySchema = z.object({
  sku: z.string().min(1, 'SKU编码不能为空'),
  name: z.string().min(1, '物料名称不能为空'),
  category: z.string().min(1, '分类不能为空'),
  unit: z.string().min(1, '单位不能为空'),
  quantity: z.number().default(0),
  reserved_quantity: z.number().default(0),
  safety_stock: z.number().default(0),
  location: z.string().optional(),
  batch_no: z.string().optional(),
  production_date: z.string().optional(),
  expiry_date: z.string().optional(),
  supplier: z.string().optional(),
  status: z.string().default('normal'),
})

const updateInventorySchema = createInventorySchema.partial()

const inboundSchema = z.object({
  quantity: z.number().positive('入库数量必须大于0'),
  reference_type: z.string().optional(),
  reference_id: z.string().optional(),
  remarks: z.string().optional(),
})

const outboundSchema = z.object({
  quantity: z.number().positive('出库数量必须大于0'),
  reference_type: z.string().optional(),
  reference_id: z.string().optional(),
  remarks: z.string().optional(),
})

function checkAndUpdateAlert(item: InventoryItem): void {
  const availableQuantity = item.quantity - item.reserved_quantity
  const pendingAlerts = query<InventoryAlert>(
    "SELECT * FROM inventory_alerts WHERE item_id = ? AND status = 'pending'",
    [item.id]
  )

  if (availableQuantity <= item.safety_stock) {
    if (pendingAlerts.length === 0) {
      const alertId = generateId()
      const alertLevel = availableQuantity <= item.safety_stock * 0.5 ? 'critical' : 'warning'
      executeAndGetId(
        `INSERT INTO inventory_alerts (
          id, item_id, item_name, type, level, current_quantity, threshold, message, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          alertId,
          item.id,
          item.name,
          'low_stock',
          alertLevel,
          availableQuantity,
          item.safety_stock,
          `库存${availableQuantity}${item.unit}低于安全库存${item.safety_stock}${item.unit}`
        ]
      )
    } else {
      const existingAlert = pendingAlerts[0]
      const alertLevel = availableQuantity <= item.safety_stock * 0.5 ? 'critical' : 'warning'
      execute(
        `UPDATE inventory_alerts SET 
          level = ?, current_quantity = ?, 
          message = ?, created_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [
          alertLevel,
          availableQuantity,
          `库存${availableQuantity}${item.unit}低于安全库存${item.safety_stock}${item.unit}`,
          existingAlert.id
        ]
      )
    }
  } else if (pendingAlerts.length > 0) {
    execute(
      "UPDATE inventory_alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE item_id = ? AND status = 'pending'",
      [item.id]
    )
  }
}

router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { category, status, keyword, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (category && typeof category === 'string') {
      conditions.push('category = ?')
      params.push(category)
    }
    if (status && typeof status === 'string') {
      conditions.push('status = ?')
      params.push(status)
    }
    if (keyword && typeof keyword === 'string') {
      conditions.push('(name LIKE ? OR sku LIKE ? OR supplier LIKE ?)')
      const searchTerm = `%${keyword}%`
      params.push(searchTerm, searchTerm, searchTerm)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM inventory_items ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const items = query<InventoryItem>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    const itemsWithAvailable = items.map(item => ({
      ...item,
      available_quantity: item.quantity - item.reserved_quantity
    }))

    await logSystemAction(
      user.id,
      user.real_name,
      'query_inventory',
      'inventory',
      '查询库存列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: itemsWithAvailable,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse<InventoryItem[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询库存列表失败',
    })
  }
})

router.get('/alerts', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, level, item_id, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (status && typeof status === 'string') {
      conditions.push('status = ?')
      params.push(status)
    }
    if (level && typeof level === 'string') {
      conditions.push('level = ?')
      params.push(level)
    }
    if (item_id && typeof item_id === 'string') {
      conditions.push('item_id = ?')
      params.push(item_id)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM inventory_alerts ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string || 'created_at',
      sortOrder: sortOrder as 'asc' | 'desc' || 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const alerts = query<InventoryAlert>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_inventory_alerts',
      'inventory',
      '查询库存预警列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: alerts,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse<InventoryAlert[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询库存预警列表失败',
    })
  }
})

router.get('/alerts/count', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!

    const pendingCount = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM inventory_alerts WHERE status = 'pending'"
    )
    const criticalCount = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM inventory_alerts WHERE status = 'pending' AND level = 'critical'"
    )
    const warningCount = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM inventory_alerts WHERE status = 'pending' AND level = 'warning'"
    )

    const result = {
      pending: pendingCount[0]?.count || 0,
      critical: criticalCount[0]?.count || 0,
      warning: warningCount[0]?.count || 0,
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_inventory_alert_count',
      'inventory',
      '获取未处理预警数量',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: result,
    } as ApiResponse<{ pending: number; critical: number; warning: number }>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取预警数量失败',
    })
  }
})

router.get('/transactions', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { item_id, type, start_date, end_date, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (item_id && typeof item_id === 'string') {
      conditions.push('item_id = ?')
      params.push(item_id)
    }
    if (type && typeof type === 'string') {
      conditions.push('type = ?')
      params.push(type)
    }
    if (start_date && typeof start_date === 'string') {
      conditions.push('created_at >= ?')
      params.push(start_date)
    }
    if (end_date && typeof end_date === 'string') {
      conditions.push('created_at <= ?')
      params.push(end_date)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM inventory_transactions ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string || 'created_at',
      sortOrder: sortOrder as 'asc' | 'desc' || 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const transactions = query<InventoryTransaction>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_inventory_transactions',
      'inventory',
      '查询出入库流水记录',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: transactions,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse<InventoryTransaction[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询出入库流水记录失败',
    })
  }
})

router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const items = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])

    if (items.length === 0) {
      res.status(404).json({
        success: false,
        error: '库存物料不存在',
      })
      return
    }

    const item = {
      ...items[0],
      available_quantity: items[0].quantity - items[0].reserved_quantity
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_inventory_detail',
      'inventory',
      `获取库存详情: ${item.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: item,
    } as ApiResponse<InventoryItem>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取库存详情失败',
    })
  }
})

router.post('/', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createInventorySchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const existingItem = query<InventoryItem>('SELECT * FROM inventory_items WHERE sku = ?', [validation.data.sku])
    if (existingItem.length > 0) {
      res.status(400).json({
        success: false,
        error: 'SKU编码已存在',
      })
      return
    }

    const id = generateId()
    const {
      sku, name, category, unit, quantity, reserved_quantity, safety_stock,
      location, batch_no, production_date, expiry_date, supplier, status
    } = validation.data

    const available_quantity = quantity - reserved_quantity

    executeAndGetId(
      `INSERT INTO inventory_items (
        id, sku, name, category, unit, quantity, reserved_quantity, available_quantity,
        safety_stock, location, batch_no, production_date, expiry_date, supplier, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, sku, name, category, unit, quantity, reserved_quantity, available_quantity,
        safety_stock, location || null, batch_no || null, production_date || null,
        expiry_date || null, supplier || null, status
      ]
    )

    const newItem = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])[0]
    const itemWithAvailable = {
      ...newItem,
      available_quantity: newItem.quantity - newItem.reserved_quantity
    }

    checkAndUpdateAlert(itemWithAvailable)

    await logSystemAction(
      user.id,
      user.real_name,
      'create_inventory',
      'inventory',
      `新增库存物料: ${name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(itemWithAvailable)
    )

    res.status(201).json({
      success: true,
      data: itemWithAvailable,
      message: '库存物料创建成功',
    } as ApiResponse<InventoryItem>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建库存物料失败',
    })
  }
})

router.put('/:id', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])
    if (existingItems.length === 0) {
      res.status(404).json({
        success: false,
        error: '库存物料不存在',
      })
      return
    }

    const validation = updateInventorySchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    if (validation.data.sku) {
      const duplicateItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE sku = ? AND id != ?', [validation.data.sku, id])
      if (duplicateItems.length > 0) {
        res.status(400).json({
          success: false,
          error: 'SKU编码已存在',
        })
        return
      }
    }

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    for (const [key, value] of Object.entries(validation.data)) {
      if (value !== undefined) {
        updateFields.push(`${key} = ?`)
        updateParams.push(value)
      }
    }

    const quantity = validation.data.quantity !== undefined ? validation.data.quantity : existingItems[0].quantity
    const reservedQuantity = validation.data.reserved_quantity !== undefined ? validation.data.reserved_quantity : existingItems[0].reserved_quantity
    const availableQuantity = quantity - reservedQuantity

    updateFields.push('available_quantity = ?')
    updateParams.push(availableQuantity)
    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE inventory_items SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    const updatedItem = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])[0]
    const itemWithAvailable = {
      ...updatedItem,
      available_quantity: updatedItem.quantity - updatedItem.reserved_quantity
    }

    checkAndUpdateAlert(itemWithAvailable)

    await logSystemAction(
      user.id,
      user.real_name,
      'update_inventory',
      'inventory',
      `更新库存信息: ${itemWithAvailable.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(itemWithAvailable)
    )

    res.json({
      success: true,
      data: itemWithAvailable,
      message: '库存信息更新成功',
    } as ApiResponse<InventoryItem>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新库存信息失败',
    })
  }
})

router.delete('/:id', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])
    if (existingItems.length === 0) {
      res.status(404).json({
        success: false,
        error: '库存物料不存在',
      })
      return
    }

    const item = existingItems[0]

    beginTransaction()
    try {
      execute('DELETE FROM inventory_alerts WHERE item_id = ?', [id])
      execute('DELETE FROM inventory_transactions WHERE item_id = ?', [id])
      execute('DELETE FROM inventory_items WHERE id = ?', [id])
      commitTransaction()
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_inventory',
      'inventory',
      `删除库存物料: ${item.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '库存物料删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除库存物料失败',
    })
  }
})

router.post('/:id/inbound', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const validation = inboundSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const items = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])
    if (items.length === 0) {
      res.status(404).json({
        success: false,
        error: '库存物料不存在',
      })
      return
    }

    const item = items[0]
    const { quantity, reference_type, reference_id, remarks } = validation.data
    const beforeQuantity = item.quantity
    const afterQuantity = item.quantity + quantity
    const availableQuantity = afterQuantity - item.reserved_quantity

    beginTransaction()
    try {
      execute(
        `UPDATE inventory_items SET 
          quantity = ?, available_quantity = ?, 
          last_inbound_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [afterQuantity, availableQuantity, id]
      )

      const transactionId = generateId()
      executeAndGetId(
        `INSERT INTO inventory_transactions (
          id, item_id, type, quantity, before_quantity, after_quantity,
          reference_type, reference_id, operator_id, operator_name, remarks
        ) VALUES (?, ?, 'inbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          transactionId, id, quantity, beforeQuantity, afterQuantity,
          reference_type || null, reference_id || null, user.id, user.real_name, remarks || null
        ]
      )

      commitTransaction()
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }

    const updatedItem = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])[0]
    const itemWithAvailable = {
      ...updatedItem,
      available_quantity: updatedItem.quantity - updatedItem.reserved_quantity
    }

    checkAndUpdateAlert(itemWithAvailable)

    await logSystemAction(
      user.id,
      user.real_name,
      'inventory_inbound',
      'inventory',
      `入库操作: ${item.name} +${quantity}${item.unit}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(itemWithAvailable)
    )

    res.json({
      success: true,
      data: itemWithAvailable,
      message: '入库操作成功',
    } as ApiResponse<InventoryItem>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '入库操作失败',
    })
  }
})

router.post('/:id/outbound', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const validation = outboundSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const items = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])
    if (items.length === 0) {
      res.status(404).json({
        success: false,
        error: '库存物料不存在',
      })
      return
    }

    const item = items[0]
    const availableQuantity = item.quantity - item.reserved_quantity

    if (availableQuantity < validation.data.quantity) {
      res.status(400).json({
        success: false,
        error: `库存不足，可用库存: ${availableQuantity}${item.unit}`,
      })
      return
    }

    const { quantity, reference_type, reference_id, remarks } = validation.data
    const beforeQuantity = item.quantity
    const afterQuantity = item.quantity - quantity
    const newAvailableQuantity = afterQuantity - item.reserved_quantity

    beginTransaction()
    try {
      execute(
        `UPDATE inventory_items SET 
          quantity = ?, available_quantity = ?, 
          last_outbound_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [afterQuantity, newAvailableQuantity, id]
      )

      const transactionId = generateId()
      executeAndGetId(
        `INSERT INTO inventory_transactions (
          id, item_id, type, quantity, before_quantity, after_quantity,
          reference_type, reference_id, operator_id, operator_name, remarks
        ) VALUES (?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          transactionId, id, quantity, beforeQuantity, afterQuantity,
          reference_type || null, reference_id || null, user.id, user.real_name, remarks || null
        ]
      )

      commitTransaction()
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }

    const updatedItem = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [id])[0]
    const itemWithAvailable = {
      ...updatedItem,
      available_quantity: updatedItem.quantity - updatedItem.reserved_quantity
    }

    checkAndUpdateAlert(itemWithAvailable)

    await logSystemAction(
      user.id,
      user.real_name,
      'inventory_outbound',
      'inventory',
      `出库操作: ${item.name} -${quantity}${item.unit}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(itemWithAvailable)
    )

    res.json({
      success: true,
      data: itemWithAvailable,
      message: '出库操作成功',
    } as ApiResponse<InventoryItem>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '出库操作失败',
    })
  }
})

router.post('/alerts/:id/resolve', authenticateToken, requireRoles('admin', 'inventory_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const alerts = query<InventoryAlert>('SELECT * FROM inventory_alerts WHERE id = ?', [id])
    if (alerts.length === 0) {
      res.status(404).json({
        success: false,
        error: '预警记录不存在',
      })
      return
    }

    execute(
      "UPDATE inventory_alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE id = ?",
      [id]
    )

    const updatedAlert = query<InventoryAlert>('SELECT * FROM inventory_alerts WHERE id = ?', [id])[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'resolve_inventory_alert',
      'inventory',
      `标记预警为已处理: ${alerts[0].item_name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id }),
      JSON.stringify(updatedAlert)
    )

    res.json({
      success: true,
      data: updatedAlert,
      message: '预警已标记为已处理',
    } as ApiResponse<InventoryAlert>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '处理预警失败',
    })
  }
})

export default router
