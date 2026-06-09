import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId } from '../lib/database.js'
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery, formatDate, addDays, getDaysDifference } from '../lib/utils.js'
import { PickingPlan, Picker, PickerAssignment, ShiftSwapRequest, Field, SalesOrder, ApiResponse } from '../lib/types.js'

const router = Router()

const createPlanSchema = z.object({
  field_id: z.string().min(1, '地块ID不能为空'),
  field_name: z.string().min(1, '地块名称不能为空'),
  crop_id: z.string().optional(),
  crop_name: z.string().optional(),
  expected_quantity: z.number().min(0, '预计产量不能为负数'),
  unit: z.string().default('kg'),
  maturity_date: z.string().optional(),
  urgent_level: z.number().min(1).max(5).default(3),
  order_id: z.string().optional(),
  order_no: z.string().optional(),
  status: z.string().default('draft'),
  scheduled_date: z.string().min(1, '计划日期不能为空'),
  start_time: z.string().optional(),
  estimated_duration: z.number().optional(),
})

const updatePlanSchema = z.object({
  field_id: z.string().min(1, '地块ID不能为空').optional(),
  field_name: z.string().min(1, '地块名称不能为空').optional(),
  crop_id: z.string().optional(),
  crop_name: z.string().optional(),
  expected_quantity: z.number().min(0, '预计产量不能为负数').optional(),
  unit: z.string().optional(),
  maturity_date: z.string().optional(),
  urgent_level: z.number().min(1).max(5).optional(),
  order_id: z.string().optional(),
  order_no: z.string().optional(),
  status: z.string().optional(),
  scheduled_date: z.string().min(1, '计划日期不能为空').optional(),
  start_time: z.string().optional(),
  estimated_duration: z.number().optional(),
  actual_quantity: z.number().optional(),
  completed_at: z.string().optional(),
})

const createPickerSchema = z.object({
  employee_no: z.string().min(1, '工号不能为空'),
  name: z.string().min(1, '姓名不能为空'),
  skill_level: z.string().default('intermediate'),
  daily_work_hours_limit: z.number().min(0).max(24).default(8),
  efficiency: z.number().min(0).default(1),
  phone: z.string().optional(),
  status: z.string().default('available'),
})

const updatePickerSchema = z.object({
  employee_no: z.string().min(1, '工号不能为空').optional(),
  name: z.string().min(1, '姓名不能为空').optional(),
  skill_level: z.string().optional(),
  daily_work_hours_limit: z.number().min(0).max(24).optional(),
  efficiency: z.number().min(0).optional(),
  phone: z.string().optional(),
  status: z.string().optional(),
})

const assignPickerSchema = z.object({
  picker_id: z.string().min(1, '采摘员ID不能为空'),
  picker_name: z.string().min(1, '采摘员姓名不能为空'),
  assigned_hours: z.number().min(0, '分配工时不能为负数'),
  estimated_quantity: z.number().optional(),
})

const createShiftSwapSchema = z.object({
  requester_id: z.string().min(1, '申请人ID不能为空'),
  requester_name: z.string().min(1, '申请人姓名不能为空'),
  target_date: z.string().min(1, '调班日期不能为空'),
  original_shift: z.string().min(1, '原班次不能为空'),
  target_shift: z.string().min(1, '目标班次不能为空'),
  reason: z.string().optional(),
})

const approveShiftSwapSchema = z.object({
  action: z.enum(['approve', 'reject'], { message: '审批操作只能是approve或reject' }),
  comments: z.string().optional(),
})

router.get('/plans', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, startDate, endDate, field_id, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (startDate) {
      whereConditions.push('scheduled_date >= ?')
      params.push(startDate)
    }
    if (endDate) {
      whereConditions.push('scheduled_date <= ?')
      params.push(endDate)
    }
    if (field_id) {
      whereConditions.push('field_id = ?')
      params.push(field_id)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM picking_plans ${whereSql}`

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

    const plans = query<PickingPlan>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_picking_plans',
      'picking',
      `查询采摘计划列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: plans,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<PickingPlan[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询采摘计划列表失败',
    })
  }
})

router.get('/plans/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const plans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    if (plans.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘计划不存在',
      })
      return
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_picking_plan',
      'picking',
      `查看采摘计划详情：${plans[0].field_name} - ${plans[0].scheduled_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: plans[0],
    } as ApiResponse<PickingPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取采摘计划详情失败',
    })
  }
})

router.post('/plans', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createPlanSchema.safeParse(req.body)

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
      `INSERT INTO picking_plans (
        id, field_id, field_name, crop_id, crop_name, expected_quantity,
        unit, maturity_date, urgent_level, order_id, order_no, status,
        scheduled_date, start_time, estimated_duration
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.field_id,
        data.field_name,
        data.crop_id || null,
        data.crop_name || null,
        data.expected_quantity,
        data.unit,
        data.maturity_date || null,
        data.urgent_level,
        data.order_id || null,
        data.order_no || null,
        data.status,
        data.scheduled_date,
        data.start_time || null,
        data.estimated_duration || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_picking_plan',
      'picking',
      `创建采摘计划：${data.field_name} - ${data.scheduled_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdPlans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdPlans[0],
      message: '采摘计划创建成功',
    } as ApiResponse<PickingPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建采摘计划失败',
    })
  }
})

router.put('/plans/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPlans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    if (existingPlans.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘计划不存在',
      })
      return
    }

    const validation = updatePlanSchema.safeParse(req.body)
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

    if (data.field_id !== undefined) {
      updateFields.push('field_id = ?')
      updateParams.push(data.field_id)
    }
    if (data.field_name !== undefined) {
      updateFields.push('field_name = ?')
      updateParams.push(data.field_name)
    }
    if (data.crop_id !== undefined) {
      updateFields.push('crop_id = ?')
      updateParams.push(data.crop_id)
    }
    if (data.crop_name !== undefined) {
      updateFields.push('crop_name = ?')
      updateParams.push(data.crop_name)
    }
    if (data.expected_quantity !== undefined) {
      updateFields.push('expected_quantity = ?')
      updateParams.push(data.expected_quantity)
    }
    if (data.unit !== undefined) {
      updateFields.push('unit = ?')
      updateParams.push(data.unit)
    }
    if (data.maturity_date !== undefined) {
      updateFields.push('maturity_date = ?')
      updateParams.push(data.maturity_date)
    }
    if (data.urgent_level !== undefined) {
      updateFields.push('urgent_level = ?')
      updateParams.push(data.urgent_level)
    }
    if (data.order_id !== undefined) {
      updateFields.push('order_id = ?')
      updateParams.push(data.order_id)
    }
    if (data.order_no !== undefined) {
      updateFields.push('order_no = ?')
      updateParams.push(data.order_no)
    }
    if (data.status !== undefined) {
      updateFields.push('status = ?')
      updateParams.push(data.status)
    }
    if (data.scheduled_date !== undefined) {
      updateFields.push('scheduled_date = ?')
      updateParams.push(data.scheduled_date)
    }
    if (data.start_time !== undefined) {
      updateFields.push('start_time = ?')
      updateParams.push(data.start_time)
    }
    if (data.estimated_duration !== undefined) {
      updateFields.push('estimated_duration = ?')
      updateParams.push(data.estimated_duration)
    }
    if (data.actual_quantity !== undefined) {
      updateFields.push('actual_quantity = ?')
      updateParams.push(data.actual_quantity)
    }
    if (data.completed_at !== undefined) {
      updateFields.push('completed_at = ?')
      updateParams.push(data.completed_at)
    }

    if (updateFields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有需要更新的字段',
      })
      return
    }

    updateFields.push('created_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE picking_plans SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_picking_plan',
      'picking',
      `更新采摘计划：${existingPlans[0].field_name} - ${existingPlans[0].scheduled_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedPlans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedPlans[0],
      message: '采摘计划更新成功',
    } as ApiResponse<PickingPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新采摘计划失败',
    })
  }
})

router.delete('/plans/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPlans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    if (existingPlans.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘计划不存在',
      })
      return
    }

    execute('DELETE FROM picker_assignments WHERE plan_id = ?', [id])
    execute('DELETE FROM picking_plans WHERE id = ?', [id])

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_picking_plan',
      'picking',
      `删除采摘计划：${existingPlans[0].field_name} - ${existingPlans[0].scheduled_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '采摘计划删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除采摘计划失败',
    })
  }
})

router.post('/plans/generate', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const today = formatDate()
    const sevenDaysLater = addDays(today, 7)

    const fields = query<Field>(
      `SELECT f.* FROM fields f 
       WHERE f.status = 'in_use' 
       AND f.crop_id IS NOT NULL 
       AND f.expected_harvest_date IS NOT NULL
       AND f.expected_harvest_date >= ?
       AND f.expected_harvest_date <= ?
       ORDER BY f.expected_harvest_date ASC`,
      [today, sevenDaysLater]
    )

    if (fields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有找到7天内成熟的地块',
      })
      return
    }

    const orders = query<SalesOrder>(
      "SELECT * FROM sales_orders WHERE status IN ('confirmed', 'processing') ORDER BY delivery_date ASC"
    )

    const generatedPlans: PickingPlan[] = []

    for (const field of fields) {
      let urgentLevel = 3
      let orderId: string | null = null
      let orderNo: string | null = null

      if (field.expected_harvest_date) {
        const daysToMaturity = getDaysDifference(today, field.expected_harvest_date)
        if (daysToMaturity <= 1) {
          urgentLevel = 5
        } else if (daysToMaturity <= 2) {
          urgentLevel = 4
        } else if (daysToMaturity <= 3) {
          urgentLevel = 3
        } else {
          urgentLevel = 2
        }
      }

      for (const order of orders) {
        const items = JSON.parse(order.items || '[]')
        for (const item of items) {
          if (item.crop_id === field.crop_id) {
            const daysToDelivery = getDaysDifference(today, order.delivery_date)
            if (daysToDelivery <= 2) {
              urgentLevel = 5
            } else if (daysToDelivery <= 5) {
              urgentLevel = Math.max(urgentLevel, 4)
            }
            orderId = order.id
            orderNo = order.order_no
            break
          }
        }
        if (orderId) break
      }

      const existingPlans = query<PickingPlan>(
        "SELECT * FROM picking_plans WHERE field_id = ? AND status IN ('draft', 'pending', 'in_progress')",
        [field.id]
      )

      if (existingPlans.length > 0) {
        continue
      }

      const planId = generateId()
      const expectedQuantity = field.area * 500

      executeAndGetId(
        `INSERT INTO picking_plans (
          id, field_id, field_name, crop_id, crop_name, expected_quantity,
          unit, maturity_date, urgent_level, order_id, order_no, status,
          scheduled_date, estimated_duration
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
        [
          planId,
          field.id,
          field.name,
          field.crop_id || null,
          field.crop_name || null,
          expectedQuantity,
          'kg',
          field.expected_harvest_date || null,
          urgentLevel,
          orderId,
          orderNo,
          field.expected_harvest_date || today,
          8,
        ]
      )

      const createdPlans = query<PickingPlan>(
        'SELECT * FROM picking_plans WHERE id = ?',
        [planId]
      )
      if (createdPlans.length > 0) {
        generatedPlans.push(createdPlans[0])
      }
    }

    generatedPlans.sort((a, b) => b.urgent_level - a.urgent_level)

    await logSystemAction(
      user.id,
      user.real_name,
      'generate_picking_plans',
      'picking',
      `自动生成采摘计划，共${generatedPlans.length}个计划`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: generatedPlans,
      message: `成功生成${generatedPlans.length}个采摘计划`,
    } as ApiResponse<PickingPlan[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '自动生成采摘计划失败',
    })
  }
})

router.get('/plans/:id/assignments', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const plans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    if (plans.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘计划不存在',
      })
      return
    }

    const assignments = query<PickerAssignment>(
      'SELECT * FROM picker_assignments WHERE plan_id = ? ORDER BY created_at DESC',
      [id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'get_picker_assignments',
      'picking',
      `获取采摘计划分配列表：${plans[0].field_name}，共${assignments.length}个分配`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: assignments,
    } as ApiResponse<PickerAssignment[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取采摘员分配列表失败',
    })
  }
})

router.post('/plans/:id/assignments', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const plans = query<PickingPlan>(
      'SELECT * FROM picking_plans WHERE id = ?',
      [id]
    )

    if (plans.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘计划不存在',
      })
      return
    }

    const validation = assignPickerSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data

    const pickers = query<Picker>(
      'SELECT * FROM pickers WHERE id = ?',
      [data.picker_id]
    )

    if (pickers.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘员不存在',
      })
      return
    }

    const picker = pickers[0]
    const planDate = plans[0].scheduled_date

    const existingAssignments = query<PickerAssignment>(
      `SELECT pa.* FROM picker_assignments pa
       JOIN picking_plans pp ON pa.plan_id = pp.id
       WHERE pa.picker_id = ? AND pp.scheduled_date = ? AND pa.status != 'cancelled'`,
      [data.picker_id, planDate]
    )

    const totalAssignedHours = existingAssignments.reduce(
      (sum, assignment) => sum + assignment.assigned_hours,
      0
    )

    if (totalAssignedHours + data.assigned_hours > picker.daily_work_hours_limit) {
      res.status(400).json({
        success: false,
        error: `采摘员当日已分配${totalAssignedHours}小时，加上本次分配${data.assigned_hours}小时，超过日工时上限${picker.daily_work_hours_limit}小时`,
      })
      return
    }

    const existingAssignmentForPlan = query<PickerAssignment>(
      "SELECT * FROM picker_assignments WHERE plan_id = ? AND picker_id = ? AND status != 'cancelled'",
      [id, data.picker_id]
    )

    if (existingAssignmentForPlan.length > 0) {
      res.status(400).json({
        success: false,
        error: '该采摘员已分配到此计划',
      })
      return
    }

    const assignmentId = generateId()
    const estimatedQuantity = data.estimated_quantity || data.assigned_hours * picker.efficiency * 50

    executeAndGetId(
      `INSERT INTO picker_assignments (
        id, plan_id, picker_id, picker_name, assigned_hours, estimated_quantity, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [
        assignmentId,
        id,
        data.picker_id,
        data.picker_name,
        data.assigned_hours,
        estimatedQuantity,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'assign_picker',
      'picking',
      `分配采摘员${data.picker_name}到计划：${plans[0].field_name}，分配工时${data.assigned_hours}小时`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdAssignments = query<PickerAssignment>(
      'SELECT * FROM picker_assignments WHERE id = ?',
      [assignmentId]
    )

    res.json({
      success: true,
      data: createdAssignments[0],
      message: '采摘员分配成功',
    } as ApiResponse<PickerAssignment>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '分配采摘员失败',
    })
  }
})

router.delete('/plans/:id/assignments/:assignmentId', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id, assignmentId } = req.params

    const assignments = query<PickerAssignment>(
      'SELECT * FROM picker_assignments WHERE id = ? AND plan_id = ?',
      [assignmentId, id]
    )

    if (assignments.length === 0) {
      res.status(404).json({
        success: false,
        error: '分配记录不存在',
      })
      return
    }

    execute(
      "UPDATE picker_assignments SET status = 'cancelled' WHERE id = ?",
      [assignmentId]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'cancel_picker_assignment',
      'picking',
      `取消采摘员分配：${assignments[0].picker_name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id, assignmentId })
    )

    res.json({
      success: true,
      message: '采摘员分配已取消',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '取消采摘员分配失败',
    })
  }
})

router.get('/pickers', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, skill_level, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (skill_level) {
      whereConditions.push('skill_level = ?')
      params.push(skill_level)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM pickers ${whereSql}`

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

    const pickers = query<Picker>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_pickers',
      'picking',
      `查询采摘员列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: pickers,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<Picker[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询采摘员列表失败',
    })
  }
})

router.post('/pickers', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createPickerSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data

    const existingPickers = query<Picker>(
      'SELECT * FROM pickers WHERE employee_no = ?',
      [data.employee_no]
    )

    if (existingPickers.length > 0) {
      res.status(400).json({
        success: false,
        error: '工号已存在',
      })
      return
    }

    const id = generateId()

    executeAndGetId(
      `INSERT INTO pickers (
        id, employee_no, name, skill_level, daily_work_hours_limit,
        efficiency, phone, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.employee_no,
        data.name,
        data.skill_level,
        data.daily_work_hours_limit,
        data.efficiency,
        data.phone || null,
        data.status,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_picker',
      'picking',
      `新增采摘员：${data.name}（${data.employee_no}）`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdPickers = query<Picker>(
      'SELECT * FROM pickers WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdPickers[0],
      message: '采摘员新增成功',
    } as ApiResponse<Picker>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '新增采摘员失败',
    })
  }
})

router.put('/pickers/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPickers = query<Picker>(
      'SELECT * FROM pickers WHERE id = ?',
      [id]
    )

    if (existingPickers.length === 0) {
      res.status(404).json({
        success: false,
        error: '采摘员不存在',
      })
      return
    }

    const validation = updatePickerSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data

    if (data.employee_no && data.employee_no !== existingPickers[0].employee_no) {
      const duplicatePickers = query<Picker>(
        'SELECT * FROM pickers WHERE employee_no = ? AND id != ?',
        [data.employee_no, id]
      )
      if (duplicatePickers.length > 0) {
        res.status(400).json({
          success: false,
          error: '工号已存在',
        })
        return
      }
    }

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (data.employee_no !== undefined) {
      updateFields.push('employee_no = ?')
      updateParams.push(data.employee_no)
    }
    if (data.name !== undefined) {
      updateFields.push('name = ?')
      updateParams.push(data.name)
    }
    if (data.skill_level !== undefined) {
      updateFields.push('skill_level = ?')
      updateParams.push(data.skill_level)
    }
    if (data.daily_work_hours_limit !== undefined) {
      updateFields.push('daily_work_hours_limit = ?')
      updateParams.push(data.daily_work_hours_limit)
    }
    if (data.efficiency !== undefined) {
      updateFields.push('efficiency = ?')
      updateParams.push(data.efficiency)
    }
    if (data.phone !== undefined) {
      updateFields.push('phone = ?')
      updateParams.push(data.phone)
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

    updateFields.push('created_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE pickers SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_picker',
      'picking',
      `更新采摘员信息：${existingPickers[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedPickers = query<Picker>(
      'SELECT * FROM pickers WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedPickers[0],
      message: '采摘员信息更新成功',
    } as ApiResponse<Picker>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新采摘员信息失败',
    })
  }
})

router.get('/shift-swaps', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, requester_id, startDate, endDate, page, pageSize, sortBy, sortOrder } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (requester_id) {
      whereConditions.push('requester_id = ?')
      params.push(requester_id)
    }
    if (startDate) {
      whereConditions.push('target_date >= ?')
      params.push(startDate)
    }
    if (endDate) {
      whereConditions.push('target_date <= ?')
      params.push(endDate)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM shift_swap_requests ${whereSql}`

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

    const requests = query<ShiftSwapRequest>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_shift_swaps',
      'picking',
      `查询调班申请列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: requests,
      total,
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
    } as ApiResponse<ShiftSwapRequest[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询调班申请列表失败',
    })
  }
})

router.post('/shift-swaps', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createShiftSwapSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const data = validation.data
    const id = generateId()

    executeAndGetId(
      `INSERT INTO shift_swap_requests (
        id, requester_id, requester_name, target_date, original_shift,
        target_shift, reason, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        id,
        data.requester_id,
        data.requester_name,
        data.target_date,
        data.original_shift,
        data.target_shift,
        data.reason || null,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_shift_swap',
      'picking',
      `提交调班申请：${data.requester_name} - ${data.target_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdRequests = query<ShiftSwapRequest>(
      'SELECT * FROM shift_swap_requests WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdRequests[0],
      message: '调班申请提交成功',
    } as ApiResponse<ShiftSwapRequest>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '提交调班申请失败',
    })
  }
})

router.post('/shift-swaps/:id/approve', authenticateToken, requireRoles('admin', 'picking_leader'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingRequests = query<ShiftSwapRequest>(
      'SELECT * FROM shift_swap_requests WHERE id = ?',
      [id]
    )

    if (existingRequests.length === 0) {
      res.status(404).json({
        success: false,
        error: '调班申请不存在',
      })
      return
    }

    if (existingRequests[0].status !== 'pending') {
      res.status(400).json({
        success: false,
        error: '该申请已审批，无法重复审批',
      })
      return
    }

    const validation = approveShiftSwapSchema.safeParse(req.body)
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
      `UPDATE shift_swap_requests SET 
        status = ?, approver_id = ?, approver_name = ?, 
        approval_comments = ?, approved_at = CURRENT_TIMESTAMP 
      WHERE id = ?`,
      [newStatus, user.id, user.real_name, comments || null, id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'approve_shift_swap',
      'picking',
      `${actionName}调班申请：${existingRequests[0].requester_name} - ${existingRequests[0].target_date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedRequests = query<ShiftSwapRequest>(
      'SELECT * FROM shift_swap_requests WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedRequests[0],
      message: `调班申请${actionName}成功`,
    } as ApiResponse<ShiftSwapRequest>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '审批调班申请失败',
    })
  }
})

export default router
