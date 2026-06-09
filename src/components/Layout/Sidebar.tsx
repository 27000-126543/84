import React, { useState, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, LogOut, User } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore, useAuthStore } from '../../store'
import { generateMenuItems, protectedRoutes, type MenuItem } from '../../routes'

const Sidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { sidebarCollapsed, addTab } = useAppStore()
  const { user, logout } = useAuthStore()
  const [expandedKeys, setExpandedKeys] = useState<string[]>([])

  const menuItems = useMemo(() => {
    return generateMenuItems(protectedRoutes, user?.role as any)
  }, [user?.role])

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev =>
      prev.includes(key)
        ? prev.filter(k => k !== key)
        : [...prev, key]
    )
  }

  const handleMenuClick = (item: MenuItem) => {
    if (item.children && item.children.length > 0) {
      if (!sidebarCollapsed) {
        toggleExpand(item.key)
      }
    } else {
      addTab({
        id: item.path,
        title: item.label,
        path: item.path,
        closable: item.path !== '/'
      })
      navigate(item.path)
    }
  }

  const isActive = (path: string): boolean => {
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  const isParentActive = (item: MenuItem): boolean => {
    if (item.children) {
      return item.children.some(child => isActive(child.path) || isParentActive(child))
    }
    return isActive(item.path)
  }

  const renderMenuItem = (item: MenuItem, level = 0) => {
    const hasChildren = item.children && item.children.length > 0
    const isExpanded = expandedKeys.includes(item.key)
    const active = isActive(item.path)
    const parentActive = isParentActive(item)
    const IconComponent = item.icon

    return (
      <div key={item.key}>
        <div
          className={cn(
            'sidebar-item',
            active && 'active',
            parentActive && !active && !hasChildren && 'bg-dark-700/50 text-dark-100',
            level > 0 && !sidebarCollapsed && 'ml-3'
          )}
          style={{ paddingLeft: sidebarCollapsed ? '12px' : `${12 + level * 12}px` }}
          onClick={() => handleMenuClick(item)}
        >
          {IconComponent && (
            <IconComponent className={cn(
              'w-5 h-5 flex-shrink-0',
              active && 'text-primary-400'
            )} />
          )}
          {!sidebarCollapsed && (
            <>
              <span className="flex-1 truncate">{item.label}</span>
              {hasChildren && (
                <span className="transition-transform duration-200" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                  <ChevronDown className="w-4 h-4 text-dark-400" />
                </span>
              )}
            </>
          )}
        </div>
        {hasChildren && !sidebarCollapsed && (
          <div
            className={cn(
              'overflow-hidden transition-all duration-300',
              isExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
            )}
          >
            <div className="py-1">
              {item.children!.map(child => renderMenuItem(child, level + 1))}
            </div>
          </div>
        )}
      </div>
    )
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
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

  return (
    <aside
      className={cn(
        'glass-card flex flex-col h-full border-r border-dark-700 transition-all duration-300',
        sidebarCollapsed ? 'w-16' : 'w-64'
      )}
    >
      <div className={cn(
        'flex items-center gap-3 px-4 py-4 border-b border-dark-700',
        sidebarCollapsed && 'justify-center px-2'
      )}>
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-glow-green flex-shrink-0">
          <span className="text-white font-bold text-lg">智</span>
        </div>
        {!sidebarCollapsed && (
          <div>
            <h1 className="text-lg font-bold text-white">智慧农业</h1>
            <p className="text-xs text-dark-400">全产业链管理系统</p>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto scrollbar-thin py-3 px-2">
        {menuItems.map(item => renderMenuItem(item))}
      </nav>

      <div className="border-t border-dark-700 p-3">
        {user && (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center flex-shrink-0">
              <User className="w-5 h-5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-dark-100 truncate">{user.real_name}</p>
                <p className="text-xs text-dark-400 truncate">{getRoleName(user.role)}</p>
              </div>
            )}
            {!sidebarCollapsed && (
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-dark-400 hover:text-danger-400 hover:bg-danger-500/20 transition-colors"
                title="退出登录"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

export default Sidebar
