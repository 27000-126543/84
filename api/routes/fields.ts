import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId } from '../lib/database.js'
import { authenticateToken, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { generateId, buildPaginationQuery } from '../lib/utils.js'
import { Field, SoilData, ApiResponse, PaginationParams } from '../lib/types.js'

const router = Router()

const createFieldSchema = z.object({
  code: z.string().min(1, '地块编码不能为空'),
  name: z.string().min(1, '地块名称不能为空'),
  area: z.number().positive('面积必须大于0'),
  unit: z.string().default('mu'),
  soil_fertility: z.string().min(1, '土壤肥力不能为空'),
  soil_type: z.string().optional(),
  ph_value: z.number().optional(),
  crop_id: z.string().optional(),
  crop_name: z.string().optional(),
  planting_date: z.string().optional(),
  expected_harvest_date: z.string().optional(),
  status: z.string().default('idle'),
  location_lat: z.number().optional(),
  location_lng: z.number().optional(),
  location_polygon: z.string().optional(),
  notes: z.string().optional(),
})

const updateFieldSchema = createFieldSchema.partial()

const createSoilDataSchema = z.object({
  moisture: z.number().min(0, '土壤湿度不能小于0').max(100, '土壤湿度不能大于100'),
  temperature: z.number().optional(),
  conductivity: z.number().optional(),
  nitrogen: z.number().optional(),
  phosphorus: z.number().optional(),
  potassium: z.number().optional(),
  measured_at: z.string().optional(),
})

router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { status, crop_id, page, pageSize, sortBy, sortOrder } = req.query

    const conditions: string[] = []
    const params: unknown[] = []

    if (status && typeof status === 'string') {
      conditions.push('status = ?')
      params.push(status)
    }
    if (crop_id && typeof crop_id === 'string') {
      conditions.push('crop_id = ?')
      params.push(crop_id)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const baseSql = `SELECT * FROM fields ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 20,
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const fields = query<Field>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'query_fields',
      'fields',
      `查询地块列表`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: fields,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse<Field[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询地块列表失败',
    })
  }
})

router.get('/summary', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!

    const totalFields = query<{ count: number }>('SELECT COUNT(*) as count FROM fields')
    const idleFields = query<{ count: number }>("SELECT COUNT(*) as count FROM fields WHERE status = 'idle'")
    const plantingFields = query<{ count: number }>("SELECT COUNT(*) as count FROM fields WHERE status = 'planting'")
    const harvestingFields = query<{ count: number }>("SELECT COUNT(*) as count FROM fields WHERE status = 'harvesting'")
    const totalArea = query<{ total: number }>('SELECT SUM(area) as total FROM fields')

    const summary = {
      total_fields: totalFields[0]?.count || 0,
      idle_fields: idleFields[0]?.count || 0,
      planting_fields: plantingFields[0]?.count || 0,
      harvesting_fields: harvestingFields[0]?.count || 0,
      total_area: totalArea[0]?.total || 0,
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_fields_summary',
      'fields',
      `获取地块统计概览`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: summary,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取地块统计概览失败',
    })
  }
})

router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const fields = query<Field>('SELECT * FROM fields WHERE id = ?', [id])

    if (fields.length === 0) {
      res.status(404).json({
        success: false,
        error: '地块不存在',
      })
      return
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'get_field_detail',
      'fields',
      `获取地块详情: ${fields[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: fields[0],
    } as ApiResponse<Field>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取地块详情失败',
    })
  }
})

router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const validation = createFieldSchema.safeParse(req.body)

    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const existingField = query<Field>('SELECT * FROM fields WHERE code = ?', [validation.data.code])
    if (existingField.length > 0) {
      res.status(400).json({
        success: false,
        error: '地块编码已存在',
      })
      return
    }

    const id = generateId()
    const {
      code, name, area, unit, soil_fertility, soil_type, ph_value,
      crop_id, crop_name, planting_date, expected_harvest_date,
      status, location_lat, location_lng, location_polygon, notes
    } = validation.data

    executeAndGetId(
      `INSERT INTO fields (
        id, code, name, area, unit, soil_fertility, soil_type, ph_value,
        crop_id, crop_name, planting_date, expected_harvest_date, status,
        location_lat, location_lng, location_polygon, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, code, name, area, unit, soil_fertility, soil_type, ph_value,
        crop_id || null, crop_name || null, planting_date || null, expected_harvest_date || null,
        status, location_lat || null, location_lng || null, location_polygon || null,
        notes || null, user.id
      ]
    )

    const newField = query<Field>('SELECT * FROM fields WHERE id = ?', [id])[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'create_field',
      'fields',
      `创建地块: ${name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(newField)
    )

    res.status(201).json({
      success: true,
      data: newField,
      message: '地块创建成功',
    } as ApiResponse<Field>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建地块失败',
    })
  }
})

router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingFields = query<Field>('SELECT * FROM fields WHERE id = ?', [id])
    if (existingFields.length === 0) {
      res.status(404).json({
        success: false,
        error: '地块不存在',
      })
      return
    }

    const validation = updateFieldSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    if (validation.data.code) {
      const duplicateFields = query<Field>('SELECT * FROM fields WHERE code = ? AND id != ?', [validation.data.code, id])
      if (duplicateFields.length > 0) {
        res.status(400).json({
          success: false,
          error: '地块编码已存在',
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
    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE fields SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    const updatedField = query<Field>('SELECT * FROM fields WHERE id = ?', [id])[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'update_field',
      'fields',
      `更新地块: ${updatedField.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(updatedField)
    )

    res.json({
      success: true,
      data: updatedField,
      message: '地块更新成功',
    } as ApiResponse<Field>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新地块失败',
    })
  }
})

router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingFields = query<Field>('SELECT * FROM fields WHERE id = ?', [id])
    if (existingFields.length === 0) {
      res.status(404).json({
        success: false,
        error: '地块不存在',
      })
      return
    }

    const field = existingFields[0]

    execute('DELETE FROM soil_data WHERE field_id = ?', [id])
    execute('DELETE FROM fields WHERE id = ?', [id])

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_field',
      'fields',
      `删除地块: ${field.name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '地块删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除地块失败',
    })
  }
})

router.get('/:id/soil-data', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params
    const { start_date, end_date, page, pageSize } = req.query

    const existingFields = query<Field>('SELECT * FROM fields WHERE id = ?', [id])
    if (existingFields.length === 0) {
      res.status(404).json({
        success: false,
        error: '地块不存在',
      })
      return
    }

    const conditions: string[] = ['field_id = ?']
    const params: unknown[] = [id]

    if (start_date && typeof start_date === 'string') {
      conditions.push('measured_at >= ?')
      params.push(start_date)
    }
    if (end_date && typeof end_date === 'string') {
      conditions.push('measured_at <= ?')
      params.push(end_date)
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`
    const baseSql = `SELECT * FROM soil_data ${whereClause}`

    const paginationParams: PaginationParams = {
      page: page ? parseInt(page as string) : 1,
      pageSize: pageSize ? parseInt(pageSize as string) : 50,
      sortBy: 'measured_at',
      sortOrder: 'desc',
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, paginationParams)

    const soilData = query<SoilData>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      user.id,
      user.real_name,
      'get_soil_data',
      'fields',
      `获取地块土壤墒情数据: ${existingFields[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: soilData,
      total,
      page: paginationParams.page,
      pageSize: paginationParams.pageSize,
    } as ApiResponse<SoilData[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取土壤墒情数据失败',
    })
  }
})

router.post('/:id/soil-data', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { id } = req.params

    const existingFields = query<Field>('SELECT * FROM fields WHERE id = ?', [id])
    if (existingFields.length === 0) {
      res.status(404).json({
        success: false,
        error: '地块不存在',
      })
      return
    }

    const validation = createSoilDataSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const soilId = generateId()
    const { moisture, temperature, conductivity, nitrogen, phosphorus, potassium, measured_at } = validation.data

    executeAndGetId(
      `INSERT INTO soil_data (
        id, field_id, moisture, temperature, conductivity, nitrogen, phosphorus, potassium, measured_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        soilId, id, moisture, temperature || null, conductivity || null,
        nitrogen || null, phosphorus || null, potassium || null,
        measured_at || null
      ]
    )

    const newSoilData = query<SoilData>('SELECT * FROM soil_data WHERE id = ?', [soilId])[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'create_soil_data',
      'fields',
      `新增土壤墒情数据: ${existingFields[0].name}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body),
      JSON.stringify(newSoilData)
    )

    res.status(201).json({
      success: true,
      data: newSoilData,
      message: '土壤墒情数据创建成功',
    } as ApiResponse<SoilData>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建土壤墒情数据失败',
    })
  }
})

export default router
