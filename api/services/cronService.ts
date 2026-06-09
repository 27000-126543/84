import cron from 'node-cron'
import { query, execute, saveDatabase } from '../lib/database.js'
import logger from '../lib/logger.js'
import { generateId, formatDate, addDays, getDaysDifference, stringifyJSON, formatDateTime } from '../lib/utils.js'
import {
  Field,
  SoilData,
  GrowthModel,
  IrrigationPlan,
  Machinery,
  MaintenanceOrder,
  SalesOrder,
  InventoryItem,
  InventoryAlert,
  SystemConfig,
  MachineryTelemetry,
} from '../lib/types.js'
import { io } from '../server.js'

const scheduledTasks: cron.ScheduledTask[] = []

function getConfigValue(key: string, defaultValue: string = 'true'): string {
  try {
    const configs = query<SystemConfig>(
      'SELECT * FROM system_configs WHERE key = ?',
      [key]
    )
    return configs[0]?.value || defaultValue
  } catch (error) {
    logger.error(`读取配置项失败: ${key}`, error)
    return defaultValue
  }
}

function isTaskEnabled(taskKey: string): boolean {
  return getConfigValue(`cron.${taskKey}.enabled`, 'true') === 'true'
}

async function generateIrrigationPlans(): Promise<void> {
  try {
    logger.info('开始执行：自动生成灌溉施肥方案')

    const today = formatDate()

    const fields = query<Field>(
      "SELECT * FROM fields WHERE status = 'in_use' AND crop_id IS NOT NULL"
    )

    if (fields.length === 0) {
      logger.info('没有找到正在种植的地块，跳过灌溉施肥方案生成')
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

      execute(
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
          'system',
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

    await saveDatabase()

    logger.info(`自动生成灌溉施肥方案完成，共生成${generatedPlans.length}个方案`)
  } catch (error) {
    logger.error('自动生成灌溉施肥方案失败:', error)
  }
}

async function checkMachineryMaintenance(): Promise<void> {
  try {
    logger.info('开始执行：检查农机运行时长，生成维保工单')

    const machineryList = query<Machinery>('SELECT * FROM machinery')

    if (machineryList.length === 0) {
      logger.info('没有农机数据，跳过维保检查')
      return
    }

    const createdOrders: MaintenanceOrder[] = []

    for (const machinery of machineryList) {
      const threshold = machinery.next_maintenance_hours ||
        (machinery.last_maintenance_hours + machinery.maintenance_interval)

      if (machinery.running_hours >= threshold) {
        const pendingOrders = query<MaintenanceOrder>(
          'SELECT id FROM maintenance_orders WHERE machinery_id = ? AND status IN (?, ?)',
          [machinery.id, 'pending', 'in_progress']
        )

        if (pendingOrders.length === 0) {
          const maintenanceId = generateId()

          execute(
            `INSERT INTO maintenance_orders (
              id, machinery_id, machinery_name, type, priority, description,
              triggered_by, threshold_hours, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              maintenanceId,
              machinery.id,
              machinery.name,
              'preventive',
              'high',
              `运行时长已达${threshold}小时，需进行维保`,
              'auto',
              threshold,
              'pending',
              formatDateTime(),
            ]
          )

          execute(
            'UPDATE machinery SET next_maintenance_hours = ?, status = ?, updated_at = ? WHERE id = ?',
            [
              machinery.running_hours + machinery.maintenance_interval,
              'maintenance',
              formatDateTime(),
              machinery.id,
            ]
          )

          const newOrder = query<MaintenanceOrder>(
            'SELECT * FROM maintenance_orders WHERE id = ?',
            [maintenanceId]
          )
          if (newOrder.length > 0) {
            createdOrders.push(newOrder[0])

            io.emit('maintenance:new', {
              type: 'maintenance_alert',
              data: newOrder[0],
              message: `农机【${machinery.name}】运行时长已达阈值，自动生成维保工单`,
            })
          }
        }
      }
    }

    await saveDatabase()

    logger.info(`农机维保检查完成，共生成${createdOrders.length}个维保工单`)
  } catch (error) {
    logger.error('检查农机运行时长失败:', error)
  }
}

async function checkOverdueOrders(): Promise<void> {
  try {
    logger.info('开始执行：检查超时未发货订单')

    const today = formatDate()

    const orders = query<SalesOrder>(
      `SELECT * FROM sales_orders 
       WHERE status IN ('draft', 'confirmed') 
       AND delivery_date < ? 
       AND id NOT IN (SELECT order_id FROM shipments WHERE status IN ('shipped', 'delivered'))`,
      [today]
    )

    if (orders.length === 0) {
      logger.info('没有超时未发货订单')
      return
    }

    const overdueCount = orders.length

    for (const order of orders) {
      execute(
        "UPDATE sales_orders SET status = 'overdue', updated_at = ? WHERE id = ?",
        [formatDateTime(), order.id]
      )

      const existingAlerts = query<InventoryAlert>(
        "SELECT id FROM inventory_alerts WHERE type = 'order_overdue' AND item_id = ? AND status = 'pending'",
        [order.id]
      )

      if (existingAlerts.length === 0) {
        const alertId = generateId()
        execute(
          `INSERT INTO inventory_alerts (
            id, item_id, item_name, type, level, current_quantity, threshold, message, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
          [
            alertId,
            order.id,
            order.order_no,
            'order_overdue',
            'high',
            0,
            0,
            `订单【${order.order_no}】已超过交货日期${order.delivery_date}，请及时处理`,
            formatDateTime(),
          ]
        )
      }
    }

    await saveDatabase()

    io.emit('order:overdue', {
      type: 'order_overdue_alert',
      count: overdueCount,
      message: `发现${overdueCount}个超时未发货订单`,
    })

    logger.info(`超时订单检查完成，共发现${overdueCount}个超时订单`)
  } catch (error) {
    logger.error('检查超时未发货订单失败:', error)
  }
}

async function checkInventoryAlerts(): Promise<void> {
  try {
    logger.info('开始执行：检查库存预警')

    const items = query<InventoryItem>('SELECT * FROM inventory_items')

    if (items.length === 0) {
      logger.info('没有库存物料数据，跳过库存预警检查')
      return
    }

    const createdAlerts: InventoryAlert[] = []

    for (const item of items) {
      const availableQuantity = item.quantity - item.reserved_quantity

      if (availableQuantity <= item.safety_stock) {
        const pendingAlerts = query<InventoryAlert>(
          "SELECT * FROM inventory_alerts WHERE item_id = ? AND status = 'pending' AND type = 'low_stock'",
          [item.id]
        )

        if (pendingAlerts.length === 0) {
          const alertId = generateId()
          const alertLevel = availableQuantity <= item.safety_stock * 0.5 ? 'critical' : 'warning'

          execute(
            `INSERT INTO inventory_alerts (
              id, item_id, item_name, type, level, current_quantity, threshold, message, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
            [
              alertId,
              item.id,
              item.name,
              'low_stock',
              alertLevel,
              availableQuantity,
              item.safety_stock,
              `库存${availableQuantity}${item.unit}低于安全库存${item.safety_stock}${item.unit}`,
              formatDateTime(),
            ]
          )

          const newAlert = query<InventoryAlert>(
            'SELECT * FROM inventory_alerts WHERE id = ?',
            [alertId]
          )
          if (newAlert.length > 0) {
            createdAlerts.push(newAlert[0])
          }
        }
      }
    }

    await saveDatabase()

    if (createdAlerts.length > 0) {
      io.emit('inventory:alert', {
        type: 'inventory_alert',
        count: createdAlerts.length,
        data: createdAlerts,
        message: `发现${createdAlerts.length}个库存预警`,
      })
    }

    logger.info(`库存预警检查完成，共生成${createdAlerts.length}个预警`)
  } catch (error) {
    logger.error('检查库存预警失败:', error)
  }
}

async function generateMonthlyReport(): Promise<void> {
  try {
    logger.info('开始执行：生成月度经营报告')

    const now = new Date()
    let targetYear = now.getFullYear()
    let targetMonth = now.getMonth()

    if (targetMonth === 0) {
      targetMonth = 12
      targetYear -= 1
    }

    const monthStart = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`
    const monthEnd = `${targetYear}-${String(targetMonth).padStart(2, '0')}-31`

    const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1
    const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear
    const prevMonthStart = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`
    const prevMonthEnd = `${prevYear}-${String(prevMonth).padStart(2, '0')}-31`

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
      [monthStart, monthEnd]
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
      [monthStart, monthEnd]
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
      [monthStart, monthEnd]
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
      [monthStart, monthEnd, monthStart, monthEnd]
    )

    const avgUtilization = equipment.length > 0
      ? Math.round(equipment.reduce((sum, item) => sum + (item.avg_utilization || 0), 0) / equipment.length * 100) / 100
      : 0
    const totalFailures = equipment.reduce((sum, item) => sum + (item.failure_count || 0), 0)

    const reportData = {
      reportPeriod: `${targetYear}年${targetMonth}月`,
      overview: {
        production: production.total_yield,
        output: production.total_output,
        cost: production.total_cost,
        profit: production.total_output - production.total_cost,
        productionUnit: 'kg',
        currency: 'CNY',
      },
      keyMetrics: {
        quality: {
          inspections: quality.total_inspections,
          passRate: quality.pass_rate || 0,
        },
        equipment: {
          utilization: avgUtilization,
          failures: totalFailures,
        },
        sales: {
          orders: sales.total_orders,
          amount: sales.total_amount,
        },
      },
      generatedAt: formatDateTime(),
    }

    const reportId = generateId()
    const reportSummary = `产量:${production.total_yield}kg, 产值:${production.total_output}元, 利润:${production.total_output - production.total_cost}元, 订单:${sales.total_orders}个, 销售额:${sales.total_amount}元`

    execute(
      `INSERT INTO system_logs (
        id, user_id, user_name, action, module, description, status, response_data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reportId,
        'system',
        '系统',
        'generate_monthly_report',
        'statistics',
        `生成${targetYear}年${targetMonth}月月度经营报告`,
        'success',
        stringifyJSON({
          reportId,
          period: `${targetYear}年${targetMonth}月`,
          summary: reportSummary,
          filePath: `/reports/monthly/${targetYear}-${String(targetMonth).padStart(2, '0')}.pdf`,
          data: reportData,
        }),
        formatDateTime(),
      ]
    )

    await saveDatabase()

    io.emit('report:generated', {
      type: 'monthly_report',
      period: `${targetYear}年${targetMonth}月`,
      reportId,
      summary: reportSummary,
      message: `月度经营报告已生成`,
    })

    logger.info(`月度经营报告生成完成：${targetYear}年${targetMonth}月`)
  } catch (error) {
    logger.error('生成月度经营报告失败:', error)
  }
}

export function simulateMachineryTelemetry(): void {
  try {
    const machineryList = query<Machinery>(
      "SELECT * FROM machinery WHERE status IN ('online', 'running')"
    )

    if (machineryList.length === 0) {
      return
    }

    const count = Math.min(Math.floor(Math.random() * 2) + 2, machineryList.length)
    const shuffled = [...machineryList].sort(() => Math.random() - 0.5)
    const selectedMachinery = shuffled.slice(0, count)

    for (const machinery of selectedMachinery) {
      const isRunning = Math.random() > 0.3 ? 1 : 0
      const engineTemp = 60 + Math.random() * 40
      const fuelLevel = Math.max(10, (machinery.current_params ?
        (JSON.parse(machinery.current_params).fuel_level || 80) : 80) - Math.random() * 2)
      const rpm = isRunning === 1 ? 1500 + Math.random() * 1000 : 0
      const speed = isRunning === 1 ? Math.random() * 20 : 0
      const direction = Math.random() * 360
      const lat = (machinery.current_lat || 30.0) + (Math.random() - 0.5) * 0.01
      const lng = (machinery.current_lng || 120.0) + (Math.random() - 0.5) * 0.01

      const telemetryId = generateId()
      const timestamp = formatDateTime()

      execute(
        `INSERT INTO machinery_telemetry (
          id, machinery_id, engine_temp, fuel_level, rpm, speed, direction,
          lat, lng, is_running, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          telemetryId,
          machinery.id,
          Math.round(engineTemp * 10) / 10,
          Math.round(fuelLevel * 10) / 10,
          Math.round(rpm),
          Math.round(speed * 10) / 10,
          Math.round(direction * 10) / 10,
          Math.round(lat * 100000) / 100000,
          Math.round(lng * 100000) / 100000,
          isRunning,
          timestamp,
        ]
      )

      let newRunningHours = machinery.running_hours
      if (isRunning === 1) {
        newRunningHours = Math.round((machinery.running_hours + 0.05) * 100) / 100
      }

      const currentParams = stringifyJSON({
        engine_temp: Math.round(engineTemp * 10) / 10,
        fuel_level: Math.round(fuelLevel * 10) / 10,
        rpm: Math.round(rpm),
        speed: Math.round(speed * 10) / 10,
        direction: Math.round(direction * 10) / 10,
        is_running: isRunning,
      })

      const newStatus = isRunning === 1 ? 'running' : 'online'

      execute(
        `UPDATE machinery SET 
          current_lat = ?, current_lng = ?, running_hours = ?, 
          current_params = ?, status = ?, updated_at = ? 
        WHERE id = ?`,
        [
          Math.round(lat * 100000) / 100000,
          Math.round(lng * 100000) / 100000,
          newRunningHours,
          currentParams,
          newStatus,
          timestamp,
          machinery.id,
        ]
      )

      const telemetryData = {
        id: telemetryId,
        machinery_id: machinery.id,
        machinery_name: machinery.name,
        engine_temp: Math.round(engineTemp * 10) / 10,
        fuel_level: Math.round(fuelLevel * 10) / 10,
        rpm: Math.round(rpm),
        speed: Math.round(speed * 10) / 10,
        direction: Math.round(direction * 10) / 10,
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
        is_running: isRunning,
        timestamp,
      }

      io.to(`machinery:${machinery.id}`).emit('machinery:telemetry', telemetryData)
      io.emit('machinery:telemetry:all', telemetryData)
    }

    saveDatabase().catch((error) => {
      logger.error('保存遥测数据失败:', error)
    })
  } catch (error) {
    logger.error('模拟农机遥测数据失败:', error)
  }
}

export function initCronJobs(): void {
  try {
    logger.info('正在初始化定时任务...')

    if (isTaskEnabled('irrigation_plan')) {
      const task1 = cron.schedule('0 1 * * *', async () => {
        await generateIrrigationPlans()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task1)
      logger.info('已启用：每日凌晨1点自动生成灌溉施肥方案')
    } else {
      logger.info('已禁用：每日凌晨1点自动生成灌溉施肥方案')
    }

    if (isTaskEnabled('machinery_maintenance')) {
      const task2 = cron.schedule('0 * * * *', async () => {
        await checkMachineryMaintenance()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task2)
      logger.info('已启用：每小时检查农机运行时长')
    } else {
      logger.info('已禁用：每小时检查农机运行时长')
    }

    if (isTaskEnabled('overdue_orders')) {
      const task3 = cron.schedule('0 2 * * *', async () => {
        await checkOverdueOrders()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task3)
      logger.info('已启用：每天凌晨2点检查超时未发货订单')
    } else {
      logger.info('已禁用：每天凌晨2点检查超时未发货订单')
    }

    if (isTaskEnabled('inventory_alert')) {
      const task4 = cron.schedule('0 3 * * 1', async () => {
        await checkInventoryAlerts()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task4)
      logger.info('已启用：每周一凌晨3点检查库存预警')
    } else {
      logger.info('已禁用：每周一凌晨3点检查库存预警')
    }

    if (isTaskEnabled('monthly_report')) {
      const task5 = cron.schedule('0 4 1 * *', async () => {
        await generateMonthlyReport()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task5)
      logger.info('已启用：每月1日凌晨4点生成月度经营报告')
    } else {
      logger.info('已禁用：每月1日凌晨4点生成月度经营报告')
    }

    if (isTaskEnabled('telemetry_simulate')) {
      const task6 = cron.schedule('*/30 * * * * *', () => {
        simulateMachineryTelemetry()
      }, {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      })
      scheduledTasks.push(task6)
      logger.info('已启用：每30秒模拟农机遥测数据')
    } else {
      logger.info('已禁用：每30秒模拟农机遥测数据')
    }

    logger.info(`定时任务初始化完成，共启动${scheduledTasks.length}个任务`)
  } catch (error) {
    logger.error('初始化定时任务失败:', error)
  }
}

export function stopCronJobs(): void {
  try {
    logger.info('正在停止所有定时任务...')

    for (const task of scheduledTasks) {
      task.stop()
    }

    scheduledTasks.length = 0

    logger.info('所有定时任务已停止')
  } catch (error) {
    logger.error('停止定时任务失败:', error)
  }
}

export default {
  initCronJobs,
  stopCronJobs,
  simulateMachineryTelemetry,
  generateIrrigationPlans,
  checkMachineryMaintenance,
  checkOverdueOrders,
  checkInventoryAlerts,
  generateMonthlyReport,
}
