import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, UpdateUserParams, ApiResponse, LoginResponse } from '../types'
import {
  login as apiLogin,
  logout as apiLogout,
  changePassword as apiChangePassword,
  updateCurrentUser as apiUpdateUser,
  getCurrentUser,
  setToken,
  removeToken,
  getToken,
} from '../services/api'

// 认证状态类型定义
export interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
}

// 认证方法类型定义
export interface AuthActions {
  login: (username: string, password: string) => Promise<boolean>
  logout: () => Promise<void>
  checkAuth: () => Promise<boolean>
  updateUser: (data: UpdateUserParams) => Promise<boolean>
  changePassword: (oldPassword: string, newPassword: string) => Promise<boolean>
  clearError: () => void
}

// 认证 Store 类型
export type AuthStore = AuthState & AuthActions

// 初始状态
const initialState: AuthState = {
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
}

/**
 * 认证状态管理 Store
 * 用于管理用户登录、登出、认证状态检查等功能
 * 使用 persist 中间件持久化 token 和 user 信息到 localStorage
 */
export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      ...initialState,

      /**
       * 用户登录
       * @param username 用户名
       * @param password 密码
       * @returns 登录是否成功
       */
      login: async (username: string, password: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await apiLogin(username, password)
          if (response.success && response.data) {
            const { token, user } = response.data
            set({
              token,
              user,
              isAuthenticated: true,
              isLoading: false,
              error: null,
            })
            return true
          } else {
            set({
              error: response.error || '登录失败',
              isLoading: false,
            })
            return false
          }
        } catch (err) {
          set({
            error: '登录时发生错误，请稍后重试',
            isLoading: false,
          })
          return false
        }
      },

      /**
       * 用户登出
       * 清除状态和 localStorage 中的认证信息
       */
      logout: async () => {
        set({ isLoading: true })
        try {
          await apiLogout()
        } catch (err) {
          console.error('登出API调用失败:', err)
        } finally {
          removeToken()
          set({
            ...initialState,
          })
        }
      },

      /**
       * 检查认证状态
       * 从 localStorage 恢复 token，并验证用户信息
       * @returns 认证是否有效
       */
      checkAuth: async () => {
        const token = getToken()
        if (!token) {
          set({
            ...initialState,
          })
          return false
        }

        set({ isLoading: true })
        try {
          const response = await getCurrentUser()
          if (response.success && response.data) {
            set({
              token,
              user: response.data,
              isAuthenticated: true,
              isLoading: false,
              error: null,
            })
            return true
          } else {
            removeToken()
            set({
              ...initialState,
              error: response.error || '认证已过期',
            })
            return false
          }
        } catch (err) {
          removeToken()
          set({
            ...initialState,
            error: '认证检查失败，请重新登录',
          })
          return false
        }
      },

      /**
       * 更新用户信息
       * @param data 用户信息更新数据
       * @returns 更新是否成功
       */
      updateUser: async (data: UpdateUserParams) => {
        set({ isLoading: true, error: null })
        try {
          const response = await apiUpdateUser(data)
          if (response.success && response.data) {
            set({
              user: response.data,
              isLoading: false,
              error: null,
            })
            return true
          } else {
            set({
              error: response.error || '更新用户信息失败',
              isLoading: false,
            })
            return false
          }
        } catch (err) {
          set({
            error: '更新用户信息时发生错误',
            isLoading: false,
          })
          return false
        }
      },

      /**
       * 修改密码
       * @param oldPassword 旧密码
       * @param newPassword 新密码
       * @returns 修改是否成功
       */
      changePassword: async (oldPassword: string, newPassword: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await apiChangePassword(oldPassword, newPassword)
          if (response.success) {
            set({
              isLoading: false,
              error: null,
            })
            return true
          } else {
            set({
              error: response.error || '修改密码失败',
              isLoading: false,
            })
            return false
          }
        } catch (err) {
          set({
            error: '修改密码时发生错误',
            isLoading: false,
          })
          return false
        }
      },

      /**
       * 清除错误信息
       */
      clearError: () => {
        set({ error: null })
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
      }),
    }
  )
)
