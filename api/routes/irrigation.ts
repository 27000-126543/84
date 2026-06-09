import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId } from '../lib/database.js'
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery, formatDate, stringifyJSON, getDaysDifference } from '../lib/utils.js'
import { IrrigationPlan, Field, SoilData, GrowthModel, ApiResponse } from '../lib/types.js'

const router = Router()

const createSchema = z.object({
  field_id: z.string().min(1, '地块ID不能为空'),
  field_name: z.string().min(1, '地块名称不能为空'),
  date: z.string().min(1, '日期不能为空'),
  irrigation_amount: z.number().min(0, '灌溉量不能为负数'),
  irrigation_start_time: z.string().optional(),
  irrigation_end_time: z.string().optional(),
  fertilizers: z.string().optional(),
  weather_data: z.string().optional(),
  soil_data: z.string().optional(),
  growth_stage: z.string().optional(),
})

const updateSchema = z.object({
  field_id: z.string().min(1, '地块ID不能为空').optional(),
  field_name: z.string().min(1, '地块名称不能为空').optional(),
  date: z.string().min(1, '日期不能为空').optional(),
  irrigation_amount: z.number().min(0, '灌溉量不能为负数').optional(),
  irrigation_start_time: z.string().optional(),
  irrigation_end_time: z.string().optional(),
  fertilizers: z.string().optional(),
  weather_data: z.string().optional(),
  soil_data: z.string().optional(),
  growth_stage: z.string().optional(),
  status: z.string().optional(),
})

const approveSchema = z.object({
  action: z.enum(['approve', 'reject'], { message: '审批操作只能是approve或reject' }),
  comments: z.string().optional(),
})

router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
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
      whereConditions.push('date >= ?')
      params.push(startDate)
    }
    if (endDate) {
      whereConditions.push('date <= ?')
      params.push(endDate)
    }
    if (field_id) {
      whereConditions.push('field_id = ?')
      params.push(field_id)
    }

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM irrigation_plans ${whereSql}`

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

    const plans = query<IrrigationPlan>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_irrigation_plans',
      'irrigation',
      `查询灌溉施肥方案列表，共${total}条记录`,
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
    } as ApiResponse<IrrigationPlan[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询灌溉施肥方案列表失败',
    })
  }
})

router.get('/pending/count', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const result = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM irrigation_plans WHERE status = 'pending'"
    )
    const count = result[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'get_pending_irrigation_count',
      'irrigation',
      `获取待审批灌溉施肥方案数量：${count}`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: { count },
    } as ApiResponse<{ count: number }>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取待审批方案数量失败',
    })
  }
})

router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const plans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    if (plans.length === 0) {
      res.status(404).json({
        success: false,
        error: '灌溉施肥方案不存在',
      })
      return
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_irrigation_plan',
      'irrigation',
      `查看灌溉施肥方案详情：${plans[0].field_name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: plans[0],
    } as ApiResponse<IrrigationPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取灌溉施肥方案详情失败',
    })
  }
})

router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createSchema.safeParse(req.body)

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
      `INSERT INTO irrigation_plans (
        id, field_id, field_name, date, irrigation_amount,
        irrigation_start_time, irrigation_end_time, fertilizers,
        weather_data, soil_data, growth_stage, status, generated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        id,
        data.field_id,
        data.field_name,
        data.date,
        data.irrigation_amount,
        data.irrigation_start_time || null,
        data.irrigation_end_time || null,
        data.fertilizers || null,
        data.weather_data || null,
        data.soil_data || null,
        data.growth_stage || null,
        user.id,
      ]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'create_irrigation_plan',
      'irrigation',
      `创建灌溉施肥方案：${data.field_name} - ${data.date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const createdPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: createdPlans[0],
      message: '灌溉施肥方案创建成功',
    } as ApiResponse<IrrigationPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建灌溉施肥方案失败',
    })
  }
})

router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    if (existingPlans.length === 0) {
      res.status(404).json({
        success: false,
        error: '灌溉施肥方案不存在',
      })
      return
    }

    const validation = updateSchema.safeParse(req.body)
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
    if (data.date !== undefined) {
      updateFields.push('date = ?')
      updateParams.push(data.date)
    }
    if (data.irrigation_amount !== undefined) {
      updateFields.push('irrigation_amount = ?')
      updateParams.push(data.irrigation_amount)
    }
    if (data.irrigation_start_time !== undefined) {
      updateFields.push('irrigation_start_time = ?')
      updateParams.push(data.irrigation_start_time)
    }
    if (data.irrigation_end_time !== undefined) {
      updateFields.push('irrigation_end_time = ?')
      updateParams.push(data.irrigation_end_time)
    }
    if (data.fertilizers !== undefined) {
      updateFields.push('fertilizers = ?')
      updateParams.push(data.fertilizers)
    }
    if (data.weather_data !== undefined) {
      updateFields.push('weather_data = ?')
      updateParams.push(data.weather_data)
    }
    if (data.soil_data !== undefined) {
      updateFields.push('soil_data = ?')
      updateParams.push(data.soil_data)
    }
    if (data.growth_stage !== undefined) {
      updateFields.push('growth_stage = ?')
      updateParams.push(data.growth_stage)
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

    updateParams.push(id)
    updateFields.push('created_at = CURRENT_TIMESTAMP')

    execute(
      `UPDATE irrigation_plans SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'update_irrigation_plan',
      'irrigation',
      `更新灌溉施肥方案：${existingPlans[0].field_name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedPlans[0],
      message: '灌溉施肥方案更新成功',
    } as ApiResponse<IrrigationPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新灌溉施肥方案失败',
    })
  }
})

router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    if (existingPlans.length === 0) {
      res.status(404).json({
        success: false,
        error: '灌溉施肥方案不存在',
      })
      return
    }

    execute('DELETE FROM irrigation_plans WHERE id = ?', [id])

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_irrigation_plan',
      'irrigation',
      `删除灌溉施肥方案：${existingPlans[0].field_name} - ${existingPlans[0].date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '灌溉施肥方案删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除灌溉施肥方案失败',
    })
  }
})

router.post('/:id/approve', authenticateToken, requireRoles('admin', 'tech_manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    if (existingPlans.length === 0) {
      res.status(404).json({
        success: false,
        error: '灌溉施肥方案不存在',
      })
      return
    }

    if (existingPlans[0].status !== 'pending') {
      res.status(400).json({
        success: false,
        error: '该方案已审批，无法重复审批',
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
      `UPDATE irrigation_plans SET 
        status = ?, approver_id = ?, approver_name = ?, 
        approval_comments = ?, approved_at = CURRENT_TIMESTAMP 
      WHERE id = ?`,
      [newStatus, user.id, user.real_name, comments || null, id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'approve_irrigation_plan',
      'irrigation',
      `${actionName}灌溉施肥方案：${existingPlans[0].field_name} - ${existingPlans[0].date}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    const updatedPlans = query<IrrigationPlan>(
      'SELECT * FROM irrigation_plans WHERE id = ?',
      [id]
    )

    res.json({
      success: true,
      data: updatedPlans[0],
      message: `方案${actionName}成功`,
    } as ApiResponse<IrrigationPlan>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '审批灌溉施肥方案失败',
    })
  }
})

router.post('/generate', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const today = formatDate()

    const fields = query<Field>(
      "SELECT * FROM fields WHERE status = 'in_use' AND crop_id IS NOT NULL"
    )

    if (fields.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有找到正在种植的地块',
      })
      return
    }

    const generatedPlans: IrrigationPlan[] = []

    for (const field of fields) {
      const latestSoilData = query<SoilData>(
        'SELECT * FROM soil_data WHERE field_id = ? ORDER BY measured_at DESC LIMIT 1',
        [field.id]
      )

      const soilData = latestSoilData[0] || null

      let growthModel: GrowthModel | null = null
      let growthStage = ''
      let irrigationAmount = 30
      const fertilizers: Array<{ name: string; amount: number; unit: string }> = []

      if (field.planting_date && field.crop_id) {
        const daysSincePlanting = getDaysDifference(today, field.planting_date)

        const models = query<GrowthModel>(
          'SELECT * FROM growth_models WHERE crop_id = ? ORDER BY stage_order',
          [field.crop_id]
        )

        for (const model of models) {
          if (model.days_from_planting && daysSincePlanting >= model.days_from_planting) {
            growthModel = model
            growthStage = model.stage_name
          }
        }

        if (growthModel) {
          irrigationAmount = growthModel.water_needs_m3_per_mu || 30

          if (growthModel.nitrogen_needs_kg_per_mu) {
            fertilizers.push({ name: '氮肥', amount: growthModel.nitrogen_needs_kg_per_mu, unit: 'kg/亩' })
          }
          if (growthModel.phosphorus_needs_kg_per_mu) {
            fertilizers.push({ name: '磷肥', amount: growthModel.phosphorus_needs_kg_per_mu, unit: 'kg/亩' })
          }
          if (growthModel.potassium_needs_kg_per_mu) {
            fertilizers.push({ name: '钾肥', amount: growthModel.potassium_needs_kg_per_mu, unit: 'kg/亩' })
          }
        }
      }

      if (soilData && soilData.moisture < 40) {
        irrigationAmount *= 1.2
      } else if (soilData && soilData.moisture > 70) {
        irrigationAmount *= 0.8
      }

      if (soilData && soilData.nitrogen && soilData.nitrogen < 50) {
        const existingFertilizer = fertilizers.find(f => f.name === '氮肥')
        if (existingFertilizer) {
          existingFertilizer.amount *= 1.3
        } else {
          fertilizers.push({ name: '氮肥', amount: 15, unit: 'kg/亩' })
        }
      }

      const planId = generateId()

      executeAndGetId(
        `INSERT INTO irrigation_plans (
          id, field_id, field_name, date, irrigation_amount,
          fertilizers, soil_data, growth_stage, status, generated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          planId,
          field.id,
          field.name,
          today,
          Math.round(irrigationAmount * 100) / 100,
          fertilizers.length > 0 ? stringifyJSON(fertilizers) : null,
          soilData ? stringifyJSON(soilData) : null,
          growthStage || null,
          user.id,
        ]
      )

      const createdPlans = query<IrrigationPlan>(
        'SELECT * FROM irrigation_plans WHERE id = ?',
        [planId]
      )
      if (createdPlans.length > 0) {
        generatedPlans.push(createdPlans[0])
      }
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'generate_irrigation_plans',
      'irrigation',
      `自动生成今日灌溉施肥方案，共${generatedPlans.length}个地块`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: generatedPlans,
      message: `成功生成${generatedPlans.length}个灌溉施肥方案`,
    } as ApiResponse<IrrigationPlan[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '自动生成灌溉施肥方案失败',
    })
  }
})

export default router
