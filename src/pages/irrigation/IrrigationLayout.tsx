import React, { ReactNode, useMemo } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Droplets, List, Plus, Eye, Home, ChevronRight, Sparkles } from 'lucide-react'
import { cn } from '../../lib/utils'

interface IrrigationLayoutProps {
  children?: ReactNode
}

interface TabItem {
  key: string
  label: string
  path: string
  icon: React.ReactNode
}

const IrrigationLayout: React.FC<IrrigationLayoutProps> = ({ children }) => {
  const location = useLocation()
  const navigate = useNavigate()

  const tabs: TabItem[] = useMemo(() => [
    {
      key: 'list',
      label: '方案列表',
      path: '/irrigation/list',
      icon: <List className="w-4 h-4" />
    },
    {
      key: 'detail',
      label: '方案详情',
      path: '/irrigation/:id',
      icon: <Eye className="w-4 h-4" />
    },
    {
      key: 'new',
      label: '新建方案',
      path: '/irrigation/new',
      icon: <Plus className="w-4 h-4" />
    }
  ], [])

  const activeTab = useMemo(() => {
    const path = location.pathname
    if (path === '/irrigation/list' || path === '/irrigation') return 'list'
    if (path === '/irrigation/new') return 'new'
    if (/^\/irrigation\/[^/]+$/.test(path)) return 'detail'
    return 'list'
  }, [location.pathname])

  const breadcrumbItems = useMemo(() => {
    const path = location.pathname
    const items = [
      { title: '首页', path: '/' },
      { title: '灌溉施肥管理', path: '/irrigation/list' }
    ]

    if (path === '/irrigation/new') {
      items.push({ title: '新建方案', path: undefined })
    } else if (/^\/irrigation\/[^/]+$/.test(path) && path !== '/irrigation/list') {
      items.push({ title: '方案详情', path: undefined })
    } else if (path === '/irrigation/list' || path === '/irrigation') {
      items.push({ title: '方案列表', path: undefined })
    }

    return items
  }, [location.pathname])

  const handleTabClick = (tab: TabItem) => {
    if (tab.key === 'detail') {
      return
    }
    if (activeTab !== tab.key) {
      navigate(tab.path)
    }
  }

  const handleBreadcrumbClick = (path: string | undefined) => {
    if (path) {
      navigate(path)
    }
  }

  const handleGenerateTodayPlan = () => {
    console.log('生成今日方案')
  }

  return (
    <div className="flex flex-col h-full bg-dark-900">
      <div className="glass-card mb-4 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary-500/20 text-primary-400">
              <Droplets className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-dark-100">灌溉施肥管理</h1>
              <p className="text-sm text-dark-400">管理灌溉施肥方案，实现精准水肥一体化</p>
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
              onClick={handleGenerateTodayPlan}
              className="btn-secondary flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>生成今日方案</span>
            </button>
            <button
              onClick={() => navigate('/irrigation/new')}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>新建方案</span>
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

export default IrrigationLayout
