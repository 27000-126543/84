import { Router, type Response } from 'express'
import { z } from 'zod'
import { query, execute } from '../lib/database.js'
import { generateToken, verifyPassword, authenticateToken, type AuthRequest } from '../middleware/auth.js'
import { logSystemAction } from '../middleware/logger.js'
import { User, ApiResponse } from '../lib/types.js'

const router = Router()

const loginSchema = z.object({
  username: z.string().min(1, '用户名不能为空'),
  password: z.string().min(1, '密码不能为空'),
})

router.post('/login', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const validation = loginSchema.safeParse(req.body)
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      })
      return
    }

    const { username, password } = validation.data

    const users = query<User & { password_hash: string }>(
      'SELECT * FROM users WHERE username = ?',
      [username]
    )

    if (users.length === 0) {
      await logSystemAction(
        undefined,
        undefined,
        'login_failed',
        'auth',
        `登录失败: 用户不存在 - ${username}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify({ username }),
        undefined,
        'error',
        '用户不存在'
      )

      res.status(401).json({
        success: false,
        error: '用户名或密码错误',
      })
      return
    }

    const user = users[0]

    if (user.status !== 'active') {
      await logSystemAction(
        user.id,
        user.real_name,
        'login_failed',
        'auth',
        `登录失败: 账号已禁用 - ${username}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify({ username }),
        undefined,
        'error',
        '账号已禁用'
      )

      res.status(403).json({
        success: false,
        error: '账号已被禁用，请联系管理员',
      })
      return
    }

    if (!verifyPassword(password, user.password_hash)) {
      await logSystemAction(
        user.id,
        user.real_name,
        'login_failed',
        'auth',
        `登录失败: 密码错误 - ${username}`,
        req.ip || '',
        req.headers['user-agent'] || '',
        JSON.stringify({ username }),
        undefined,
        'error',
        '密码错误'
      )

      res.status(401).json({
        success: false,
        error: '用户名或密码错误',
      })
      return
    }

    const token = generateToken(user.id)

    execute(
      'UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?',
      [user.id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'login',
      'auth',
      `用户登录成功 - ${username}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ username })
    )

    const userWithPassword = user as User & { password_hash: string }
    const { password_hash, ...userWithoutPassword } = userWithPassword

    res.json({
      success: true,
      data: {
        token,
        user: userWithoutPassword as User,
      },
      message: '登录成功',
    } as ApiResponse<{ token: string; user: User }>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '登录失败，请稍后重试',
    })
  }
})

router.post('/logout', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!

    await logSystemAction(
      user.id,
      user.real_name,
      'logout',
      'auth',
      `用户登出 - ${user.username}`,
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      message: '登出成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '登出失败',
    })
  }
})

router.get('/me', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!

    res.json({
      success: true,
      data: user,
    } as ApiResponse<User>)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取用户信息失败',
    })
  }
})

router.post('/change-password', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!
    const { oldPassword, newPassword } = req.body

    if (!oldPassword || !newPassword) {
      res.status(400).json({
        success: false,
        error: '旧密码和新密码不能为空',
      })
      return
    }

    if (newPassword.length < 6) {
      res.status(400).json({
        success: false,
        error: '新密码长度不能少于6位',
      })
      return
    }

    const users = query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      [user.id]
    )

    if (users.length === 0) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      })
      return
    }

    if (!verifyPassword(oldPassword, users[0].password_hash)) {
      res.status(401).json({
        success: false,
        error: '旧密码错误',
      })
      return
    }

    const bcrypt = require('bcryptjs')
    const newHash = bcrypt.hashSync(newPassword, 10)

    execute(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newHash, user.id]
    )

    await logSystemAction(
      user.id,
      user.real_name,
      'change_password',
      'auth',
      '用户修改密码',
      req.ip || '',
      req.headers['user-agent'] || ''
    )

    res.json({
      success: true,
      message: '密码修改成功',
    } as ApiResponse)
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '密码修改失败',
    })
  }
})

export default router
