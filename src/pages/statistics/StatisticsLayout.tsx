import React, { ReactNode, useMemo } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, LayoutDashboard, MapPin, Leaf, Package, Cpu, ShieldCheck, ShoppingCart, FileText, Home, ChevronRight, Download } from 'lucide-react'
import { cn } from '../../lib/utils'

interface StatisticsLayoutProps {
  children?: ReactNode
}

interface TabItem {
  key: string
  label: string
  path: string
  icon: React.ReactNode
}

const StatisticsLayout: React.FC<StatisticsLayoutProps> = ({ children }) => {
  const location = useLocation()
  const navigate = useNavigate()

  const tabs: TabItem[] = useMemo(() => [
    {
      key: 'dashboard',
      label: '驾驶舱',
      path: '/statistics/dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />
    },
    {
      key: 'field',
      label: '地块统计',
      path: '/statistics/field',
      icon: <MapPin className="w-4 h-4" />
    },
    {
      key: 'crop',
      label: '品种统计',
      path: '/statistics/crop',
      icon: <Leaf className="w-4 h-4" />
    },
    {
      key: 'batch',
      label: '批次统计',
      path: '/statistics/batch',
      icon: <Package className="w-4 h-4" />
    },
    {
      key: 'equipment',
      label: '设备统计',
      path: '/statistics/equipment',
      icon: <Cpu className="w-4 h-4" />
    },
    {
      key: 'quality',
      label: '质量统计',
      path: '/statistics/quality',
      icon: <ShieldCheck className="w-4 h-4" />
    },
    {
      key: 'sales',
      label: '销售统计',
      path: '/statistics/sales',
      icon: <ShoppingCart className="w-4 h-4" />
    },
    {
      key: 'monthly',
      label: '月度报告',
      path: '/statistics/monthly',
      icon: <FileText className="w-4 h-4" />
    }
  ], [])

  const activeTab = useMemo(() => {
    const path = location.pathname
    if (path === '/statistics/dashboard' || path === '/statistics') return 'dashboard'
    if (path === '/statistics/field') return 'field'
    if (path === '/statistics/crop') return 'crop'
    if (path === '/statistics/batch') return 'batch'
    if (path === '/statistics/equipment') return 'equipment'
    if (path === '/statistics/quality') return 'quality'
    if (path === '/statistics/sales') return 'sales'
    if (path === '/statistics/monthly') return 'monthly'
    return 'dashboard'
  }, [location.pathname])

  const breadcrumbItems = useMemo(() => {
    const path = location.pathname
    const items = [
      { title: '首页', path: '/' },
      { title: '统计报表', path: '/statistics/dashboard' }
    ]

    if (path === '/statistics/dashboard' || path === '/statistics') {
      items.push({ title: '驾驶舱', path: undefined })
    } else if (path === '/statistics/field') {
      items.push({ title: '地块统计', path: undefined })
    } else if (path === '/statistics/crop') {
      items.push({ title: '品种统计', path: undefined })
    } else if (path === '/statistics/batch') {
      items.push({ title: '批次统计', path: undefined })
    } else if (path === '/statistics/equipment') {
      items.push({ title: '设备统计', path: undefined })
    } else if (path === '/statistics/quality') {
      items.push({ title: '质量统计', path: undefined })
    } else if (path === '/statistics/sales') {
      items.push({ title: '销售统计', path: undefined })
    } else if (path === '/statistics/monthly') {
      items.push({ title: '月度报告', path: undefined })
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

  const handleExportPDF = () => {
    // TODO: 实现导出PDF功能
    console.log('Export PDF')
  }

  return (
    <div className="flex flex-col h-full bg-dark-900">
      <div className="glass-card mb-4 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary-500/20 text-primary-400">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-dark-100">统计报表</h1>
              <p className="text-sm text-dark-400">查看和分析农业生产全流程数据统计与可视化报告</p>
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
              onClick={handleExportPDF}
              className="btn-primary flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>导出PDF</span>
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

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => handleTabClick(tab)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 whitespace-nowrap',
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

export default StatisticsLayout
