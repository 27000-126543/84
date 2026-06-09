import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId, beginTransaction, commitTransaction, rollbackTransaction } from '../lib/database.js'
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery, generateOrderNo, stringifyJSON, parseJSON, isOverdue, formatDate } from '../lib/utils.js'
import { SalesOrder, Shipment, InventoryItem, InventoryTransaction, ApiResponse, PaginationParams } from '../lib/types.js'

const router = Router()

const orderItemSchema = z.object({
  item_id: z.string().min(1, '商品ID不能为空'),
  item_name: z.string().min(1, '商品名称不能为空'),
  sku: z.string().min(1, 'SKU不能为空'),
  quantity: z.number().positive('数量必须大于0'),
  unit: z.string().min(1, '单位不能为空'),
  unit_price: z.number().positive('单价必须大于0'),
  subtotal: z.number().positive('小计必须大于0'),
})

const createOrderSchema = z.object({
  customer_id: z.string().optional(),
  customer_name: z.string().min(1, '客户名称不能为空'),
  items: z.array(orderItemSchema).min(1, '订单明细不能为空'),
  total_amount: z.number().positive('订单金额必须大于0'),
  status: z.string().default('draft'),
  order_date: z.string().min(1, '订单日期不能为空'),
  delivery_date: z.string().min(1, '交货日期不能为空'),
  shipping_address: z.string().optional(),
  contact_person: z.string().optional(),
  contact_phone: z.string().optional(),
  remarks: z.string().optional(),
})

const updateOrderSchema = createOrderSchema.partial()

const shipmentItemSchema = z.object({
  item_id: z.string().min(1, '商品ID不能为空'),
  item_name: z.string().min(1, '商品名称不能为空'),
  sku: z.string().min(1, 'SKU不能为空'),
  quantity: z.number().positive('发货数量必须大于0'),
  unit: z.string().min(1, '单位不能为空'),
})

const createShipmentSchema = z.object({
  items: z.array(shipmentItemSchema).min(1, '发货明细不能为空'),
  total_quantity: z.number().positive('发货总数量必须大于0'),
  shipping_method: z.string().optional(),
  tracking_no: z.string().optional(),
  estimated_delivery_date: z.string().optional(),
  driver_name: z.string().optional(),
  driver_phone: z.string().optional(),
})

const updateShipmentSchema = z.object({
  shipping_method: z.string().optional(),
  tracking_no: z.string().optional(),
  estimated_delivery_date: z.string().optional(),
  actual_delivery_date: z.string().optional(),
  driver_name: z.string().optional(),
  driver_phone: z.string().optional(),
  delivery_proof: z.string().optional(),
  status: z.string().optional(),
})

router.get('/orders', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, startDate, endDate, customer, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (status && typeof status === 'string') {
      conditions.push('status = ?')
      params.push(status)
    }
    if (startDate && typeof startDate === 'string') {
      conditions.push('order_date >= ?')
      params.push(startDate)
    }
    if (endDate && typeof endDate === 'string') {
      conditions.push('order_date <= ?')
      params.push(endDate)
    }
    if (customer && typeof customer === 'string') {
      conditions.push('(customer_name LIKE ? OR customer_id = ?)')
      params.push(`%${customer}%`, customer)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM sales_orders ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const orders = query<SalesOrder>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    const ordersWithItems = orders.map(order => ({
      ...order,
      items: parseJSON(order.items),
    }))

    await logSystemAction(
      user.id,
      user.real_name,
      'query_sales_orders',
      'sales',
      '查询销售订单列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: ordersWithItems,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询销售订单列表失败',
    })
  }
})

router.get('/orders/overdue', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { page, pageSize } = req.query

    const today = formatDate()
    const baseSql = `SELECT * FROM sales_orders 
                     WHERE status IN ('draft', 'confirmed') 
                     AND delivery_date < ? 
                     AND id NOT IN (SELECT order_id FROM shipments WHERE status IN ('shipped', 'delivered'))`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: 'delivery_date',
      sortOrder: 'asc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const orders = query<SalesOrder>(sql, [today, limit, offset])
    const countResult = query<{ count: number }>(countSql, [today])
    const total = countResult[0]?.count || 0

    const ordersWithItems = orders.map(order => ({
      ...order,
      items: parseJSON(order.items),
      is_overdue: true,
    }))

    await logSystemAction(
      user.id,
      user.real_name,
      'query_overdue_orders',
      'sales',
      '查询超时未发货订单列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: ordersWithItems,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询超时未发货订单列表失败',
    })
  }
})

router.get('/orders/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const orders = query<SalesOrder>('SELECT * FROM sales_orders WHERE id = ?', [id])

    if (orders.length === 0) {
      res.status(404).json({
        success: false,
        error: '订单不存在',
      })
      return
    }

    const order = {
      ...orders[0],
      items: parseJSON(orders[0].items),
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_sales_order',
      'sales',
      `获取订单详情 - ${order.order_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: order,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取订单详情失败',
    })
  }
})

router.post('/orders', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createOrderSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { customer_id, customer_name, items, total_amount, status, order_date, delivery_date, shipping_address, contact_person, contact_phone, remarks } = validation.data

    const orderId = generateId()
    const orderNo = generateOrderNo('SO')

    beginTransaction()

    try {
      executeAndGetId(
        `INSERT INTO sales_orders (
          id, order_no, customer_id, customer_name, items, total_amount, status,
          order_date, delivery_date, shipping_address, contact_person, contact_phone,
          remarks, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          orderId,
          orderNo,
          customer_id || null,
          customer_name,
          stringifyJSON(items),
          total_amount,
          status,
          order_date,
          delivery_date,
          shipping_address || null,
          contact_person || null,
          contact_phone || null,
          remarks || null,
          user.id,
        ]
      )

      for (const item of items) {
        const inventoryItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [item.item_id])
        if (inventoryItems.length > 0) {
          const invItem = inventoryItems[0]
          const newReserved = invItem.reserved_quantity + item.quantity
          execute(
            'UPDATE inventory_items SET reserved_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newReserved, item.item_id]
          )
        }
      }

      commitTransaction()

      await logSystemAction(
        user.id,
        user.real_name,
        'create_sales_order',
        'sales',
        `创建销售订单 - ${orderNo}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify(req.body),
        JSON.stringify({ orderId, orderNo })
      )

      res.json({
        success: true,
        data: { id: orderId, order_no: orderNo },
        message: '销售订单创建成功',
      } as ApiResponse)
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建销售订单失败',
    })
  }
})

router.put('/orders/:id', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingOrders = query<SalesOrder>('SELECT * FROM sales_orders WHERE id = ?', [id])
    if (existingOrders.length === 0) {
      res.status(404).json({
        success: false,
        error: '订单不存在',
      })
      return
    }

    const existingOrder = existingOrders[0]
    const validation = updateOrderSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { customer_id, customer_name, items, total_amount, status, order_date, delivery_date, shipping_address, contact_person, contact_phone, remarks } = validation.data

    beginTransaction()

    try {
      const oldItems = parseJSON<Array<{ item_id: string; quantity: number }>>(existingOrder.items) || []
      for (const item of oldItems) {
        const inventoryItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [item.item_id])
        if (inventoryItems.length > 0) {
          const invItem = inventoryItems[0]
          const newReserved = Math.max(0, invItem.reserved_quantity - item.quantity)
          execute(
            'UPDATE inventory_items SET reserved_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newReserved, item.item_id]
          )
        }
      }

      const updateFields: string[] = []
      const updateParams: unknown[] = []

      if (customer_id !== undefined) {
        updateFields.push('customer_id = ?')
        updateParams.push(customer_id || null)
      }
      if (customer_name !== undefined) {
        updateFields.push('customer_name = ?')
        updateParams.push(customer_name)
      }
      if (items !== undefined) {
        updateFields.push('items = ?')
        updateParams.push(stringifyJSON(items))
      }
      if (total_amount !== undefined) {
        updateFields.push('total_amount = ?')
        updateParams.push(total_amount)
      }
      if (status !== undefined) {
        updateFields.push('status = ?')
        updateParams.push(status)
      }
      if (order_date !== undefined) {
        updateFields.push('order_date = ?')
        updateParams.push(order_date)
      }
      if (delivery_date !== undefined) {
        updateFields.push('delivery_date = ?')
        updateParams.push(delivery_date)
      }
      if (shipping_address !== undefined) {
        updateFields.push('shipping_address = ?')
        updateParams.push(shipping_address || null)
      }
      if (contact_person !== undefined) {
        updateFields.push('contact_person = ?')
        updateParams.push(contact_person || null)
      }
      if (contact_phone !== undefined) {
        updateFields.push('contact_phone = ?')
        updateParams.push(contact_phone || null)
      }
      if (remarks !== undefined) {
        updateFields.push('remarks = ?')
        updateParams.push(remarks || null)
      }

      updateFields.push('updated_at = CURRENT_TIMESTAMP')
      updateParams.push(id)

      execute(
        `UPDATE sales_orders SET ${updateFields.join(', ')} WHERE id = ?`,
        updateParams
      )

      if (items !== undefined) {
        for (const item of items) {
          const inventoryItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [item.item_id])
          if (inventoryItems.length > 0) {
            const invItem = inventoryItems[0]
            const newReserved = invItem.reserved_quantity + item.quantity
            execute(
              'UPDATE inventory_items SET reserved_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
              [newReserved, item.item_id]
            )
          }
        }
      }

      commitTransaction()

      await logSystemAction(
        user.id,
        user.real_name,
        'update_sales_order',
        'sales',
        `更新销售订单 - ${existingOrder.order_no}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify(req.body),
        JSON.stringify({ id })
      )

      res.json({
        success: true,
        message: '销售订单更新成功',
      } as ApiResponse)
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新销售订单失败',
    })
  }
})

router.delete('/orders/:id', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingOrders = query<SalesOrder>('SELECT * FROM sales_orders WHERE id = ?', [id])
    if (existingOrders.length === 0) {
      res.status(404).json({
        success: false,
        error: '订单不存在',
      })
      return
    }

    const existingOrder = existingOrders[0]

    const shipments = query<Shipment>('SELECT * FROM shipments WHERE order_id = ?', [id])
    if (shipments.length > 0) {
      res.status(400).json({
        success: false,
        error: '该订单已有发货记录，无法删除',
      })
      return
    }

    beginTransaction()

    try {
      const items = parseJSON<Array<{ item_id: string; quantity: number }>>(existingOrder.items) || []
      for (const item of items) {
        const inventoryItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [item.item_id])
        if (inventoryItems.length > 0) {
          const invItem = inventoryItems[0]
          const newReserved = Math.max(0, invItem.reserved_quantity - item.quantity)
          execute(
            'UPDATE inventory_items SET reserved_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newReserved, item.item_id]
          )
        }
      }

      execute('DELETE FROM sales_orders WHERE id = ?', [id])

      commitTransaction()

      await logSystemAction(
        user.id,
        user.real_name,
        'delete_sales_order',
        'sales',
        `删除销售订单 - ${existingOrder.order_no}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify({ id })
      )

      res.json({
        success: true,
        message: '销售订单删除成功',
      } as ApiResponse)
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除销售订单失败',
    })
  }
})

router.get('/orders/:id/shipments', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const orders = query<SalesOrder>('SELECT * FROM sales_orders WHERE id = ?', [id])
    if (orders.length === 0) {
      res.status(404).json({
        success: false,
        error: '订单不存在',
      })
      return
    }

    const shipments = query<Shipment>('SELECT * FROM shipments WHERE order_id = ? ORDER BY created_at DESC', [id])

    const shipmentsWithItems = shipments.map(shipment => ({
      ...shipment,
      items: parseJSON(shipment.items),
    }))

    await logSystemAction(
      user.id,
      user.real_name,
      'get_order_shipments',
      'sales',
      `获取订单发货记录 - ${orders[0].order_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: shipmentsWithItems,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取订单发货记录失败',
    })
  }
})

router.post('/orders/:id/shipments', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const orders = query<SalesOrder>('SELECT * FROM sales_orders WHERE id = ?', [id])
    if (orders.length === 0) {
      res.status(404).json({
        success: false,
        error: '订单不存在',
      })
      return
    }

    const order = orders[0]
    const validation = createShipmentSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { items, total_quantity, shipping_method, tracking_no, estimated_delivery_date, driver_name, driver_phone } = validation.data

    const orderItems = parseJSON<Array<{ item_id: string; quantity: number; unit: string }>>(order.items) || []
    const shippedItems = query<Shipment>(
      "SELECT items FROM shipments WHERE order_id = ? AND status IN ('pending', 'shipped', 'delivered')",
      [id]
    )

    for (const shipment of shippedItems) {
      const shippedItemsList = parseJSON<Array<{ item_id: string; quantity: number }>>(shipment.items) || []
      for (const shippedItem of shippedItemsList) {
        const orderItem = orderItems.find(oi => oi.item_id === shippedItem.item_id)
        if (orderItem) {
          orderItem.quantity -= shippedItem.quantity
        }
      }
    }

    for (const item of items) {
      const orderItem = orderItems.find(oi => oi.item_id === item.item_id)
      if (!orderItem) {
        res.status(400).json({
          success: false,
          error: `商品 ${item.item_name} 不在订单中`,
        })
        return
      }
      if (item.quantity > orderItem.quantity) {
        res.status(400).json({
          success: false,
          error: `商品 ${item.item_name} 发货数量超过剩余可发货数量 ${orderItem.quantity}${orderItem.unit}`,
        })
        return
      }
    }

    const shipmentId = generateId()
    const shipmentNo = generateOrderNo('SH')
    const overdue = isOverdue(order.delivery_date) ? 1 : 0

    beginTransaction()

    try {
      executeAndGetId(
        `INSERT INTO shipments (
          id, shipment_no, order_id, order_no, items, total_quantity, status,
          shipping_method, tracking_no, estimated_delivery_date, driver_name,
          driver_phone, shipping_time, is_overdue, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP)`,
        [
          shipmentId,
          shipmentNo,
          id,
          order.order_no,
          stringifyJSON(items),
          total_quantity,
          shipping_method || null,
          tracking_no || null,
          estimated_delivery_date || null,
          driver_name || null,
          driver_phone || null,
          overdue,
        ]
      )

      for (const item of items) {
        const inventoryItems = query<InventoryItem>('SELECT * FROM inventory_items WHERE id = ?', [item.item_id])
        if (inventoryItems.length > 0) {
          const invItem = inventoryItems[0]
          const newQuantity = Math.max(0, invItem.quantity - item.quantity)
          const newReserved = Math.max(0, invItem.reserved_quantity - item.quantity)
          execute(
            'UPDATE inventory_items SET quantity = ?, reserved_quantity = ?, last_outbound_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newQuantity, newReserved, item.item_id]
          )

          const transactionId = generateId()
          executeAndGetId(
            `INSERT INTO inventory_transactions (
              id, item_id, type, quantity, before_quantity, after_quantity,
              reference_type, reference_id, operator_id, operator_name, remarks, created_at
            ) VALUES (?, ?, 'outbound', ?, ?, ?, 'shipment', ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [
              transactionId,
              item.item_id,
              item.quantity,
              invItem.quantity,
              newQuantity,
              shipmentId,
              user.id,
              user.real_name,
              `销售订单发货 - ${order.order_no}`,
            ]
          )
        }
      }

      const allShipped = orderItems.every(oi => {
        const item = items.find(i => i.item_id === oi.item_id)
        const remaining = item ? oi.quantity - item.quantity : oi.quantity
        return remaining <= 0
      })

      if (allShipped) {
        execute(
          "UPDATE sales_orders SET status = 'shipped', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [id]
        )
      }

      commitTransaction()

      await logSystemAction(
        user.id,
        user.real_name,
        'create_shipment',
        'sales',
        `创建发货单 - ${shipmentNo} (订单: ${order.order_no})`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify(req.body),
        JSON.stringify({ shipmentId, shipmentNo, orderId: id })
      )

      res.json({
        success: true,
        data: { id: shipmentId, shipment_no: shipmentNo, is_overdue: overdue === 1 },
        message: overdue === 1 ? '发货单创建成功（已逾期）' : '发货单创建成功',
      } as ApiResponse)
    } catch (txError) {
      rollbackTransaction()
      throw txError
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建发货单失败',
    })
  }
})

router.get('/shipments', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, order_id, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (status && typeof status === 'string') {
      conditions.push('status = ?')
      params.push(status)
    }
    if (order_id && typeof order_id === 'string') {
      conditions.push('order_id = ?')
      params.push(order_id)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM shipments ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const shipments = query<Shipment>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    const shipmentsWithItems = shipments.map(shipment => ({
      ...shipment,
      items: parseJSON(shipment.items),
    }))

    await logSystemAction(
      user.id,
      user.real_name,
      'query_shipments',
      'sales',
      '查询发货单列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: shipmentsWithItems,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询发货单列表失败',
    })
  }
})

router.put('/shipments/:id', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingShipments = query<Shipment>('SELECT * FROM shipments WHERE id = ?', [id])
    if (existingShipments.length === 0) {
      res.status(404).json({
        success: false,
        error: '发货单不存在',
      })
      return
    }

    const validation = updateShipmentSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { shipping_method, tracking_no, estimated_delivery_date, actual_delivery_date, driver_name, driver_phone, delivery_proof, status } = validation.data

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (shipping_method !== undefined) {
      updateFields.push('shipping_method = ?')
      updateParams.push(shipping_method || null)
    }
    if (tracking_no !== undefined) {
      updateFields.push('tracking_no = ?')
      updateParams.push(tracking_no || null)
    }
    if (estimated_delivery_date !== undefined) {
      updateFields.push('estimated_delivery_date = ?')
      updateParams.push(estimated_delivery_date || null)
    }
    if (actual_delivery_date !== undefined) {
      updateFields.push('actual_delivery_date = ?')
      updateParams.push(actual_delivery_date || null)
    }
    if (driver_name !== undefined) {
      updateFields.push('driver_name = ?')
      updateParams.push(driver_name || null)
    }
    if (driver_phone !== undefined) {
      updateFields.push('driver_phone = ?')
      updateParams.push(driver_phone || null)
    }
    if (delivery_proof !== undefined) {
      updateFields.push('delivery_proof = ?')
      updateParams.push(delivery_proof || null)
    }
    if (status !== undefined) {
      updateFields.push('status = ?')
      updateParams.push(status)
    }

    updateParams.push(id)

    execute(
      `UPDATE shipments SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_shipment',
      'sales',
      `更新发货单 - ${existingShipments[0].shipment_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '发货单更新成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新发货单失败',
    })
  }
})

router.post('/shipments/:id/deliver', authenticateToken, requireRoles('admin', 'sales_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params
    const { delivery_proof, actual_delivery_date } = req.body

    const existingShipments = query<Shipment>('SELECT * FROM shipments WHERE id = ?', [id])
    if (existingShipments.length === 0) {
      res.status(404).json({
        success: false,
        error: '发货单不存在',
      })
      return
    }

    const shipment = existingShipments[0]

    execute(
      `UPDATE shipments SET 
        status = 'delivered', 
        actual_delivery_date = ?, 
        delivery_proof = ?,
        shipping_time = COALESCE(shipping_time, CURRENT_TIMESTAMP)
       WHERE id = ?`,
      [actual_delivery_date || formatDate(), delivery_proof || null, id]
    )

    const pendingShipments = query<Shipment>(
      "SELECT id FROM shipments WHERE order_id = ? AND status IN ('pending', 'shipped') AND id != ?",
      [shipment.order_id, id]
    )

    if (pendingShipments.length === 0) {
      execute(
        "UPDATE sales_orders SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [shipment.order_id]
      )
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'deliver_shipment',
      'sales',
      `标记发货单已送达 - ${shipment.shipment_no}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id, delivery_proof, actual_delivery_date })
    )

    res.json({
      success: true,
      message: '发货单已标记为已送达',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '标记发货单已送达失败',
    })
  }
})

router.get('/statistics', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { startDate, endDate } = req.query

    const conditions: string[] = ["status IN ('confirmed', 'shipped', 'completed')"]
    const params: unknown[] = []

    if (startDate && typeof startDate === 'string') {
      conditions.push('order_date >= ?')
      params.push(startDate)
    }
    if (endDate && typeof endDate === 'string') {
      conditions.push('order_date <= ?')
      params.push(endDate)
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`

    const orderStats = query<{ total_orders: number; total_amount: number }>(
      `SELECT COUNT(*) as total_orders, COALESCE(SUM(total_amount), 0) as total_amount 
       FROM sales_orders ${whereClause}`,
      params
    )

    const shipmentStats = query<{ total_shipments: number; total_quantity: number }>(
      `SELECT COUNT(*) as total_shipments, COALESCE(SUM(total_quantity), 0) as total_quantity 
       FROM shipments WHERE status IN ('shipped', 'delivered')
       AND created_at >= COALESCE(?, created_at)
       AND created_at <= COALESCE(?, created_at)`,
      [startDate || null, endDate || null]
    )

    const customerStats = query<{ customer_name: string; order_count: number; total_amount: number }>(
      `SELECT customer_name, COUNT(*) as order_count, COALESCE(SUM(total_amount), 0) as total_amount 
       FROM sales_orders ${whereClause}
       GROUP BY customer_name 
       ORDER BY total_amount DESC 
       LIMIT 10`,
      params
    )

    const statusStats = query<{ status: string; count: number }>(
      `SELECT status, COUNT(*) as count 
       FROM sales_orders 
       GROUP BY status`,
      []
    )

    const overdueCount = query<{ count: number }>(
      `SELECT COUNT(*) as count FROM sales_orders 
       WHERE status IN ('draft', 'confirmed') 
       AND delivery_date < ? 
       AND id NOT IN (SELECT order_id FROM shipments WHERE status IN ('shipped', 'delivered'))`,
      [formatDate()]
    )

    const statistics = {
      total_orders: orderStats[0]?.total_orders || 0,
      total_amount: orderStats[0]?.total_amount || 0,
      total_shipments: shipmentStats[0]?.total_shipments || 0,
      total_shipped_quantity: shipmentStats[0]?.total_quantity || 0,
      overdue_orders: overdueCount[0]?.count || 0,
      customer_distribution: customerStats,
      order_status_distribution: statusStats,
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_sales_statistics',
      'sales',
      '获取销售统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: statistics,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取销售统计数据失败',
    })
  }
})

export default router
