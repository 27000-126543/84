import React, { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Menu,
  X,
  Bell,
  Sun,
  Moon,
  Maximize,
  Minimize,
  ChevronDown,
  User,
  Settings,
  LogOut,
  Lock,
  Home,
  Search
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore, useAuthStore } from '../../store'
import { generateBreadcrumbs, routes, ROUTES } from '../../routes'
import StatusBadge from '../StatusBadge'
import Breadcrumb from '../Breadcrumb'
import type { Notification } from '../../types'

const Header: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    sidebarCollapsed,
    toggleSidebar,
    theme,
    setTheme,
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    removeNotification,
    clearNotifications,
    websocketConnected
  } = useAppStore()
  const { user, logout } = useAuthStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)

  const notificationRef = useRef<HTMLDivElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)

  const breadcrumbItems = generateBreadcrumbs(routes, location.pathname)

  const unreadCount = notifications.filter(n => !n.read).length

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setShowNotifications(false)
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false)
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearch(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
    } else {
      document.exitFullscreen()
    }
  }

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      markNotificationAsRead(notification.id)
    }
  }

  const handleLogout = async () => {
    setShowUserMenu(false)
    await logout()
    navigate(ROUTES.LOGIN)
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      console.log('搜索:', searchQuery)
    }
  }

  const formatTime = (timestamp: number): string => {
    const now = Date.now()
    const diff = now - timestamp
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)

    if (minutes < 1) return '刚刚'
    if (minutes < 60) return `${minutes}分钟前`
    if (hours < 24) return `${hours}小时前`
    return `${days}天前`
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError('')

    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('请填写所有字段')
      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致')
      return
    }

    if (newPassword.length < 6) {
      setPasswordError('新密码长度至少为6位')
      return
    }

    setPasswordLoading(true)
    try {
      const success = await useAuthStore.getState().changePassword(oldPassword, newPassword)
      if (success) {
        setShowPasswordModal(false)
        setOldPassword('')
        setNewPassword('')
        setConfirmPassword('')
      } else {
        setPasswordError(useAuthStore.getState().error || '修改密码失败')
      }
    } catch (err) {
      setPasswordError('修改密码时发生错误')
    } finally {
      setPasswordLoading(false)
    }
  }

  const getRoleName = (role: string): string => {
    const roleMap: Record<string, string> = {
      admin: '系统管理员',
      farm_manager: '农场经理',
      agriculture_specialist: '农业专家',
      machinery_manager: '农机管理员',
      inventory_manager: '库存管理员',
      production_manager: '生产经理',
      quality_inspector: '质检员',
      sales_manager: '销售经理'
    }
    return roleMap[role] || role
  }

  const getNotificationTypeStyle = (type: string) => {
    switch (type) {
      case 'success': return 'border-l-primary-500 bg-primary-500/5'
      case 'warning': return 'border-l-warning-500 bg-warning-500/5'
      case 'error': return 'border-l-danger-500 bg-danger-500/5'
      default: return 'border-l-secondary-500 bg-secondary-500/5'
    }
  }

  return (
    <header className="glass-card h-16 border-b border-dark-700 flex items-center justify-between px-4">
      <div className="flex items-center gap-4">
        <button
          onClick={toggleSidebar}
          className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
          title={sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'}
        >
          <Menu className="w-5 h-5" />
        </button>

        <StatusBadge
          type={websocketConnected ? 'active' : 'inactive'}
          text={websocketConnected ? '已连接' : '断开连接'}
          dot
          size="sm"
        />

        <div className="hidden md:block">
          <Breadcrumb
            items={breadcrumbItems.map(item => ({
              title: item.title,
              path: item.path
            }))}
            showHome
            homeTitle="首页"
            autoGenerate={false}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div ref={searchRef} className="relative">
          <form onSubmit={handleSearch} className={cn(
            'flex items-center gap-2 transition-all duration-300',
            showSearch ? 'w-64' : 'w-auto'
          )}>
            {showSearch ? (
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="搜索..."
                  className="input-field pl-9 pr-9"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowSearch(false)
                    setSearchQuery('')
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-dark-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
                title="搜索"
              >
                <Search className="w-5 h-5" />
              </button>
            )}
          </form>
        </div>

        <div ref={notificationRef} className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors relative"
            title="通知"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-danger-500 text-white text-xs rounded-full flex items-center justify-center font-medium">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-full mt-2 w-80 glass-card border border-dark-700 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700">
                <h3 className="font-semibold text-white">通知中心</h3>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllNotificationsAsRead}
                    className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
                  >
                    全部已读
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto scrollbar-thin">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-dark-400">
                    <Bell className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>暂无通知</p>
                  </div>
                ) : (
                  notifications.map(notification => (
                    <div
                      key={notification.id}
                      onClick={() => handleNotificationClick(notification)}
                      className={cn(
                        'px-4 py-3 border-l-4 cursor-pointer hover:bg-dark-700/50 transition-colors',
                        getNotificationTypeStyle(notification.type),
                        !notification.read && 'bg-dark-700/30'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className={cn(
                            'text-sm font-medium mb-1',
                            !notification.read ? 'text-white' : 'text-dark-200'
                          )}>
                            {notification.title}
                          </p>
                          <p className="text-xs text-dark-400 line-clamp-2">{notification.message}</p>
                        </div>
                        <button
                          onClick={e => {
                            e.stopPropagation()
                            removeNotification(notification.id)
                          }}
                          className="p-1 rounded text-dark-500 hover:text-danger-400 transition-colors flex-shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-dark-500 mt-2">{formatTime(notification.timestamp)}</p>
                    </div>
                  ))
                )}
              </div>
              {notifications.length > 0 && (
                <div className="px-4 py-2 border-t border-dark-700">
                  <button
                    onClick={clearNotifications}
                    className="w-full text-xs text-dark-400 hover:text-danger-400 text-center py-1 transition-colors"
                  >
                    清空所有通知
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
          title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        <button
          onClick={toggleFullscreen}
          className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
          title={isFullscreen ? '退出全屏' : '全屏'}
        >
          {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
        </button>

        <div className="w-px h-6 bg-dark-700 mx-1" />

        <div ref={userMenuRef} className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-dark-700 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4 text-white" />
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-sm font-medium text-white">{user?.real_name}</p>
              <p className="text-xs text-dark-400">{getRoleName(user?.role || '')}</p>
            </div>
            <ChevronDown className={cn(
              'w-4 h-4 text-dark-400 transition-transform hidden sm:block',
              showUserMenu && 'rotate-180'
            )} />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-2 w-48 glass-card border border-dark-700 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-dark-700">
                <p className="text-sm font-medium text-white">{user?.real_name}</p>
                <p className="text-xs text-dark-400">{user?.email}</p>
              </div>
              <div className="py-1">
                <button
                  onClick={() => {
                    setShowUserMenu(false)
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-dark-200 hover:bg-dark-700 transition-colors"
                >
                  <User className="w-4 h-4" />
                  <span>个人信息</span>
                </button>
                <button
                  onClick={() => {
                    setShowUserMenu(false)
                    setShowPasswordModal(true)
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-dark-200 hover:bg-dark-700 transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>修改密码</span>
                </button>
                <button
                  onClick={() => {
                    setShowUserMenu(false)
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-dark-200 hover:bg-dark-700 transition-colors"
                >
                  <Settings className="w-4 h-4" />
                  <span>系统设置</span>
                </button>
              </div>
              <div className="border-t border-dark-700 py-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-danger-400 hover:bg-danger-500/20 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="glass-card w-full max-w-md mx-4 border border-dark-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dark-700">
              <h2 className="text-lg font-semibold text-white">修改密码</h2>
              <button
                onClick={() => {
                  setShowPasswordModal(false)
                  setOldPassword('')
                  setNewPassword('')
                  setConfirmPassword('')
                  setPasswordError('')
                }}
                className="p-1 rounded text-dark-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              {passwordError && (
                <div className="p-3 bg-danger-500/20 border border-danger-500/30 rounded-lg text-sm text-danger-400">
                  {passwordError}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-dark-200 mb-1.5">
                  旧密码
                </label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={e => setOldPassword(e.target.value)}
                  className="input-field"
                  placeholder="请输入旧密码"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-200 mb-1.5">
                  新密码
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="input-field"
                  placeholder="请输入新密码（至少6位）"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-200 mb-1.5">
                  确认新密码
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="input-field"
                  placeholder="请再次输入新密码"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false)
                    setOldPassword('')
                    setNewPassword('')
                    setConfirmPassword('')
                    setPasswordError('')
                  }}
                  className="flex-1 btn-secondary"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex-1 btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {passwordLoading ? '修改中...' : '确认修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  )
}

export default Header
