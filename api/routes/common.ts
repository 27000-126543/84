import { Router, type Response } from 'express'
import { query, execute } from '../lib/database.js'
import { authenticateToken, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { formatDate, addDays } from '../lib/utils.js'
import {
  Crop,
  GrowthModel,
  Field,
  Machinery,
  MaintenanceTeam,
  Picker,
  Equipment,
  Product,
  InventoryItem,
  User,
  ApiResponse
} from '../lib/types.js'

const router = Router()

type WeatherCondition = '晴' | '多云' | '雨' | '雪'

interface WeatherForecast {
  date: string
  high_temp: number
  low_temp: number
  precipitation_probability: number
  humidity: number
  wind_speed: number
  condition: WeatherCondition
}

interface WebSocketPushRequest {
  channel: string
  message: string
  data?: unknown
}

router.get('/crops', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const crops = query<Crop>(
      'SELECT id, code, name, category FROM crops ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: crops,
    } as ApiResponse<Crop[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取作物列表失败',
    })
  }
})

router.get('/crops/:id/growth-models', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const growthModels = query<GrowthModel>(
      'SELECT * FROM growth_models WHERE crop_id = ? ORDER BY stage_order ASC',
      [id]
    )

    res.json({
      success: true,
      data: growthModels,
    } as ApiResponse<GrowthModel[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取生长模型失败',
    })
  }
})

router.get('/fields', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const fields = query<Field>(
      'SELECT id, code, name, area, unit, status, crop_id, crop_name FROM fields ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: fields,
    } as ApiResponse<Field[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取地块列表失败',
    })
  }
})

router.get('/fields/active', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const fields = query<Field>(
      'SELECT id, code, name, area, unit, crop_id, crop_name, planting_date, expected_harvest_date FROM fields WHERE status = ? ORDER BY created_at DESC',
      ['growing']
    )

    res.json({
      success: true,
      data: fields,
    } as ApiResponse<Field[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取正在种植的地块列表失败',
    })
  }
})

router.get('/machinery', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const machineryList = query<Machinery>(
      'SELECT id, code, name, type, model, status, operator_id, operator_name FROM machinery ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: machineryList,
    } as ApiResponse<Machinery[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取农机列表失败',
    })
  }
})

router.get('/machinery/available', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const machineryList = query<Machinery>(
      'SELECT id, code, name, type, model, operator_id, operator_name FROM machinery WHERE status IN (?, ?) ORDER BY created_at DESC',
      ['online', 'offline']
    )

    res.json({
      success: true,
      data: machineryList,
    } as ApiResponse<Machinery[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取可用农机列表失败',
    })
  }
})

router.get('/maintenance-teams', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const teams = query<MaintenanceTeam>(
      'SELECT id, name, leader, skills FROM maintenance_teams WHERE status = ? ORDER BY created_at DESC',
      ['active']
    )

    res.json({
      success: true,
      data: teams,
    } as ApiResponse<MaintenanceTeam[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取维保班组列表失败',
    })
  }
})

router.get('/pickers', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const pickers = query<Picker>(
      'SELECT id, employee_no, name, skill_level, status FROM pickers WHERE status = ? ORDER BY created_at DESC',
      ['available']
    )

    res.json({
      success: true,
      data: pickers,
    } as ApiResponse<Picker[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取采摘员列表失败',
    })
  }
})

router.get('/equipment', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const equipmentList = query<Equipment>(
      'SELECT id, code, name, type, model, status FROM equipment ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: equipmentList,
    } as ApiResponse<Equipment[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取加工设备列表失败',
    })
  }
})

router.get('/products', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const products = query<Product>(
      'SELECT id, code, name, category, spec, unit, price FROM products ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: products,
    } as ApiResponse<Product[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取产品列表失败',
    })
  }
})

router.get('/inventory/items', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const items = query<InventoryItem>(
      'SELECT id, sku, name, category, unit, available_quantity FROM inventory_items ORDER BY created_at DESC'
    )

    res.json({
      success: true,
      data: items,
    } as ApiResponse<InventoryItem[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取库存物料列表失败',
    })
  }
})

router.get('/inventory/available', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const items = query<InventoryItem>(
      'SELECT id, sku, name, category, unit, available_quantity FROM inventory_items WHERE available_quantity > 0 AND status = ? ORDER BY created_at DESC',
      ['normal']
    )

    res.json({
      success: true,
      data: items,
    } as ApiResponse<InventoryItem[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取可用库存物料列表失败',
    })
  }
})

router.get('/users/by-role/:role', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role } = req.params

    const users = query<Pick<User, 'id' | 'username' | 'real_name' | 'role'>>(
      'SELECT id, username, real_name, role FROM users WHERE role = ? AND status = ? ORDER BY created_at DESC',
      [role, 'active']
    )

    res.json({
      success: true,
      data: users,
    } as ApiResponse<Pick<User, 'id' | 'username' | 'real_name' | 'role'>[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取用户列表失败',
    })
  }
})

router.get('/dashboard/weather', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const conditions: WeatherCondition[] = ['晴', '多云', '雨', '雪']
    const forecast: WeatherForecast[] = []
    const today = new Date()

    for (let i = 0; i < 7; i++) {
      const conditionIndex = Math.floor(Math.random() * conditions.length)
      const baseTemp = 20 + Math.floor(Math.random() * 10)

      forecast.push({
        date: addDays(formatDate(today), i),
        high_temp: baseTemp + Math.floor(Math.random() * 5),
        low_temp: baseTemp - 5 - Math.floor(Math.random() * 5),
        precipitation_probability: Math.floor(Math.random() * 100),
        humidity: 40 + Math.floor(Math.random() * 40),
        wind_speed: Math.floor(Math.random() * 15),
        condition: conditions[conditionIndex],
      })
    }

    res.json({
      success: true,
      data: forecast,
    } as ApiResponse<WeatherForecast[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取气象预报数据失败',
    })
  }
})

router.post('/websocket/push', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { channel, message, data } = req.body as WebSocketPushRequest

    if (!channel || !message) {
      res.status(400).json({
        success: false,
        error: '频道和消息不能为空',
      })
      return
    }

    const user = req.user

    await logSystemAction(
      user?.id,
      user?.real_name,
      'websocket_push',
      'common',
      `推送消息到频道: ${channel}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ channel, message, data }),
      undefined,
      'success'
    )

    execute(
      `INSERT INTO system_logs (
        id, user_id, user_name, action, module, description,
        ip_address, user_agent, request_params, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        crypto.randomUUID(),
        user?.id || null,
        user?.real_name || null,
        'websocket_push',
        'common',
        `WebSocket推送: ${channel} - ${message}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify({ channel, message, data }),
        'success',
      ]
    )

    res.json({
      success: true,
      data: {
        channel,
        pushed: true,
      },
      message: '消息推送成功',
    } as ApiResponse<{ channel: string; pushed: boolean }>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '消息推送失败',
    })
  }
})

export default router
