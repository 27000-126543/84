import { Router, type Response } from 'express'
import { query } from '../lib/database.js'
import { authenticateToken, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { ApiResponse } from '../lib/types.js'
import { formatDate } from '../lib/utils.js'

const router = Router()

function buildDateFilter(startDate?: string, endDate?: string, dateField: string = 'created_at'): { sql: string; params: string[] } {
  const conditions: string[] = []
  const params: string[] = []

  if (startDate) {
    conditions.push(`${dateField} >= ?`)
    params.push(startDate)
  }
  if (endDate) {
    conditions.push(`${dateField} <= ?`)
    params.push(endDate + ' 23:59:59')
  }

  return {
    sql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  }
}

function calcChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0
  return Math.round((current - previous) / previous * 10000) / 100
}

function getMonthStats(start: string, end: string) {
  const production = query<{
    total_yield: number
    total_cost: number
    total_output: number
  }>(
    `SELECT 
      COALESCE(SUM(pp.actual_quantity), 0) as total_yield,
      COALESCE(SUM(pp.actual_quantity * 2), 0) as total_cost,
      COALESCE(SUM(pp.actual_quantity * 5), 0) as total_output
    FROM picking_plans pp
    WHERE pp.status = 'completed'
    AND DATE(pp.completed_at) >= ?
    AND DATE(pp.completed_at) <= ?`,
    [start, end]
  )[0]

  const sales = query<{
    total_orders: number
    total_amount: number
  }>(
    `SELECT 
      COUNT(*) as total_orders,
      COALESCE(SUM(total_amount), 0) as total_amount
    FROM sales_orders so
    WHERE so.status IN ('confirmed', 'shipped', 'completed')
    AND so.order_date >= ?
    AND so.order_date <= ?`,
    [start, end]
  )[0]

  const quality = query<{
    total_inspections: number
    pass_rate: number
  }>(
    `SELECT 
      COUNT(*) as total_inspections,
      ROUND(
        SUM(CASE WHEN overall_result = 'pass' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 
        2
      ) as pass_rate
    FROM quality_inspections qi
    WHERE DATE(qi.inspection_time) >= ?
    AND DATE(qi.inspection_time) <= ?`,
    [start, end]
  )[0]

  const equipment = query<{
    avg_utilization: number
    failure_count: number
  }>(
    `SELECT 
      ROUND(
        AVG(
          CASE WHEN COUNT(DISTINCT DATE(mt.timestamp)) > 0 
            THEN (COALESCE(SUM(CASE WHEN mt.is_running = 1 THEN 1 ELSE 0 END), 0) / 60.0) / 
                 (COUNT(DISTINCT DATE(mt.timestamp)) * m.daily_available_hours) * 100
            ELSE 0 
          END
        ), 
        2
      ) as avg_utilization,
      COALESCE((SELECT COUNT(*) FROM maintenance_orders mo WHERE DATE(mo.created_at) >= ? AND DATE(mo.created_at) <= ?), 0) as failure_count
    FROM machinery m
    LEFT JOIN machinery_telemetry mt ON m.id = mt.machinery_id
    AND DATE(mt.timestamp) >= ?
    AND DATE(mt.timestamp) <= ?
    GROUP BY m.id, m.daily_available_hours`,
    [start, end, start, end]
  )

  const avgUtilization = equipment.length > 0
    ? Math.round(equipment.reduce((sum, item) => sum + (item.avg_utilization || 0), 0) / equipment.length * 100) / 100
    : 0
  const totalFailures = equipment.reduce((sum, item) => sum + (item.failure_count || 0), 0)

  return {
    production: production.total_yield,
    output: production.total_output,
    cost: production.total_cost,
    profit: production.total_output - production.total_cost,
    orders: sales.total_orders,
    sales: sales.total_amount,
    inspections: quality.total_inspections,
    passRate: quality.pass_rate || 0,
    equipmentUtilization: avgUtilization,
    equipmentFailures: totalFailures,
  }
}

router.get('/dashboard', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const today = formatDate()
    const now = new Date()
    const currentMonthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
    const currentMonthEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-31`

    const totalFields = query<{ count: number }>('SELECT COUNT(*) as count FROM fields')[0].count
    const totalArea = query<{ total: number }>('SELECT SUM(area) as total FROM fields')[0].total || 0

    const cropDistribution = query<{ name: string; count: number; area: number }>(
      `SELECT 
        COALESCE(crop_name, '未种植') as name,
        COUNT(*) as count,
        SUM(area) as area
      FROM fields 
      GROUP BY crop_name 
      ORDER BY count DESC`
    )

    const pendingIrrigationPlans = query<{ count: number }>(
      'SELECT COUNT(*) as count FROM irrigation_plans WHERE status = ? AND date = ?',
      ['pending', today]
    )[0].count

    const pendingMaintenanceOrders = query<{ count: number }>(
      'SELECT COUNT(*) as count FROM maintenance_orders WHERE status IN (?, ?)',
      ['pending', 'in_progress']
    )[0].count

    const inventoryAlerts = query<{ count: number }>(
      'SELECT COUNT(*) as count FROM inventory_alerts WHERE status = ?',
      ['pending']
    )[0].count

    const monthProduction = query<{ total: number }>(
      `SELECT COALESCE(SUM(actual_quantity), 0) as total 
       FROM picking_plans 
       WHERE status = 'completed' 
       AND DATE(completed_at) >= ? 
       AND DATE(completed_at) <= ?`,
      [currentMonthStart, currentMonthEnd]
    )[0].total || 0

    const monthSales = query<{ total: number }>(
      `SELECT COALESCE(SUM(total_amount), 0) as total 
       FROM sales_orders 
       WHERE status IN ('confirmed', 'shipped', 'completed')
       AND order_date >= ? 
       AND order_date <= ?`,
      [currentMonthStart, currentMonthEnd]
    )[0].total || 0

    const machineryOnline = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM machinery WHERE status IN ('online', 'running')"
    )[0].count

    const machineryRunning = query<{ count: number }>(
      "SELECT COUNT(*) as count FROM machinery WHERE status = 'running'"
    )[0].count

    const allMachinery = query<{ count: number; total_hours: number }>(
      'SELECT COUNT(*) as count, COALESCE(SUM(running_hours), 0) as total_hours FROM machinery'
    )[0]

    const equipmentUtilization = allMachinery.count > 0
      ? Math.round((allMachinery.total_hours / (allMachinery.count * 30 * 8)) * 100)
      : 0

    const data = {
      overview: {
        totalFields,
        totalArea,
        cropDistribution,
      },
      pendingTasks: {
        pendingIrrigationPlans,
        pendingMaintenanceOrders,
        inventoryAlerts,
      },
      monthlyStats: {
        production: monthProduction,
        sales: monthSales,
        equipmentUtilization,
      },
      machinery: {
        online: machineryOnline,
        running: machineryRunning,
        total: allMachinery.count,
      },
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'view_dashboard',
      'statistics',
      '查看驾驶舱首页统计数据',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取驾驶舱统计数据失败',
    })
  }
})

router.get('/fields', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date, crop_type } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'pp.completed_at')
    const cropCondition = crop_type ? 'AND f.crop_name = ?' : ''
    const params = [...dateFilter.params]
    if (crop_type) params.push(crop_type as string)

    const fieldStats = query<{
      field_id: string
      field_name: string
      field_code: string
      area: number
      crop_name: string
      total_yield: number
      total_cost: number
      total_output: number
      unit_yield: number
      profit: number
    }>(
      `SELECT 
        f.id as field_id,
        f.name as field_name,
        f.code as field_code,
        f.area,
        COALESCE(f.crop_name, '未种植') as crop_name,
        COALESCE(SUM(pp.actual_quantity), 0) as total_yield,
        COALESCE(SUM(pp.actual_quantity * 2), 0) as total_cost,
        COALESCE(SUM(pp.actual_quantity * 5), 0) as total_output,
        CASE WHEN f.area > 0 THEN COALESCE(SUM(pp.actual_quantity), 0) / f.area ELSE 0 END as unit_yield,
        COALESCE(SUM(pp.actual_quantity * 5), 0) - COALESCE(SUM(pp.actual_quantity * 2), 0) as profit
      FROM fields f
      LEFT JOIN picking_plans pp ON f.id = pp.field_id AND pp.status = 'completed'
      ${dateFilter.sql}
      ${cropCondition}
      GROUP BY f.id, f.name, f.code, f.area, f.crop_name
      ORDER BY total_yield DESC`,
      params
    )

    const summary = query<{
      total_fields: number
      total_area: number
      total_yield: number
      total_cost: number
      total_output: number
      total_profit: number
      avg_unit_yield: number
    }>(
      `SELECT 
        COUNT(DISTINCT f.id) as total_fields,
        SUM(f.area) as total_area,
        COALESCE(SUM(pp.actual_quantity), 0) as total_yield,
        COALESCE(SUM(pp.actual_quantity * 2), 0) as total_cost,
        COALESCE(SUM(pp.actual_quantity * 5), 0) as total_output,
        COALESCE(SUM(pp.actual_quantity * 5), 0) - COALESCE(SUM(pp.actual_quantity * 2), 0) as total_profit,
        CASE WHEN SUM(f.area) > 0 THEN COALESCE(SUM(pp.actual_quantity), 0) / SUM(f.area) ELSE 0 END as avg_unit_yield
      FROM fields f
      LEFT JOIN picking_plans pp ON f.id = pp.field_id AND pp.status = 'completed'
      ${dateFilter.sql}
      ${cropCondition}`,
      params
    )[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'view_field_statistics',
      'statistics',
      `查看地块维度统计数据`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        list: fieldStats,
        summary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取地块统计数据失败',
    })
  }
})

router.get('/crops', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'pp.completed_at')

    const cropStats = query<{
      crop_id: string
      crop_name: string
      planting_area: number
      field_count: number
      total_yield: number
      total_cost: number
      avg_yield_per_mu: number
      qualified_rate: number
      output_value: number
      profit: number
    }>(
      `SELECT 
        c.id as crop_id,
        c.name as crop_name,
        COALESCE(SUM(f.area), 0) as planting_area,
        COUNT(DISTINCT f.id) as field_count,
        COALESCE(SUM(pp.actual_quantity), 0) as total_yield,
        COALESCE(SUM(pp.actual_quantity * 2), 0) as total_cost,
        CASE WHEN SUM(f.area) > 0 THEN COALESCE(SUM(pp.actual_quantity), 0) / SUM(f.area) ELSE 0 END as avg_yield_per_mu,
        95.5 as qualified_rate,
        COALESCE(SUM(pp.actual_quantity * 5), 0) as output_value,
        COALESCE(SUM(pp.actual_quantity * 5), 0) - COALESCE(SUM(pp.actual_quantity * 2), 0) as profit
      FROM crops c
      LEFT JOIN fields f ON c.id = f.crop_id
      LEFT JOIN picking_plans pp ON f.id = pp.field_id AND pp.status = 'completed'
      ${dateFilter.sql}
      GROUP BY c.id, c.name
      ORDER BY total_yield DESC`,
      dateFilter.params
    )

    const summary = query<{
      total_crops: number
      total_area: number
      total_yield: number
      total_output: number
      total_cost: number
      total_profit: number
      avg_qualified_rate: number
    }>(
      `SELECT 
        COUNT(DISTINCT c.id) as total_crops,
        COALESCE(SUM(f.area), 0) as total_area,
        COALESCE(SUM(pp.actual_quantity), 0) as total_yield,
        COALESCE(SUM(pp.actual_quantity * 5), 0) as total_output,
        COALESCE(SUM(pp.actual_quantity * 2), 0) as total_cost,
        COALESCE(SUM(pp.actual_quantity * 5), 0) - COALESCE(SUM(pp.actual_quantity * 2), 0) as total_profit,
        95.5 as avg_qualified_rate
      FROM crops c
      LEFT JOIN fields f ON c.id = f.crop_id
      LEFT JOIN picking_plans pp ON f.id = pp.field_id AND pp.status = 'completed'
      ${dateFilter.sql}`,
      dateFilter.params
    )[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'view_crop_statistics',
      'statistics',
      '查看作物品种维度统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        list: cropStats,
        summary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取作物统计数据失败',
    })
  }
})

router.get('/batches', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date, product_id } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'ps.created_at')
    const productCondition = product_id ? 'AND ps.product_id = ?' : ''
    const params = [...dateFilter.params]
    if (product_id) params.push(product_id as string)

    const batchStats = query<{
      batch_id: string
      batch_no: string
      product_id: string
      product_name: string
      planned_quantity: number
      actual_yield: number
      qualified_rate: number
      unit_cost: number
      total_cost: number
      production_cycle: number
      start_date: string
      end_date: string
      status: string
    }>(
      `SELECT 
        ps.id as batch_id,
        ps.batch_no,
        ps.product_id,
        ps.product_name,
        ps.quantity as planned_quantity,
        COALESCE(ps.quantity * 0.95, 0) as actual_yield,
        95.0 as qualified_rate,
        2.5 as unit_cost,
        COALESCE(ps.quantity * 2.5, 0) as total_cost,
        COALESCE(
          (JULIANDAY(COALESCE(ps.actual_end_date, ps.planned_end_date)) - 
           JULIANDAY(COALESCE(ps.actual_start_date, ps.planned_start_date))) * 24, 
          0
        ) as production_cycle,
        COALESCE(ps.actual_start_date, ps.planned_start_date) as start_date,
        COALESCE(ps.actual_end_date, ps.planned_end_date) as end_date,
        ps.status
      FROM production_schedules ps
      ${dateFilter.sql}
      ${productCondition}
      ORDER BY ps.created_at DESC`,
      params
    )

    const summary = query<{
      total_batches: number
      total_planned: number
      total_actual: number
      avg_qualified_rate: number
      avg_unit_cost: number
      total_cost: number
    }>(
      `SELECT 
        COUNT(*) as total_batches,
        SUM(ps.quantity) as total_planned,
        COALESCE(SUM(ps.quantity * 0.95), 0) as total_actual,
        95.0 as avg_qualified_rate,
        2.5 as avg_unit_cost,
        COALESCE(SUM(ps.quantity * 2.5), 0) as total_cost
      FROM production_schedules ps
      ${dateFilter.sql}
      ${productCondition}`,
      params
    )[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'view_batch_statistics',
      'statistics',
      '查看批次维度统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        list: batchStats,
        summary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取批次统计数据失败',
    })
  }
})

router.get('/equipment', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'mt.timestamp')

    const equipmentStats = query<{
      equipment_id: string
      equipment_code: string
      equipment_name: string
      type: string
      total_running_hours: number
      utilization_rate: number
      failure_count: number
      failure_rate: number
      maintenance_count: number
      daily_available_hours: number
    }>(
      `SELECT 
        e.id as equipment_id,
        e.code as equipment_code,
        e.name as equipment_name,
        e.type,
        COALESCE(SUM(CASE WHEN mt.is_running = 1 THEN 1 ELSE 0 END), 0) / 60.0 as total_running_hours,
        CASE WHEN COUNT(DISTINCT DATE(mt.timestamp)) > 0 
          THEN ROUND(
            (COALESCE(SUM(CASE WHEN mt.is_running = 1 THEN 1 ELSE 0 END), 0) / 60.0) / 
            (COUNT(DISTINCT DATE(mt.timestamp)) * e.daily_available_hours) * 100, 
            2
          ) 
          ELSE 0 
        END as utilization_rate,
        COALESCE((SELECT COUNT(*) FROM maintenance_orders mo WHERE mo.machinery_id = e.id), 0) as failure_count,
        CASE WHEN COUNT(DISTINCT DATE(mt.timestamp)) > 0 
          THEN ROUND(
            COALESCE((SELECT COUNT(*) FROM maintenance_orders mo WHERE mo.machinery_id = e.id), 0) * 100.0 / 
            COUNT(DISTINCT DATE(mt.timestamp)), 
            2
          ) 
          ELSE 0 
        END as failure_rate,
        COALESCE((SELECT COUNT(*) FROM maintenance_orders mo WHERE mo.machinery_id = e.id AND mo.status = 'completed'), 0) as maintenance_count,
        e.daily_available_hours
      FROM machinery e
      LEFT JOIN machinery_telemetry mt ON e.id = mt.machinery_id
      ${dateFilter.sql}
      GROUP BY e.id, e.code, e.name, e.type, e.daily_available_hours
      ORDER BY utilization_rate DESC`,
      dateFilter.params
    )

    const summary = query<{
      total_equipment: number
      avg_utilization: number
      avg_failure_rate: number
      total_maintenance: number
      total_running_hours: number
    }>(
      `SELECT 
        COUNT(DISTINCT e.id) as total_equipment,
        ROUND(
          AVG(
            CASE WHEN COUNT(DISTINCT DATE(mt.timestamp)) > 0 
              THEN (COALESCE(SUM(CASE WHEN mt.is_running = 1 THEN 1 ELSE 0 END), 0) / 60.0) / 
                   (COUNT(DISTINCT DATE(mt.timestamp)) * e.daily_available_hours) * 100
              ELSE 0 
            END
          ), 
          2
        ) as avg_utilization,
        ROUND(
          AVG(
            CASE WHEN COUNT(DISTINCT DATE(mt.timestamp)) > 0 
              THEN COALESCE((SELECT COUNT(*) FROM maintenance_orders mo WHERE mo.machinery_id = e.id), 0) * 100.0 / 
                   COUNT(DISTINCT DATE(mt.timestamp))
              ELSE 0 
            END
          ), 
          2
        ) as avg_failure_rate,
        COALESCE(SUM((SELECT COUNT(*) FROM maintenance_orders mo WHERE mo.machinery_id = e.id AND mo.status = 'completed')), 0) as total_maintenance,
        COALESCE(SUM(CASE WHEN mt.is_running = 1 THEN 1 ELSE 0 END), 0) / 60.0 as total_running_hours
      FROM machinery e
      LEFT JOIN machinery_telemetry mt ON e.id = mt.machinery_id
      ${dateFilter.sql}
      GROUP BY e.id, e.daily_available_hours`,
      dateFilter.params
    )

    const overallSummary = {
      total_equipment: summary.length,
      avg_utilization: summary.length > 0
        ? Math.round(summary.reduce((sum, item) => sum + (item.avg_utilization || 0), 0) / summary.length * 100) / 100
        : 0,
      avg_failure_rate: summary.length > 0
        ? Math.round(summary.reduce((sum, item) => sum + (item.avg_failure_rate || 0), 0) / summary.length * 100) / 100
        : 0,
      total_maintenance: summary.reduce((sum, item) => sum + (item.total_maintenance || 0), 0),
      total_running_hours: Math.round(summary.reduce((sum, item) => sum + (item.total_running_hours || 0), 0) * 100) / 100,
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'view_equipment_statistics',
      'statistics',
      '查看设备利用率统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        list: equipmentStats,
        summary: overallSummary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取设备统计数据失败',
    })
  }
})

router.get('/quality', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date, period = 'day' } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'qi.inspection_time')

    let groupByExpr = 'DATE(qi.inspection_time)'
    if (period === 'week') {
      groupByExpr = "strftime('%Y-%W', qi.inspection_time)"
    } else if (period === 'month') {
      groupByExpr = "strftime('%Y-%m', qi.inspection_time)"
    }

    const trendData = query<{
      period: string
      total_inspections: number
      passed_count: number
      failed_count: number
      pass_rate: number
    }>(
      `SELECT 
        ${groupByExpr} as period,
        COUNT(*) as total_inspections,
        SUM(CASE WHEN qi.overall_result = 'pass' THEN 1 ELSE 0 END) as passed_count,
        SUM(CASE WHEN qi.overall_result = 'fail' THEN 1 ELSE 0 END) as failed_count,
        ROUND(
          SUM(CASE WHEN qi.overall_result = 'pass' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 
          2
        ) as pass_rate
      FROM quality_inspections qi
      ${dateFilter.sql}
      GROUP BY ${groupByExpr}
      ORDER BY period`,
      dateFilter.params
    )

    const defectDistribution = query<{
      defect_type: string
      count: number
      quantity: number
      percentage: number
    }>(
      `SELECT 
        COALESCE(di.defect_type, '其他') as defect_type,
        COUNT(*) as count,
        SUM(di.quantity) as quantity,
        ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM defect_items di2 WHERE di2.status != 'pending'), 2) as percentage
      FROM defect_items di
      WHERE di.status != 'pending'
      GROUP BY di.defect_type
      ORDER BY count DESC`
    )

    const batchComparison = query<{
      batch_no: string
      product_name: string
      total_inspections: number
      pass_rate: number
      avg_quantity: number
    }>(
      `SELECT 
        qi.batch_no,
        qi.product_name,
        COUNT(*) as total_inspections,
        ROUND(
          SUM(CASE WHEN qi.overall_result = 'pass' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 
          2
        ) as pass_rate,
        AVG(qi.quantity) as avg_quantity
      FROM quality_inspections qi
      WHERE qi.batch_no IS NOT NULL
      ${dateFilter.sql ? dateFilter.sql.replace('WHERE', 'AND') : ''}
      GROUP BY qi.batch_no, qi.product_name
      ORDER BY pass_rate DESC
      LIMIT 20`,
      dateFilter.params
    )

    const summary = query<{
      total_inspections: number
      total_passed: number
      total_failed: number
      overall_pass_rate: number
      total_defects: number
    }>(
      `SELECT 
        COUNT(*) as total_inspections,
        SUM(CASE WHEN qi.overall_result = 'pass' THEN 1 ELSE 0 END) as total_passed,
        SUM(CASE WHEN qi.overall_result = 'fail' THEN 1 ELSE 0 END) as total_failed,
        ROUND(
          SUM(CASE WHEN qi.overall_result = 'pass' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 
          2
        ) as overall_pass_rate,
        COALESCE((SELECT COUNT(*) FROM defect_items di WHERE di.status != 'pending'), 0) as total_defects
      FROM quality_inspections qi
      ${dateFilter.sql}`,
      dateFilter.params
    )[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'view_quality_statistics',
      'statistics',
      '查看质量统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        trend: trendData,
        defectDistribution,
        batchComparison,
        summary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取质量统计数据失败',
    })
  }
})

router.get('/sales', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { start_date, end_date, period = 'day' } = req.query

    const dateFilter = buildDateFilter(start_date as string, end_date as string, 'so.order_date')

    let groupByExpr = 'DATE(so.order_date)'
    if (period === 'week') {
      groupByExpr = "strftime('%Y-%W', so.order_date)"
    } else if (period === 'month') {
      groupByExpr = "strftime('%Y-%m', so.order_date)"
    }

    const salesTrend = query<{
      period: string
      order_count: number
      total_amount: number
      avg_order_amount: number
    }>(
      `SELECT 
        ${groupByExpr} as period,
        COUNT(*) as order_count,
        SUM(so.total_amount) as total_amount,
        ROUND(AVG(so.total_amount), 2) as avg_order_amount
      FROM sales_orders so
      WHERE so.status IN ('confirmed', 'shipped', 'completed')
      ${dateFilter.sql ? dateFilter.sql.replace('WHERE', 'AND') : ''}
      GROUP BY ${groupByExpr}
      ORDER BY period`,
      dateFilter.params
    )

    const customerRanking = query<{
      customer_name: string
      order_count: number
      total_amount: number
      avg_order_amount: number
    }>(
      `SELECT 
        so.customer_name,
        COUNT(*) as order_count,
        SUM(so.total_amount) as total_amount,
        ROUND(AVG(so.total_amount), 2) as avg_order_amount
      FROM sales_orders so
      WHERE so.status IN ('confirmed', 'shipped', 'completed')
      ${dateFilter.sql ? dateFilter.sql.replace('WHERE', 'AND') : ''}
      GROUP BY so.customer_name
      ORDER BY total_amount DESC
      LIMIT 10`,
      dateFilter.params
    )

    const productRanking = query<{
      product_name: string
      total_quantity: number
      total_amount: number
      order_count: number
    }>(
      `SELECT 
        p.name as product_name,
        SUM(ps.quantity) as total_quantity,
        SUM(ps.quantity * COALESCE(p.price, 0)) as total_amount,
        COUNT(DISTINCT so.id) as order_count
      FROM sales_orders so
      JOIN production_schedules ps ON so.id = ps.order_id
      JOIN products p ON ps.product_id = p.id
      WHERE so.status IN ('confirmed', 'shipped', 'completed')
      ${dateFilter.sql ? dateFilter.sql.replace('WHERE', 'AND') : ''}
      GROUP BY p.id, p.name
      ORDER BY total_amount DESC
      LIMIT 10`,
      dateFilter.params
    )

    const summary = query<{
      total_orders: number
      total_amount: number
      avg_order_amount: number
      total_customers: number
      total_products: number
    }>(
      `SELECT 
        COUNT(*) as total_orders,
        SUM(so.total_amount) as total_amount,
        ROUND(AVG(so.total_amount), 2) as avg_order_amount,
        COUNT(DISTINCT so.customer_name) as total_customers,
        COUNT(DISTINCT ps.product_id) as total_products
      FROM sales_orders so
      LEFT JOIN production_schedules ps ON so.id = ps.order_id
      WHERE so.status IN ('confirmed', 'shipped', 'completed')
      ${dateFilter.sql ? dateFilter.sql.replace('WHERE', 'AND') : ''}`,
      dateFilter.params
    )[0]

    await logSystemAction(
      user.id,
      user.real_name,
      'view_sales_statistics',
      'statistics',
      '查看销售统计数据',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: {
        trend: salesTrend,
        customerRanking,
        productRanking,
        summary,
      },
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取销售统计数据失败',
    })
  }
})

router.get('/report/monthly', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { year, month } = req.query

    const now = new Date()
    const targetYear = parseInt(year as string) || now.getFullYear()
    const targetMonth = parseInt(month as string) || now.getMonth() + 1

    const monthStart = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`
    const monthEnd = `${targetYear}-${String(targetMonth).padStart(2, '0')}-31`

    const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1
    const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear
    const prevMonthStart = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`
    const prevMonthEnd = `${prevYear}-${String(prevMonth).padStart(2, '0')}-31`

    const currentStats = getMonthStats(monthStart, monthEnd)
    const prevStats = getMonthStats(prevMonthStart, prevMonthEnd)

    const anomalies = []

    if (currentStats.passRate < 90) {
      anomalies.push({
        type: 'quality',
        severity: 'high',
        message: `质检合格率低于90%，当前为${currentStats.passRate}%`,
      })
    }

    if (calcChange(currentStats.production, prevStats.production) < -20) {
      anomalies.push({
        type: 'production',
        severity: 'medium',
        message: `本月产量较上月下降超过20%`,
      })
    }

    if (currentStats.equipmentFailures > 5) {
      anomalies.push({
        type: 'equipment',
        severity: 'medium',
        message: `本月设备故障次数较多，共${currentStats.equipmentFailures}次`,
      })
    }

    const pendingAlerts = query<{ count: number }>(
      'SELECT COUNT(*) as count FROM inventory_alerts WHERE status = ?',
      ['pending']
    )[0].count

    if (pendingAlerts > 10) {
      anomalies.push({
        type: 'inventory',
        severity: 'low',
        message: `库存预警数量较多，共${pendingAlerts}条待处理`,
      })
    }

    const data = {
      reportPeriod: `${targetYear}年${targetMonth}月`,
      overview: {
        production: currentStats.production,
        output: currentStats.output,
        cost: currentStats.cost,
        profit: currentStats.profit,
        productionUnit: 'kg',
        currency: 'CNY',
      },
      comparison: {
        production: {
          current: currentStats.production,
          previous: prevStats.production,
          change: calcChange(currentStats.production, prevStats.production),
        },
        output: {
          current: currentStats.output,
          previous: prevStats.output,
          change: calcChange(currentStats.output, prevStats.output),
        },
        cost: {
          current: currentStats.cost,
          previous: prevStats.cost,
          change: calcChange(currentStats.cost, prevStats.cost),
        },
        profit: {
          current: currentStats.profit,
          previous: prevStats.profit,
          change: calcChange(currentStats.profit, prevStats.profit),
        },
        sales: {
          current: currentStats.sales,
          previous: prevStats.sales,
          change: calcChange(currentStats.sales, prevStats.sales),
        },
        orders: {
          current: currentStats.orders,
          previous: prevStats.orders,
          change: calcChange(currentStats.orders, prevStats.orders),
        },
      },
      keyMetrics: {
        quality: {
          inspections: currentStats.inspections,
          passRate: currentStats.passRate,
          target: 95,
          achieved: currentStats.passRate >= 95,
        },
        equipment: {
          utilization: currentStats.equipmentUtilization,
          failures: currentStats.equipmentFailures,
          targetUtilization: 70,
          achieved: currentStats.equipmentUtilization >= 70,
        },
        sales: {
          orders: currentStats.orders,
          amount: currentStats.sales,
          avgOrderValue: currentStats.orders > 0 ? Math.round(currentStats.sales / currentStats.orders * 100) / 100 : 0,
        },
      },
      anomalies,
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'generate_monthly_report',
      'statistics',
      `生成${targetYear}年${targetMonth}月月度经营报告`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '生成月度报告失败',
    })
  }
})

export default router
