import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId } from '../lib/database.js'
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery, stringifyJSON, parseJSON, formatDateTime } from '../lib/utils.js'
import { ProductionSchedule, Equipment, Product, SalesOrder, InventoryItem, ApiResponse } from '../lib/types.js'

const router = Router()

const createScheduleSchema = z.object({
  order_id: z.string().min(1, '订单ID不能为空'),
  order_no: z.string().min(1, '订单编号不能为空'),
  product_id: z.string().min(1, '产品ID不能为空'),
  product_name: z.string().min(1, '产品名称不能为空'),
  batch_no: z.string().min(1, '批次号不能为空'),
  quantity: z.number().min(1, '数量必须大于0'),
  unit: z.string().min(1, '单位不能为空'),
  priority: z.number().min(1, '优先级必须大于等于1').max(10, '优先级必须小于等于10'),
  raw_material_required: z.string().optional(),
  process_steps: z.string().optional(),
  total_estimated_time: z.number().optional(),
  planned_start_date: z.string().optional(),
  planned_end_date: z.string().optional(),
})

const updateScheduleSchema = z.object({
  order_id: z.string().min(1, '订单ID不能为空').optional(),
  order_no: z.string().min(1, '订单编号不能为空').optional(),
  product_id: z.string().min(1, '产品ID不能为空').optional(),
  product_name: z.string().min(1, '产品名称不能为空').optional(),
  batch_no: z.string().min(1, '批次号不能为空').optional(),
  quantity: z.number().min(1, '数量必须大于0').optional(),
  unit: z.string().min(1, '单位不能为空').optional(),
  priority: z.number().min(1, '优先级必须大于等于1').max(10, '优先级必须小于等于10').optional(),
  raw_material_required: z.string().optional(),
  process_steps: z.string().optional(),
  total_estimated_time: z.number().optional(),
  planned_start_date: z.string().optional(),
  planned_end_date: z.string().optional(),
  status: z.string().optional(),
})

const approveSchema = z.object({
  action: z.enum(['approve', 'reject'], { message: '审批操作只能是approve或reject' }),
  comments: z.string().optional(),
})

const generateSchema = z.object({
  start_date: z.string().min(1, '开始日期不能为空'),
  end_date: z.string().min(1, '结束日期不能为空'),
})

const equipmentSchema = z.object({
  code: z.string().min(1, '设备编号不能为空'),
  name: z.string().min(1, '设备名称不能为空'),
  type: z.string().min(1, '设备类型不能为空'),
  model: z.string().optional(),
  location: z.string().optional(),
  status: z.string().min(1, '设备状态不能为空'),
  daily_available_hours: z.number().min(0, '日可用工时不能为负数'),
})

const equipmentUpdateSchema = z.object({
  code: z.string().min(1, '设备编号不能为空').optional(),
  name: z.string().min(1, '设备名称不能为空').optional(),
  type: z.string().min(1, '设备类型不能为空').optional(),
  model: z.string().optional(),
  location: z.string().optional(),
  status: z.string().optional(),
  daily_available_hours: z.number().min(0, '日可用工时不能为负数').optional(),
})

const productSchema = z.object({
  code: z.string().min(1, '产品编号不能为空'),
  name: z.string().min(1, '产品名称不能为空'),
  category: z.string().optional(),
  spec: z.string().optional(),
  unit: z.string().optional(),
  price: z.number().optional(),
  raw_material_requirements: z.string().optional(),
  process_flow: z.string().optional(),
  quality_standard: z.string().optional(),
})

const productUpdateSchema = z.object({
  code: z.string().min(1, '产品编号不能为空').optional(),
  name: z.string().min(1, '产品名称不能为空').optional(),
  category: z.string().optional(),
  spec: z.string().optional(),
  unit: z.string().optional(),
  price: z.number().optional(),
  raw_material_requirements: z.string().optional(),
  process_flow: z.string().optional(),
  quality_standard: z.string().optional(),
})

router.get('/schedules', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, startDate, endDate, product_id, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (startDate) {
      whereConditions.push('planned_start_date >= ?')
      params.push(startDate)
    }
    if (endDate) {
      whereConditions.push('planned_end_date <= ?')
      params.push(endDate)
    }
    if (product_id) {
      whereConditions.push('product_id = ?')
      params.push(product_id)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM production_schedules ${whereSql}`

    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : undefined,
        pageSize: pageSize ? parseInt(pageSize as string) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'priority',
      'desc'
    )

    const schedules = query<ProductionSchedule>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_production_schedules',
      'production',
      `查询排产计划列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: schedules,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<ProductionSchedule[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询排产计划列表失败',
    })
  }
})

router.get('/schedules/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const schedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (schedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_production_schedule',
      'production',
      `查看排产计划详情：${schedules[0].product_name} - ${schedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: schedules[0],
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取排产计划详情失败',
    })
  }
})

router.post('/schedules', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createScheduleSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const id = generateId()
    const data = validation.data

    executeAndGetId(
      `INSERT INTO production_schedules (
        id, order_id, order_no, product_id, product_name, batch_no,
        quantity, unit, priority, raw_material_required, process_steps,
        cleaning_switch_time, total_estimated_time, status,
        planned_start_date, planned_end_date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        data.order_id,
        data.order_no,
        data.product_id,
        data.product_name,
        data.batch_no,
        data.quantity,
        data.unit,
        data.priority,
        data.raw_material_required || null,
        data.process_steps || null,
        30,
        data.total_estimated_time || null,
        data.planned_start_date || null,
        data.planned_end_date || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_production_schedule',
      'production',
      `创建排产计划：${data.product_name} - ${data.batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdSchedules[0],
      message: '排产计划创建成功',
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建排产计划失败',
    })
  }
})

router.put('/schedules/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (existingSchedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    const validation = updateScheduleSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data
    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (data.order_id !== undefined) {
      updateFields.push('order_id = ?')
      updateParams.push(data.order_id)
    }
    if (data.order_no !== undefined) {
      updateFields.push('order_no = ?')
      updateParams.push(data.order_no)
    }
    if (data.product_id !== undefined) {
      updateFields.push('product_id = ?')
      updateParams.push(data.product_id)
    }
    if (data.product_name !== undefined) {
      updateFields.push('product_name = ?')
      updateParams.push(data.product_name)
    }
    if (data.batch_no !== undefined) {
      updateFields.push('batch_no = ?')
      updateParams.push(data.batch_no)
    }
    if (data.quantity !== undefined) {
      updateFields.push('quantity = ?')
      updateParams.push(data.quantity)
    }
    if (data.unit !== undefined) {
      updateFields.push('unit = ?')
      updateParams.push(data.unit)
    }
    if (data.priority !== undefined) {
      updateFields.push('priority = ?')
      updateParams.push(data.priority)
    }
    if (data.raw_material_required !== undefined) {
      updateFields.push('raw_material_required = ?')
      updateParams.push(data.raw_material_required)
    }
    if (data.process_steps !== undefined) {
      updateFields.push('process_steps = ?')
      updateParams.push(data.process_steps)
    }
    if (data.total_estimated_time !== undefined) {
      updateFields.push('total_estimated_time = ?')
      updateParams.push(data.total_estimated_time)
    }
    if (data.planned_start_date !== undefined) {
      updateFields.push('planned_start_date = ?')
      updateParams.push(data.planned_start_date)
    }
    if (data.planned_end_date !== undefined) {
      updateFields.push('planned_end_date = ?')
      updateParams.push(data.planned_end_date)
    }
    if (data.status !== undefined) {
      updateFields.push('status = ?')
      updateParams.push(data.status)
    }

    if (updateFields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有需要更新的字段',
      })
      return
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE production_schedules SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_production_schedule',
      'production',
      `更新排产计划：${existingSchedules[0].product_name} - ${existingSchedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedSchedules[0],
      message: '排产计划更新成功',
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新排产计划失败',
    })
  }
})

router.delete('/schedules/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (existingSchedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    execute('DELETE FROM production_schedules WHERE id = ?', [id])

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_production_schedule',
      'production',
      `删除排产计划：${existingSchedules[0].product_name} - ${existingSchedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '排产计划删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除排产计划失败',
    })
  }
})

router.post('/schedules/generate', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = generateSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { start_date, end_date } = validation.data

    const pendingOrders = query<SalesOrder>(
      "SELECT * FROM sales_orders WHERE status = 'confirmed' AND delivery_date >= ? AND delivery_date <= ? ORDER BY order_date ASC",
      [start_date, end_date]
    )

    if (pendingOrders.length === 0) {
      res.status(400).json({
        success: false,
        error: '指定日期范围内没有待生产的订单',
      })
      return
    }

    const availableEquipment = query<Equipment>(
      "SELECT * FROM equipment WHERE status = 'available'"
    )

    if (availableEquipment.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有可用的加工设备',
      })
      return
    }

    const inventoryItems = query<InventoryItem>(
      'SELECT * FROM inventory_items WHERE category = ?',
      ['raw_material']
    )

    const products = query<Product>('SELECT * FROM products')
    const productMap = new Map(products.map(p => [p.id, p]))

    const existingSchedules = query<ProductionSchedule>(
      "SELECT * FROM production_schedules WHERE status IN ('pending', 'approved', 'in_progress') AND planned_start_date >= ? AND planned_end_date <= ?",
      [start_date, end_date]
    )

    const generatedSchedules: ProductionSchedule[] = []
    const conflicts: string[] = []
    const equipmentSchedules = new Map<string, Array<{ end_time: Date; product_id: string }>>()

    availableEquipment.forEach(eq => {
      equipmentSchedules.set(eq.id, [])
    })

    for (const order of pendingOrders) {
      const orderItems = parseJSON<Array<{ product_id: string; product_name: string; quantity: number; unit: string }>>(order.items) || []

      for (const item of orderItems) {
        const product = productMap.get(item.product_id)
        if (!product) {
          conflicts.push(`订单 ${order.order_no} 中的产品 ${item.product_name} 不存在`)
          continue
        }

        const rawMaterialReqs = parseJSON<Array<{ material_id: string; material_name: string; quantity: number; unit: string }>>(product.raw_material_requirements) || []

        let hasEnoughMaterials = true
        const materialConflicts: string[] = []

        for (const req of rawMaterialReqs) {
          const totalRequired = req.quantity * item.quantity
          const inventory = inventoryItems.find(inv => inv.id === req.material_id)
          
          if (!inventory) {
            hasEnoughMaterials = false
            materialConflicts.push(`原料 ${req.material_name} 不存在`)
            continue
          }

          if (inventory.available_quantity < totalRequired) {
            hasEnoughMaterials = false
            materialConflicts.push(`原料 ${req.material_name} 库存不足，需要 ${totalRequired}${req.unit}，实际可用 ${inventory.available_quantity}${req.unit}`)
          }
        }

        if (!hasEnoughMaterials) {
          conflicts.push(`订单 ${order.order_no} 产品 ${item.product_name}: ${materialConflicts.join('; ')}`)
          continue
        }

        const estimatedTime = item.quantity * 0.5
        let assignedEquipment: Equipment | null = null
        let scheduledStartTime: Date | null = null
        let cleaningTime = 0

        for (const equipment of availableEquipment) {
          const eqSchedules = equipmentSchedules.get(equipment.id) || []
          const sortedSchedules = [...eqSchedules].sort((a, b) => a.end_time.getTime() - b.end_time.getTime())

          let candidateStartTime = new Date(start_date + 'T08:00:00')
          const lastSchedule = sortedSchedules[sortedSchedules.length - 1]

          if (lastSchedule) {
            candidateStartTime = new Date(lastSchedule.end_time.getTime())
            if (lastSchedule.product_id !== item.product_id) {
              cleaningTime = 30
              candidateStartTime.setMinutes(candidateStartTime.getMinutes() + cleaningTime)
            }
          }

          const endOfDay = new Date(candidateStartTime)
          endOfDay.setHours(equipment.daily_available_hours > 8 ? 18 : 17, 0, 0, 0)

          if (candidateStartTime <= endOfDay) {
            assignedEquipment = equipment
            scheduledStartTime = candidateStartTime
            break
          }
        }

        if (!assignedEquipment || !scheduledStartTime) {
          conflicts.push(`订单 ${order.order_no} 产品 ${item.product_name} 没有可用设备产能`)
          continue
        }

        const scheduledEndTime = new Date(scheduledStartTime.getTime() + estimatedTime * 60 * 60 * 1000)

        const eqSchedules = equipmentSchedules.get(assignedEquipment.id) || []
        eqSchedules.push({ end_time: scheduledEndTime, product_id: item.product_id })
        equipmentSchedules.set(assignedEquipment.id, eqSchedules)

        const scheduleId = generateId()
        const batchNo = `BATCH${Date.now()}${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`

        executeAndGetId(
          `INSERT INTO production_schedules (
            id, order_id, order_no, product_id, product_name, batch_no,
            quantity, unit, priority, raw_material_required, process_steps,
            cleaning_switch_time, total_estimated_time, status,
            planned_start_date, planned_end_date, resource_conflicts, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, CURRENT_TIMESTAMP)`,
          [
            scheduleId,
            order.id,
            order.order_no,
            item.product_id,
            item.product_name,
            batchNo,
            item.quantity,
            item.unit,
            5,
            product.raw_material_requirements,
            product.process_flow,
            cleaningTime,
            estimatedTime,
            formatDateTime(scheduledStartTime),
            formatDateTime(scheduledEndTime),
            conflicts.length > 0 ? stringifyJSON(conflicts) : null,
          ]
        )

        const createdSchedules = query<ProductionSchedule>(
          'SELECT * FROM production_schedules WHERE id = ?',
          [scheduleId]
        )
        if (createdSchedules.length > 0) {
          generatedSchedules.push(createdSchedules[0])
        }
      }
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'generate_production_schedules',
      'production',
      `自动生成排产计划，成功生成${generatedSchedules.length}条，${conflicts.length}条冲突`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    res.json({
      success: true,
      data: generatedSchedules,
      message: `成功生成${generatedSchedules.length}条排产计划${conflicts.length > 0 ? `，存在${conflicts.length}条冲突` : ''}`,
    } as ApiResponse<ProductionSchedule[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '自动生成排产计划失败',
    })
  }
})

router.post('/schedules/:id/approve', authenticateToken, requireRoles('admin', 'production_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (existingSchedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    if (existingSchedules[0].status !== 'pending') {
      res.status(400).json({
        success: false,
        error: '该排产计划已审批，无法重复审批',
      })
      return
    }

    const validation = approveSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { action, comments } = validation.data
    const newStatus = action === 'approve' ? 'approved' : 'rejected'
    const actionName = action === 'approve' ? '通过' : '驳回'

    execute(
      `UPDATE production_schedules SET 
        status = ?, approver_id = ?, approver_name = ?, 
        approval_comments = ?, approved_at = CURRENT_TIMESTAMP 
      WHERE id = ?`,
      [newStatus, user.id, user.real_name, comments || null, id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'approve_production_schedule',
      'production',
      `${actionName}排产计划：${existingSchedules[0].product_name} - ${existingSchedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedSchedules[0],
      message: `排产计划${actionName}成功`,
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '审批排产计划失败',
    })
  }
})

router.post('/schedules/:id/start', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (existingSchedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    if (existingSchedules[0].status !== 'approved') {
      res.status(400).json({
        success: false,
        error: '只有已审批的排产计划才能开始生产',
      })
      return
    }

    execute(
      `UPDATE production_schedules SET status = 'in_progress', actual_start_date = CURRENT_TIMESTAMP WHERE id = ?`,
      [id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'start_production',
      'production',
      `开始生产：${existingSchedules[0].product_name} - ${existingSchedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    const updatedSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedSchedules[0],
      message: '生产已开始',
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '开始生产失败',
    })
  }
})

router.post('/schedules/:id/complete', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    if (existingSchedules.length === 0) {
      res.status(404).json({
        success: false,
        error: '排产计划不存在',
      })
      return
    }

    if (existingSchedules[0].status !== 'in_progress') {
      res.status(400).json({
        success: false,
        error: '只有进行中的排产计划才能完成生产',
      })
      return
    }

    execute(
      `UPDATE production_schedules SET status = 'completed', actual_end_date = CURRENT_TIMESTAMP WHERE id = ?`,
      [id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'complete_production',
      'production',
      `完成生产：${existingSchedules[0].product_name} - ${existingSchedules[0].batch_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    const updatedSchedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedSchedules[0],
      message: '生产已完成',
    } as ApiResponse<ProductionSchedule>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '完成生产失败',
    })
  }
})

router.get('/equipment', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, type, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (type) {
      whereConditions.push('type = ?')
      params.push(type)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM equipment ${whereSql}`

    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : undefined,
        pageSize: pageSize ? parseInt(pageSize as string) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at',
      'desc'
    )

    const equipmentList = query<Equipment>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_equipment',
      'production',
      `查询加工设备列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: equipmentList,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<Equipment[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询加工设备列表失败',
    })
  }
})

router.post('/equipment', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = equipmentSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const id = generateId()
    const data = validation.data

    executeAndGetId(
      `INSERT INTO equipment (
        id, code, name, type, model, location, status,
        daily_available_hours, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        data.code,
        data.name,
        data.type,
        data.model || null,
        data.location || null,
        data.status,
        data.daily_available_hours,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_equipment',
      'production',
      `新增设备：${data.name} - ${data.code}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdEquipment = query<Equipment>(
      'SELECT * FROM equipment WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdEquipment[0],
      message: '设备新增成功',
    } as ApiResponse<Equipment>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '新增设备失败',
    })
  }
})

router.put('/equipment/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingEquipment = query<Equipment>(
      'SELECT * FROM equipment WHERE id = ?',
      [id]
    )

    if (existingEquipment.length === 0) {
      res.status(404).json({
        success: false,
        error: '设备不存在',
      })
      return
    }

    const validation = equipmentUpdateSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data
    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (data.code !== undefined) {
      updateFields.push('code = ?')
      updateParams.push(data.code)
    }
    if (data.name !== undefined) {
      updateFields.push('name = ?')
      updateParams.push(data.name)
    }
    if (data.type !== undefined) {
      updateFields.push('type = ?')
      updateParams.push(data.type)
    }
    if (data.model !== undefined) {
      updateFields.push('model = ?')
      updateParams.push(data.model)
    }
    if (data.location !== undefined) {
      updateFields.push('location = ?')
      updateParams.push(data.location)
    }
    if (data.status !== undefined) {
      updateFields.push('status = ?')
      updateParams.push(data.status)
    }
    if (data.daily_available_hours !== undefined) {
      updateFields.push('daily_available_hours = ?')
      updateParams.push(data.daily_available_hours)
    }

    if (updateFields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有需要更新的字段',
      })
      return
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE equipment SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_equipment',
      'production',
      `更新设备信息：${existingEquipment[0].name} - ${existingEquipment[0].code}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedEquipment = query<Equipment>(
      'SELECT * FROM equipment WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedEquipment[0],
      message: '设备信息更新成功',
    } as ApiResponse<Equipment>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新设备信息失败',
    })
  }
})

router.get('/products', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { category, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (category) {
      whereConditions.push('category = ?')
      params.push(category)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM products ${whereSql}`

    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : undefined,
        pageSize: pageSize ? parseInt(pageSize as string) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at',
      'desc'
    )

    const products = query<Product>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_products',
      'production',
      `查询产品列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: products,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<Product[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询产品列表失败',
    })
  }
})

router.post('/products', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = productSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const id = generateId()
    const data = validation.data

    executeAndGetId(
      `INSERT INTO products (
        id, code, name, category, spec, unit, price,
        raw_material_requirements, process_flow, quality_standard, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        data.code,
        data.name,
        data.category || null,
        data.spec || null,
        data.unit || null,
        data.price || null,
        data.raw_material_requirements || null,
        data.process_flow || null,
        data.quality_standard || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_product',
      'production',
      `新增产品：${data.name} - ${data.code}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdProducts = query<Product>(
      'SELECT * FROM products WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdProducts[0],
      message: '产品新增成功',
    } as ApiResponse<Product>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '新增产品失败',
    })
  }
})

router.put('/products/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingProducts = query<Product>(
      'SELECT * FROM products WHERE id = ?',
      [id]
    )

    if (existingProducts.length === 0) {
      res.status(404).json({
        success: false,
        error: '产品不存在',
      })
      return
    }

    const validation = productUpdateSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data
    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (data.code !== undefined) {
      updateFields.push('code = ?')
      updateParams.push(data.code)
    }
    if (data.name !== undefined) {
      updateFields.push('name = ?')
      updateParams.push(data.name)
    }
    if (data.category !== undefined) {
      updateFields.push('category = ?')
      updateParams.push(data.category)
    }
    if (data.spec !== undefined) {
      updateFields.push('spec = ?')
      updateParams.push(data.spec)
    }
    if (data.unit !== undefined) {
      updateFields.push('unit = ?')
      updateParams.push(data.unit)
    }
    if (data.price !== undefined) {
      updateFields.push('price = ?')
      updateParams.push(data.price)
    }
    if (data.raw_material_requirements !== undefined) {
      updateFields.push('raw_material_requirements = ?')
      updateParams.push(data.raw_material_requirements)
    }
    if (data.process_flow !== undefined) {
      updateFields.push('process_flow = ?')
      updateParams.push(data.process_flow)
    }
    if (data.quality_standard !== undefined) {
      updateFields.push('quality_standard = ?')
      updateParams.push(data.quality_standard)
    }

    if (updateFields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有需要更新的字段',
      })
      return
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE products SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_product',
      'production',
      `更新产品信息：${existingProducts[0].name} - ${existingProducts[0].code}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedProducts = query<Product>(
      'SELECT * FROM products WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedProducts[0],
      message: '产品信息更新成功',
    } as ApiResponse<Product>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新产品信息失败',
    })
  }
})

export default router
