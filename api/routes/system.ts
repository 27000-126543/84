import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute, executeAndGetId } from '../lib/database.js'
import { generateId, buildPaginationQuery } from '../lib/utils.js'
import { authenticateToken, requireRoles, hashPassword, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { User, SystemConfig, SystemLog, ApiResponse, RoleType } from '../lib/types.js'

const router = Router()

router.use(authenticateToken)
router.use(requireRoles('admin'))

const userSchema = z.object({
  username: z.string().min(1, '用户名不能为空'),
  password: z.string().min(6, '密码长度不能少于6位'),
  real_name: z.string().min(1, '真实姓名不能为空'),
  role: z.string().min(1, '角色不能为空'),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  phone: z.string().optional(),
  avatar: z.string().optional(),
  status: z.enum(['active', 'inactive']).default('active'),
})

const userUpdateSchema = z.object({
  username: z.string().min(1, '用户名不能为空').optional(),
  real_name: z.string().min(1, '真实姓名不能为空').optional(),
  role: z.string().min(1, '角色不能为空').optional(),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  phone: z.string().optional(),
  avatar: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
})

const configSchema = z.object({
  key: z.string().min(1, '配置键不能为空'),
  value: z.string().optional(),
  description: z.string().optional(),
})

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, '新密码长度不能少于6位'),
})

const rolePermissions: Record<RoleType, { name: string; description: string; permissions: string[] }> = {
  admin: {
    name: '系统管理员',
    description: '拥有系统所有权限，包括用户管理、配置管理、日志查看等',
    permissions: ['用户管理', '系统配置', '日志管理', '数据统计', '所有模块操作'],
  },
  farm_manager: {
    name: '农场经理',
    description: '负责农场整体运营管理',
    permissions: ['地块管理', '灌溉计划', '采摘计划', '数据统计查看'],
  },
  agriculture_specialist: {
    name: '农业专家',
    description: '提供农业技术支持和指导',
    permissions: ['作物管理', '生长模型', '土壤数据查看', '灌溉方案审核'],
  },
  machinery_manager: {
    name: '农机管理员',
    description: '负责农机设备管理和维护',
    permissions: ['农机管理', '维保工单', '维保班组'],
  },
  inventory_manager: {
    name: '库存管理员',
    description: '负责库存物资管理',
    permissions: ['库存管理', '出入库记录', '库存预警处理'],
  },
  production_manager: {
    name: '生产主管',
    description: '负责产品加工生产管理',
    permissions: ['产品管理', '生产排程', '设备管理'],
  },
  quality_inspector: {
    name: '质检员',
    description: '负责产品质量检验',
    permissions: ['质检记录', '不合格品处理'],
  },
  sales_manager: {
    name: '销售经理',
    description: '负责销售订单和发货管理',
    permissions: ['销售订单', '发货单', '客户管理'],
  },
}

router.get('/users', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, status, page = 1, pageSize = 20, sortBy = 'created_at', sortOrder = 'desc' } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (role) {
      whereConditions.push('role = ?')
      params.push(role)
    }
    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }

    const baseSql = `SELECT id, username, real_name, role, email, phone, avatar, permissions, status, created_at, updated_at, last_login_at FROM users${whereConditions.length > 0 ? ' WHERE ' + whereConditions.join(' AND ') : ''}`

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, { page: Number(page), pageSize: Number(pageSize), sortBy: sortBy as string, sortOrder: sortOrder as 'asc' | 'desc' }, 'created_at', 'desc')

    const users = query<User>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'query_users',
      'system',
      '分页查询用户列表',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: users,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
    } as ApiResponse<User[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询用户列表失败',
    })
  }
})

router.get('/users/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const users = query<User>(
      'SELECT id, username, real_name, role, email, phone, avatar, permissions, status, created_at, updated_at, last_login_at FROM users WHERE id = ?',
      [id]
    )

    if (users.length === 0) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      })
      return
    }

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'get_user',
      'system',
      `获取用户详情: ${users[0].username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      data: users[0],
    } as ApiResponse<User>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取用户详情失败',
    })
  }
})

router.post('/users', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const validation = userSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { username, password, real_name, role, email, phone, avatar, status } = validation.data

    const existingUsers = query<User>('SELECT id FROM users WHERE username = ?', [username])
    if (existingUsers.length > 0) {
      res.status(400).json({
        success: false,
        error: '用户名已存在',
      })
      return
    }

    const id = generateId()
    const passwordHash = hashPassword(password)

    executeAndGetId(
      `INSERT INTO users (id, username, password_hash, real_name, role, email, phone, avatar, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [id, username, passwordHash, real_name, role, email || null, phone || null, avatar || null, status]
    )

    const newUsers = query<User>(
      'SELECT id, username, real_name, role, email, phone, avatar, permissions, status, created_at, updated_at FROM users WHERE id = ?',
      [id]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'create_user',
      'system',
      `新增用户: ${username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ username, real_name, role })
    )

    res.json({
      success: true,
      data: newUsers[0],
      message: '用户创建成功',
    } as ApiResponse<User>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建用户失败',
    })
  }
})

router.put('/users/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const existingUsers = query<User>('SELECT id, username FROM users WHERE id = ?', [id])
    if (existingUsers.length === 0) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      })
      return
    }

    const validation = userUpdateSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { username, real_name, role, email, phone, avatar, status } = validation.data

    if (username && username !== existingUsers[0].username) {
      const duplicateUsers = query<User>('SELECT id FROM users WHERE username = ? AND id != ?', [username, id])
      if (duplicateUsers.length > 0) {
        res.status(400).json({
          success: false,
          error: '用户名已存在',
        })
        return
      }
    }

    const updateFields: string[] = []
    const updateParams: unknown[] = []

    if (username !== undefined) {
      updateFields.push('username = ?')
      updateParams.push(username)
    }
    if (real_name !== undefined) {
      updateFields.push('real_name = ?')
      updateParams.push(real_name)
    }
    if (role !== undefined) {
      updateFields.push('role = ?')
      updateParams.push(role)
    }
    if (email !== undefined) {
      updateFields.push('email = ?')
      updateParams.push(email || null)
    }
    if (phone !== undefined) {
      updateFields.push('phone = ?')
      updateParams.push(phone || null)
    }
    if (avatar !== undefined) {
      updateFields.push('avatar = ?')
      updateParams.push(avatar || null)
    }
    if (status !== undefined) {
      updateFields.push('status = ?')
      updateParams.push(status)
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP')
    updateParams.push(id)

    execute(
      `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    )

    const updatedUsers = query<User>(
      'SELECT id, username, real_name, role, email, phone, avatar, permissions, status, created_at, updated_at FROM users WHERE id = ?',
      [id]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'update_user',
      'system',
      `更新用户信息: ${existingUsers[0].username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    res.json({
      success: true,
      data: updatedUsers[0],
      message: '用户更新成功',
    } as ApiResponse<User>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新用户失败',
    })
  }
})

router.delete('/users/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const existingUsers = query<User>('SELECT id, username FROM users WHERE id = ?', [id])
    if (existingUsers.length === 0) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      })
      return
    }

    if (id === req.user!.id) {
      res.status(400).json({
        success: false,
        error: '不能删除当前登录用户',
      })
      return
    }

    execute(
      'UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['inactive', id]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'delete_user',
      'system',
      `删除用户: ${existingUsers[0].username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '用户删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除用户失败',
    })
  }
})

router.post('/users/:id/reset-password', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params

    const existingUsers = query<User>('SELECT id, username FROM users WHERE id = ?', [id])
    if (existingUsers.length === 0) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      })
      return
    }

    const validation = resetPasswordSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { newPassword } = validation.data
    const passwordHash = hashPassword(newPassword)

    execute(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [passwordHash, id]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'reset_password',
      'system',
      `重置用户密码: ${existingUsers[0].username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    )

    res.json({
      success: true,
      message: '密码重置成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '重置密码失败',
    })
  }
})

router.get('/configs', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const configs = query<SystemConfig>(
      'SELECT * FROM system_configs ORDER BY created_at DESC'
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'query_configs',
      'system',
      '获取系统配置列表',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: configs,
    } as ApiResponse<SystemConfig[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取系统配置列表失败',
    })
  }
})

router.post('/configs', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const validation = configSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { key, value, description } = validation.data

    const existingConfigs = query<SystemConfig>('SELECT id FROM system_configs WHERE key = ?', [key])
    if (existingConfigs.length > 0) {
      res.status(400).json({
        success: false,
        error: '配置键已存在',
      })
      return
    }

    const id = generateId()

    executeAndGetId(
      'INSERT INTO system_configs (id, key, value, description, created_at, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
      [id, key, value || null, description || null]
    )

    const newConfigs = query<SystemConfig>(
      'SELECT * FROM system_configs WHERE id = ?',
      [id]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'create_config',
      'system',
      `新增系统配置: ${key}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ key, value, description })
    )

    res.json({
      success: true,
      data: newConfigs[0],
      message: '系统配置创建成功',
    } as ApiResponse<SystemConfig>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '创建系统配置失败',
    })
  }
})

router.put('/configs/:key', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { key } = req.params

    const existingConfigs = query<SystemConfig>('SELECT id, key FROM system_configs WHERE key = ?', [key])
    if (existingConfigs.length === 0) {
      res.status(404).json({
        success: false,
        error: '系统配置不存在',
      })
      return
    }

    const { value, description } = req.body

    execute(
      'UPDATE system_configs SET value = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
      [value || null, description || null, key]
    )

    const updatedConfigs = query<SystemConfig>(
      'SELECT * FROM system_configs WHERE key = ?',
      [key]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'update_config',
      'system',
      `更新系统配置: ${key}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ key, value, description })
    )

    res.json({
      success: true,
      data: updatedConfigs[0],
      message: '系统配置更新成功',
    } as ApiResponse<SystemConfig>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '更新系统配置失败',
    })
  }
})

router.delete('/configs/:key', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { key } = req.params

    const existingConfigs = query<SystemConfig>('SELECT id, key FROM system_configs WHERE key = ?', [key])
    if (existingConfigs.length === 0) {
      res.status(404).json({
        success: false,
        error: '系统配置不存在',
      })
      return
    }

    execute(
      'DELETE FROM system_configs WHERE key = ?',
      [key]
    )

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'delete_config',
      'system',
      `删除系统配置: ${key}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ key })
    )

    res.json({
      success: true,
      message: '系统配置删除成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '删除系统配置失败',
    })
  }
})

router.get('/logs', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { user_id, module, action, status, start_date, end_date, page = 1, pageSize = 20, sortBy = 'created_at', sortOrder = 'desc' } = req.query

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (user_id) {
      whereConditions.push('user_id = ?')
      params.push(user_id)
    }
    if (module) {
      whereConditions.push('module = ?')
      params.push(module)
    }
    if (action) {
      whereConditions.push('action = ?')
      params.push(action)
    }
    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (start_date) {
      whereConditions.push('created_at >= ?')
      params.push(start_date)
    }
    if (end_date) {
      whereConditions.push('created_at <= ?')
      params.push(end_date + ' 23:59:59')
    }

    const baseSql = `SELECT * FROM system_logs${whereConditions.length > 0 ? ' WHERE ' + whereConditions.join(' AND ') : ''}`

    const { sql, countSql, limit, offset } = buildPaginationQuery(baseSql, { page: Number(page), pageSize: Number(pageSize), sortBy: sortBy as string, sortOrder: sortOrder as 'asc' | 'desc' }, 'created_at', 'desc')

    const logs = query<SystemLog>(sql, [...params, limit, offset])
    const countResult = query<{ count: number }>(countSql, params)
    const total = countResult[0]?.count || 0

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'query_logs',
      'system',
      '分页查询系统日志',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    )

    res.json({
      success: true,
      data: logs,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
    } as ApiResponse<SystemLog[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询系统日志失败',
    })
  }
})

router.post('/logs/export', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { user_id, module, action, status, start_date, end_date } = req.body

    const whereConditions: string[] = []
    const params: unknown[] = []

    if (user_id) {
      whereConditions.push('user_id = ?')
      params.push(user_id)
    }
    if (module) {
      whereConditions.push('module = ?')
      params.push(module)
    }
    if (action) {
      whereConditions.push('action = ?')
      params.push(action)
    }
    if (status) {
      whereConditions.push('status = ?')
      params.push(status)
    }
    if (start_date) {
      whereConditions.push('created_at >= ?')
      params.push(start_date)
    }
    if (end_date) {
      whereConditions.push('created_at <= ?')
      params.push(end_date + ' 23:59:59')
    }

    const sql = `SELECT * FROM system_logs${whereConditions.length > 0 ? ' WHERE ' + whereConditions.join(' AND ') : ''} ORDER BY created_at DESC`

    const logs = query<SystemLog>(sql, params)

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'export_logs',
      'system',
      '导出系统日志',
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    )

    res.json({
      success: true,
      data: logs,
      message: '系统日志导出成功',
    } as ApiResponse<SystemLog[]>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '导出系统日志失败',
    })
  }
})

router.get('/roles', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const roles = Object.entries(rolePermissions).map(([key, value]) => ({
      role: key,
      name: value.name,
      description: value.description,
      permissions: value.permissions,
    }))

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'query_roles',
      'system',
      '获取角色列表和权限说明',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: roles,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取角色列表失败',
    })
  }
})

router.get('/overview', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userCount = query<{ count: number }>('SELECT COUNT(*) as count FROM users WHERE status = ?', ['active'])[0]?.count || 0

    const today = new Date().toISOString().split('T')[0]
    const todayLoginCount = query<{ count: number }>('SELECT COUNT(DISTINCT user_id) as count FROM system_logs WHERE action = ? AND created_at >= ?', ['login', today])[0]?.count || 0

    const logCount = query<{ count: number }>('SELECT COUNT(*) as count FROM system_logs WHERE created_at >= ?', [today])[0]?.count || 0

    const errorLogCount = query<{ count: number }>('SELECT COUNT(*) as count FROM system_logs WHERE status = ? AND created_at >= ?', ['error', today])[0]?.count || 0

    const configCount = query<{ count: number }>('SELECT COUNT(*) as count FROM system_configs')[0]?.count || 0

    const fieldCount = query<{ count: number }>('SELECT COUNT(*) as count FROM fields')[0]?.count || 0

    const machineryCount = query<{ count: number }>('SELECT COUNT(*) as count FROM machinery')[0]?.count || 0

    const inventoryCount = query<{ count: number }>('SELECT COUNT(*) as count FROM inventory_items')[0]?.count || 0

    const overview = {
      userCount,
      todayLoginCount,
      todayLogCount: logCount,
      todayErrorLogCount: errorLogCount,
      configCount,
      fieldCount,
      machineryCount,
      inventoryCount,
      systemStatus: errorLogCount > 10 ? 'warning' : 'normal',
      lastUpdateTime: new Date().toISOString(),
    }

    await logSystemAction(
      req.user!.id,
      req.user!.real_name,
      'get_overview',
      'system',
      '获取系统运行概览',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      data: overview,
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取系统概览失败',
    })
  }
})

export default router
