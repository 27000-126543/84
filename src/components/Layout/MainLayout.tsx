import React, { useEffect, ReactNode } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../store'
import Sidebar from './Sidebar'
import Header from './Header'
import TabsBar from './TabsBar'

interface MainLayoutProps {
  children?: ReactNode
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { sidebarCollapsed, addTab, setActiveTab, openTabs } = useAppStore()

  useEffect(() => {
    const path = location.pathname
    const title = getPageTitle(path)

    const existingTab = openTabs.find(t => t.path === path || t.id === path)
    if (!existingTab) {
      addTab({
        id: path,
        title: title,
        path: path,
        closable: path !== '/'
      })
    } else {
      setActiveTab(existingTab.id)
    }
  }, [location.pathname])

  const getPageTitle = (path: string): string => {
    const titleMap: Record<string, string> = {
      '/': '驾驶舱',
      '/fields/list': '地块列表',
      '/fields/new': '新增地块',
      '/irrigation/plans': '方案列表',
      '/irrigation/plans/new': '新建方案',
      '/machinery/list': '农机列表',
      '/machinery/monitor': '实时监控',
      '/machinery/maintenance': '维保工单',
      '/inventory/items': '物料列表',
      '/inventory/alerts': '预警列表',
      '/inventory/transactions': '出入库记录',
      '/picking/plans': '采摘计划',
      '/picking/pickers': '采摘员管理',
      '/picking/shift-swaps': '调班申请',
      '/production/schedules': '排产计划',
      '/production/equipment': '设备管理',
      '/production/products': '产品管理',
      '/quality/inspections': '质检记录',
      '/quality/defects': '不合格品处理',
      '/sales/orders': '销售订单',
      '/sales/shipments': '发货管理',
      '/statistics/dashboard': '统计驾驶舱',
      '/statistics/fields': '地块统计',
      '/statistics/crops': '作物统计',
      '/statistics/batches': '批次统计',
      '/statistics/equipment': '设备统计',
      '/statistics/quality': '质量统计',
      '/statistics/sales': '销售统计',
      '/statistics/reports': '月度报告',
      '/system/users': '用户管理',
      '/system/configs': '系统配置',
      '/system/logs': '系统日志'
    }

    for (const [pattern, title] of Object.entries(titleMap)) {
      if (path === pattern || path.startsWith(pattern.replace(/\/:[^/]+/g, ''))) {
        return title
      }
    }

    const segments = path.split('/').filter(Boolean)
    if (segments.length > 0) {
      const lastSegment = segments[segments.length - 1]
      if (/^\d+$/.test(lastSegment) || /^[0-9a-f-]{36}$/.test(lastSegment)) {
        return '详情'
      }
      return lastSegment.charAt(0).toUpperCase() + lastSegment.slice(1).replace(/-/g, ' ')
    }

    return '首页'
  }

  return (
    <div className="flex h-screen bg-dark-900 overflow-hidden">
      <Sidebar />

      <div
        className={cn(
          'flex flex-col flex-1 overflow-hidden transition-all duration-300',
          sidebarCollapsed ? 'ml-0' : 'ml-0'
        )}
      >
        <Header />
        <TabsBar />

        <main className="flex-1 overflow-y-auto scrollbar-thin p-4">
          <div className="min-h-full">
            {children || <Outlet />}
          </div>
        </main>

        <footer className="glass-card border-t border-dark-700 px-4 py-2">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-dark-400">
            <div className="flex items-center gap-4">
              <span>© 2024 智慧农业全产业链管理系统</span>
              <span className="hidden sm:inline">|</span>
              <span className="hidden sm:inline">版本 v1.0.0</span>
            </div>
            <div className="flex items-center gap-4">
              <span>技术支持：智农科技团队</span>
              <span className="hidden sm:inline">|</span>
              <a
                href="mailto:support@smartagri.com"
                className="text-primary-400 hover:text-primary-300 transition-colors hidden sm:inline"
              >
                contact@smartagri.com
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default MainLayout
