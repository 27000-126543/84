import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute } from '../lib/database.js'
import { authenticateToken, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery } from '../lib/utils.js'
import { Machinery, MachineryTelemetry, MaintenanceOrder, ApiResponse } from '../lib/types.js'

const router = Router()

const machinerySchema = z.object({
  code: z.string().min(1, '农机编号不能为空'),
  name: z.string().min(1, '农机名称不能为空'),
  type: z.string().min(1, '农机类型不能为空'),
  model: z.string().optional(),
  manufacturer: z.string().optional(),
  purchase_date: z.string().optional(),
  status: z.string().default('offline'),
  current_lat: z.number().optional(),
  current_lng: z.number().optional(),
  current_field_id: z.string().optional(),
  running_hours: z.number().default(0),
  last_maintenance_hours: z.number().default(0),
  next_maintenance_hours: z.number().optional(),
  maintenance_interval: z.number().default(100),
  current_params: z.string().optional(),
  operator_id: z.string().optional(),
  operator_name: z.string().optional(),
})

const telemetrySchema = z.object({
  engine_temp: z.number().optional(),
  fuel_level: z.number().optional(),
  rpm: z.number().optional(),
  speed: z.number().optional(),
  direction: z.number().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  is_running: z.number().default(0),
  timestamp: z.string().optional(),
})

const maintenanceSchema = z.object({
  type: z.string().min(1, '维保类型不能为空'),
  priority: z.string().default('medium'),
  description: z.string().optional(),
  assignee_team_id: z.string().optional(),
  assignee_team_name: z.string().optional(),
})

router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { type, status, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (type) {
      whereConditions.push('type = ?')
      params.push(type)
    }
    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }

    const baseSql = `SELECT * FROM machinery${whereConditions.length > 0 ? ' WHERE ' + whereConditions.join(' AND ') : ''}`
    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : 1,
        pageSize: pageSize ? parseInt(pageSize as string) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at'
    )

    const machineryList = query<Machinery>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_machinery_list',
      'machinery',
      `查询农机列表`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: machineryList,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<Machinery[]>)
  } catch {
    res.status(500).json({
      success: false,
      error: '查询农机列表失败',
    })
  }
})

router.get('/telemetry/realtime', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!

    const sql = `
      SELECT m.*, 
             t.engine_temp, t.fuel_level, t.rpm, t.speed, t.direction, 
             t.lat, t.lng, t.is_running, t.timestamp as telemetry_time
      FROM machinery m
      INNER JOIN (
        SELECT machinery_id, MAX(timestamp) as max_time
        FROM machinery_telemetry
        GROUP BY machinery_id
      ) latest ON m.id = latest.machinery_id
      INNER JOIN machinery_telemetry t ON m.id = t.machinery_id AND t.timestamp = latest.max_time
      WHERE m.status IN ('online', 'running')
      ORDER BY t.timestamp DESC
    `

    const realtimeData = query(sql)

    await logSystemAction(
      user.id,
      user.real_name,
      'query_realtime_telemetry',
      'machinery',
      `获取所有在线农机实时数据`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: realtimeData,
    } as ApiResponse)
  } catch {
    res.status(500).json({
      success: false,
      error: '获取实时数据失败',
    })
  }
})

router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const machinery = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])

    if (machinery.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'query_machinery_detail',
      'machinery',
      `获取农机详情: ${machinery[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: machinery[0],
    } as ApiResponse<Machinery>)
  } catch {
    res.status(500).json({
      success: false,
      error: '获取农机详情失败',
    })
  }
})

router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = machinerySchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const existing = query<Machinery>('SELECT id FROM machinery WHERE code = ?', [validation.data.code])
    if (existing.length > 0) {
      res.status(400).json({
        success: false,
        error: '农机编号已存在',
      })
      return
    }

    const id = generateId()
    const {
      code, name, type, model, manufacturer, purchase_date, status,
      current_lat, current_lng, current_field_id, running_hours,
      last_maintenance_hours, next_maintenance_hours, maintenance_interval,
      current_params, operator_id, operator_name,
    } = validation.data

    execute(
      `INSERT INTO machinery (
        id, code, name, type, model, manufacturer, purchase_date, status,
        current_lat, current_lng, current_field_id, running_hours,
        last_maintenance_hours, next_maintenance_hours, maintenance_interval,
        current_params, operator_id, operator_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        id, code, name, type, model || null, manufacturer || null, purchase_date || null, status,
        current_lat || null, current_lng || null, current_field_id || null, running_hours,
        last_maintenance_hours, next_maintenance_hours || null, maintenance_interval,
        current_params || null, operator_id || null, operator_name || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_machinery',
      'machinery',
      `新增农机: ${name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(validation.data)
    )

    const newMachinery = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])[0]

    res.status(201).json({
      success: true,
      data: newMachinery,
      message: '农机创建成功',
    } as ApiResponse<Machinery>)
  } catch {
    res.status(500).json({
      success: false,
      error: '创建农机失败',
    })
  }
})

router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    const validation = machinerySchema.partial().safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    if (validation.data.code) {
      const codeConflict = query<Machinery>(
        'SELECT id FROM machinery WHERE code = ? AND id != ?',
        [validation.data.code, id]
      )
      if (codeConflict.length > 0) {
        res.status(400).json({
          success: false,
          error: '农机编号已存在',
        })
        return
      }
    }

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    const fields = [
      'code', 'name', 'type', 'model', 'manufacturer', 'purchase_date', 'status',
      'current_lat', 'current_lng', 'current_field_id', 'running_hours',
      'last_maintenance_hours', 'next_maintenance_hours', 'maintenance_interval',
      'current_params', 'operator_id', 'operator_name',
    ] as const

    for (const field of fields) {
      if (validation.data[field] !== undefined) {
        updateFields.push(`${field} = ?`)
        updateParams.push(validation.data[field])
      }
    }

    if (updateFields.length > 0) {
      updateFields.push('updated_at = CURRENT_TIMESTAMP')
      updateParams.push(id)

      execute(
        `UPDATE machinery SET ${updateFields.join(', ')} WHERE id = ?`,
        updateParams
      )
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'update_machinery',
      'machinery',
      `更新农机信息: ${existing[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(validation.data)
    )

    const updatedMachinery = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])[0]

    res.json({
      success: true,
      data: updatedMachinery,
      message: '农机更新成功',
    } as ApiResponse<Machinery>)
  } catch {
    res.status(500).json({
      success: false,
      error: '更新农机失败',
    })
  }
})

router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    execute('DELETE FROM machinery WHERE id = ?', [id])

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_machinery',
      'machinery',
      `删除农机: ${existing[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '农机删除成功',
    } as ApiResponse)
  } catch {
    res.status(500).json({
      success: false,
      error: '删除农机失败',
    })
  }
})

router.get('/:id/telemetry', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params
    const { page, pageSize, startTime, endTime, sortBy, sortOrder } = req.query

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    const whereConditions: string[] = ['machinery_id = ?']
    const params: unknown[] = [id]

    if (startTime) {
      whereConditions.push('timestamp >= ?')
      params.push(startTime)
    }
    if (endTime) {
      whereConditions.push('timestamp <= ?')
      params.push(endTime)
    }

    const baseSql = `SELECT * FROM machinery_telemetry WHERE ${whereConditions.join(' AND ')}`
    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : 1,
        pageSize: pageSize ? parseInt(pageSize as string) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'timestamp'
    )

    const telemetryList = query<MachineryTelemetry>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_machinery_telemetry',
      'machinery',
      `查询农机遥测历史数据: ${existing[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: telemetryList,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<MachineryTelemetry[]>)
  } catch {
    res.status(500).json({
      success: false,
      error: '查询遥测数据失败',
    })
  }
})

router.post('/:id/telemetry', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    const validation = telemetrySchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const machinery = existing[0]
    const telemetryId = generateId()
    const { engine_temp, fuel_level, rpm, speed, direction, lat, lng, is_running, timestamp } = validation.data

    execute(
      `INSERT INTO machinery_telemetry (
        id, machinery_id, engine_temp, fuel_level, rpm, speed, direction,
        lat, lng, is_running, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        telemetryId, id, engine_temp || null, fuel_level || null, rpm || null,
        speed || null, direction || null, lat || null, lng || null, is_running,
        timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
      ]
    )

    let newRunningHours = machinery.running_hours
    if (is_running === 1) {
      newRunningHours = machinery.running_hours + 0.1
    }

    const currentParams = JSON.stringify({
      engine_temp, fuel_level, rpm, speed, direction, is_running,
    })

    const newStatus = is_running === 1 ? 'running' : (machinery.status === 'offline' ? 'online' : machinery.status)

    execute(
      `UPDATE machinery SET 
        current_lat = ?, current_lng = ?, running_hours = ?, 
        current_params = ?, status = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?`,
      [lat || machinery.current_lat || null, lng || machinery.current_lng || null, newRunningHours, currentParams, newStatus, id]
    )

    let maintenanceCreated = false
    if (machinery.next_maintenance_hours && newRunningHours >= machinery.next_maintenance_hours) {
      const pendingOrders = query<MaintenanceOrder>(
        'SELECT id FROM maintenance_orders WHERE machinery_id = ? AND status IN (?, ?)',
        [id, 'pending', 'in_progress']
      )

      if (pendingOrders.length === 0) {
        const maintenanceId = generateId()
        execute(
          `INSERT INTO maintenance_orders (
            id, machinery_id, machinery_name, type, priority, description,
            triggered_by, threshold_hours, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
          [
            maintenanceId, id, machinery.name, 'preventive', 'high',
            `运行时长已达${machinery.next_maintenance_hours}小时，需进行维保`,
            'auto', machinery.next_maintenance_hours, 'pending',
          ]
        )

        execute(
          'UPDATE machinery SET next_maintenance_hours = ?, status = ? WHERE id = ?',
          [newRunningHours + machinery.maintenance_interval, 'maintenance', id]
        )

        maintenanceCreated = true
      }
    }

    await logSystemAction(
      undefined,
      undefined,
      'report_telemetry',
      'machinery',
      `农机遥测数据上报: ${machinery.name}${maintenanceCreated ? '，自动生成维保工单' : ''}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(validation.data)
    )

    res.status(201).json({
      success: true,
      data: {
        telemetryId,
        maintenanceCreated,
      },
      message: '遥测数据上报成功',
    } as ApiResponse)
  } catch {
    res.status(500).json({
      success: false,
      error: '上报遥测数据失败',
    })
  }
})

router.get('/:id/maintenance', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params
    const { page, pageSize, status, sortBy, sortOrder } = req.query

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    const whereConditions: string[] = ['machinery_id = ?']
    const params: unknown[] = [id]

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }

    const baseSql = `SELECT * FROM maintenance_orders WHERE ${whereConditions.join(' AND ')}`
    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : 1,
        pageSize: pageSize ? parseInt(pageSize as string) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at'
    )

    const maintenanceList = query<MaintenanceOrder>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_machinery_maintenance',
      'machinery',
      `查询农机维保工单: ${existing[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: maintenanceList,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<MaintenanceOrder[]>)
  } catch {
    res.status(500).json({
      success: false,
      error: '查询维保工单失败',
    })
  }
})

router.post('/:id/maintenance', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existing = query<Machinery>('SELECT * FROM machinery WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '农机不存在',
      })
      return
    }

    const validation = maintenanceSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const machinery = existing[0]
    const maintenanceId = generateId()
    const { type, priority, description, assignee_team_id, assignee_team_name } = validation.data

    execute(
      `INSERT INTO maintenance_orders (
        id, machinery_id, machinery_name, type, priority, description,
        triggered_by, status, assignee_team_id, assignee_team_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        maintenanceId, id, machinery.name, type, priority, description || null,
        'manual', 'pending', assignee_team_id || null, assignee_team_name || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_maintenance_order',
      'machinery',
      `手动创建维保工单: ${machinery.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(validation.data)
    )

    const newOrder = query<MaintenanceOrder>('SELECT * FROM maintenance_orders WHERE id = ?', [maintenanceId])[0]

    res.status(201).json({
      success: true,
      data: newOrder,
      message: '维保工单创建成功',
    } as ApiResponse<MaintenanceOrder>)
  } catch {
    res.status(500).json({
      success: false,
      error: '创建维保工单失败',
    })
  }
})

router.get('/maintenance', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { page, pageSize, status, priority, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (priority) {
      whereConditions.push('priority = ?')
      params.push(priority)
    }

    const baseSql = `SELECT * FROM maintenance_orders${whereConditions.length > 0 ? ' WHERE ' + whereConditions.join(' AND ') : ''}`
    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? parseInt(page as string) : 1,
        pageSize: pageSize ? parseInt(page as string) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at'
    )

    const maintenanceList = query<MaintenanceOrder>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_maintenance_list',
      'machinery',
      `查询维保工单列表`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: maintenanceList,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(page as string) : 20,
    } as ApiResponse<MaintenanceOrder[]>)
  } catch {
    res.status(500).json({
      success: false,
      error: '查询维保工单失败',
    })
  }
})

const maintenanceUpdateSchema = z.object({
  type: z.string().optional(),
  priority: z.string().optional(),
  description: z.string().optional(),
  status: z.string().optional(),
  assignee_team_id: z.string().optional(),
  assignee_team_name: z.string().optional(),
  result: z.string().optional(),
  cost: z.number().optional(),
})

router.put('/maintenance/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existing = query<MaintenanceOrder>('SELECT * FROM maintenance_orders WHERE id = ?', [id])
    if (existing.length === 0) {
      res.status(404).json({
        success: false,
        error: '维保工单不存在',
      })
      return
    }

    const validation = maintenanceUpdateSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    const fields = [
      'type', 'priority', 'description', 'status',
      'assignee_team_id', 'assignee_team_name', 'result', 'cost',
    ] as const

    for (const field of fields) {
      if (validation.data[field] !== undefined) {
        updateFields.push(`${field} = ?`)
        updateParams.push(validation.data[field])
      }
    }

    const oldStatus = existing[0].status
    const newStatus = validation.data.status

    if (newStatus && oldStatus !== newStatus) {
      if (newStatus === 'in_progress' && !existing[0].started_at) {
        updateFields.push('started_at = CURRENT_TIMESTAMP')
      }
      if (newStatus === 'completed' && !existing[0].completed_at) {
        updateFields.push('completed_at = CURRENT_TIMESTAMP')
      }
    }

    if (updateFields.length > 0) {
      updateFields.push('updated_at = CURRENT_TIMESTAMP')
      updateParams.push(id)

      execute(
        `UPDATE maintenance_orders SET ${updateFields.join(', ')} WHERE id = ?`,
        updateParams
      )
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'update_maintenance_order',
      'machinery',
      `更新维保工单: ${existing[0].id}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(validation.data)
    )

    const updatedOrder = query<MaintenanceOrder>('SELECT * FROM maintenance_orders WHERE id = ?', [id])[0]

    res.json({
      success: true,
      data: updatedOrder,
      message: '维保工单更新成功',
    } as ApiResponse<MaintenanceOrder>)
  } catch {
    res.status(500).json({
      success: false,
      error: '更新维保工单失败',
    })
  }
})

export default router
