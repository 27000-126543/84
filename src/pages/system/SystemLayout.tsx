import React, { ReactNode, useMemo } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Settings, Users, Sliders, FileText, Plus, Home, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SystemLayoutProps {
  children?: ReactNode
}

interface TabItem {
  key: string
  label: string
  path: string
  icon: React.ReactNode
}

const SystemLayout: React.FC<SystemLayoutProps> = ({ children }) => {
  const location = useLocation()
  const navigate = useNavigate()

  const tabs: TabItem[] = useMemo(() => [
    {
      key: 'users',
      label: '用户管理',
      path: '/system/users',
      icon: <Users className="w-4 h-4" />
    },
    {
      key: 'config',
      label: '系统配置',
      path: '/system/config',
      icon: <Sliders className="w-4 h-4" />
    },
    {
      key: 'logs',
      label: '系统日志',
      path: '/system/logs',
      icon: <FileText className="w-4 h-4" />
    }
  ], [])

  const activeTab = useMemo(() => {
    const path = location.pathname
    if (path === '/system/users' || path === '/system') return 'users'
    if (path === '/system/config') return 'config'
    if (path === '/system/logs') return 'logs'
    if (/^\/system\/[^/]+$/.test(path)) return 'detail'
    return 'users'
  }, [location.pathname])

  const breadcrumbItems = useMemo(() => {
    const path = location.pathname
    const items = [
      { title: '首页', path: '/' },
      { title: '系统管理', path: '/system/users' }
    ]

    if (path === '/system/users' || path === '/system') {
      items.push({ title: '用户管理', path: undefined })
    } else if (path === '/system/config') {
      items.push({ title: '系统配置', path: undefined })
    } else if (path === '/system/logs') {
      items.push({ title: '系统日志', path: undefined })
    } else if (/^\/system\/[^/]+$/.test(path) && path !== '/system/users' && path !== '/system/config' && path !== '/system/logs') {
      items.push({ title: '详情', path: undefined })
    }

    return items
  }, [location.pathname])

  const handleTabClick = (tab: TabItem) => {
    if (activeTab !== tab.key) {
      navigate(tab.path)
    }
  }

  const handleBreadcrumbClick = (path: string | undefined) => {
    if (path) {
      navigate(path)
    }
  }

  return (
    <div className="flex flex-col h-full bg-dark-900">
      <div className="glass-card mb-4 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary-500/20 text-primary-400">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-dark-100">系统管理</h1>
              <p className="text-sm text-dark-400">管理系统用户、系统配置和操作日志</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-lg text-dark-400 hover:text-primary-400 hover:bg-dark-700 transition-colors"
              title="返回首页"
            >
              <Home className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigate('/system/users/new')}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>新增用户</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-dark-700">
          <nav className="flex items-center text-sm mb-4">
            <ol className="flex items-center flex-wrap gap-1">
              {breadcrumbItems.map((item, index) => {
                const isLast = index === breadcrumbItems.length - 1
                const hasLink = item.path && !isLast

                return (
                  <li key={index} className="flex items-center">
                    {hasLink ? (
                      <button
                        onClick={() => handleBreadcrumbClick(item.path)}
                        className="flex items-center gap-1.5 text-dark-400 hover:text-primary-400 transition-colors"
                      >
                        {index === 0 && <Home className="w-3.5 h-3.5" />}
                        <span>{item.title}</span>
                      </button>
                    ) : (
                      <span
                        className={cn(
                          'flex items-center gap-1.5',
                          isLast ? 'text-dark-200 font-medium' : 'text-dark-400'
                        )}
                        aria-current={isLast ? 'page' : undefined}
                      >
                        {index === 0 && <Home className="w-3.5 h-3.5" />}
                        <span>{item.title}</span>
                      </span>
                    )}
                    {!isLast && (
                      <span className="mx-2" aria-hidden="true">
                        <ChevronRight className="w-4 h-4 text-dark-500" />
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          </nav>

          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => handleTabClick(tab)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                  activeTab === tab.key
                    ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30'
                    : 'text-dark-400 hover:text-dark-200 hover:bg-dark-700 border border-transparent'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {children || <Outlet />}
      </div>
    </div>
  )
}

export default SystemLayout
