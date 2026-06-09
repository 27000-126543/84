import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import {
  Navigate,
  useLocation,
  type RouteObject,
} from 'react-router-dom'
import {
  LayoutDashboard,
  MapPin,
  Droplets,
  Tractor,
  Warehouse,
  Hand,
  Factory,
  ShieldCheck,
  ShoppingCart,
  BarChart3,
  Settings,
  LogIn,
  KeyRound,
  List,
  Plus,
  Eye,
  Monitor,
  Wrench,
  Package,
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Users,
  RefreshCw,
  FileText,
  ClipboardList,
  XCircle,
  Truck,
  PieChart,
  Sprout,
  Leaf,
  Layers,
  Cpu,
  BadgeDollarSign,
  BookOpen,
  UserCog,
  Sliders,
  ScrollText,
  type LucideIcon,
} from 'lucide-react'
import { useAuthStore } from '../store'
import type { RoleType } from '../types'

export interface RouteConfig {
  path: string
  element: ReactNode
  title: string
  icon?: LucideIcon
  roles?: RoleType[]
  children?: RouteConfig[]
  hideInMenu?: boolean
}

export interface MenuItem {
  key: string
  label: string
  icon?: LucideIcon
  path: string
  children?: MenuItem[]
}

export interface BreadcrumbItem {
  title: string
  path: string
}

export const ROUTES = {
  LOGIN: '/login',
  FORGOT_PASSWORD: '/forgot-password',
  DASHBOARD: '/',
  FIELDS: '/fields',
  FIELDS_LIST: '/fields/list',
  FIELDS_DETAIL: '/fields/:id',
  FIELDS_NEW: '/fields/new',
  FIELDS_EDIT: '/fields/:id/edit',
  IRRIGATION: '/irrigation',
  IRRIGATION_PLANS: '/irrigation/plans',
  IRRIGATION_PLANS_DETAIL: '/irrigation/plans/:id',
  IRRIGATION_PLANS_NEW: '/irrigation/plans/new',
  IRRIGATION_PLANS_EDIT: '/irrigation/plans/:id/edit',
  MACHINERY: '/machinery',
  MACHINERY_LIST: '/machinery/list',
  MACHINERY_DETAIL: '/machinery/:id',
  MACHINERY_NEW: '/machinery/new',
  MACHINERY_EDIT: '/machinery/:id/edit',
  MACHINERY_MONITOR: '/machinery/monitor',
  MACHINERY_MAINTENANCE: '/machinery/maintenance',
  INVENTORY: '/inventory',
  INVENTORY_ITEMS: '/inventory/items',
  INVENTORY_ITEMS_NEW: '/inventory/items/new',
  INVENTORY_ITEMS_EDIT: '/inventory/items/:id/edit',
  INVENTORY_ALERTS: '/inventory/alerts',
  INVENTORY_TRANSACTIONS: '/inventory/transactions',
  PICKING: '/picking',
  PICKING_PLANS: '/picking/plans',
  PICKING_PICKERS: '/picking/pickers',
  PICKING_SHIFT_SWAPS: '/picking/shift-swaps',
  PRODUCTION: '/production',
  PRODUCTION_SCHEDULES: '/production/schedules',
  PRODUCTION_SCHEDULES_DETAIL: '/production/schedules/:id',
  PRODUCTION_EQUIPMENT: '/production/equipment',
  PRODUCTION_PRODUCTS: '/production/products',
  QUALITY: '/quality',
  QUALITY_INSPECTIONS: '/quality/inspections',
  QUALITY_DEFECTS: '/quality/defects',
  SALES: '/sales',
  SALES_ORDERS: '/sales/orders',
  SALES_ORDERS_DETAIL: '/sales/orders/:id',
  SALES_SHIPMENTS: '/sales/shipments',
  STATISTICS: '/statistics',
  STATISTICS_DASHBOARD: '/statistics/dashboard',
  STATISTICS_FIELDS: '/statistics/fields',
  STATISTICS_CROPS: '/statistics/crops',
  STATISTICS_BATCHES: '/statistics/batches',
  STATISTICS_EQUIPMENT: '/statistics/equipment',
  STATISTICS_QUALITY: '/statistics/quality',
  STATISTICS_SALES: '/statistics/sales',
  STATISTICS_REPORTS: '/statistics/reports',
  SYSTEM: '/system',
  SYSTEM_USERS: '/system/users',
  SYSTEM_CONFIGS: '/system/configs',
  SYSTEM_LOGS: '/system/logs',
} as const

const ALL_ROLES: RoleType[] = [
  'admin',
  'farm_manager',
  'agriculture_specialist',
  'machinery_manager',
  'inventory_manager',
  'production_manager',
  'quality_inspector',
  'sales_manager',
]

function Loading(): ReactNode {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
    </div>
  )
}

function lazyLoad(
  factory: () => Promise<{ default: ComponentType<unknown> }>
): ReactNode {
  const LazyComponent = lazy(factory)
  return (
    <Suspense fallback={<Loading />}>
      <LazyComponent />
    </Suspense>
  )
}

function ProtectedRoute({ children }: { children: ReactNode }): ReactNode {
  const { isAuthenticated, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return <Loading />
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />
  }

  return <>{children}</>
}

function PublicRoute({ children }: { children: ReactNode }): ReactNode {
  const { isAuthenticated, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return <Loading />
  }

  if (isAuthenticated) {
    const from = (location.state as { from?: Location })?.from?.pathname || ROUTES.DASHBOARD
    return <Navigate to={from} replace />
  }

  return <>{children}</>
}

export function checkRoutePermission(
  route: RouteConfig,
  userRole?: RoleType
): boolean {
  if (!route.roles || route.roles.length === 0) {
    return true
  }
  if (!userRole) {
    return false
  }
  return route.roles.includes(userRole)
}

export function generateMenuItems(
  routes: RouteConfig[],
  userRole?: RoleType,
  parentPath = ''
): MenuItem[] {
  const menuItems: MenuItem[] = []

  for (const route of routes) {
    if (route.hideInMenu) {
      continue
    }

    if (!checkRoutePermission(route, userRole)) {
      continue
    }

    const fullPath = parentPath + route.path
    const menuItem: MenuItem = {
      key: fullPath,
      label: route.title,
      icon: route.icon,
      path: fullPath,
    }

    if (route.children && route.children.length > 0) {
      const childMenuItems = generateMenuItems(route.children, userRole, fullPath + '/')
      if (childMenuItems.length > 0) {
        menuItem.children = childMenuItems
      }
    }

    menuItems.push(menuItem)
  }

  return menuItems
}

export function generateBreadcrumbs(
  routes: RouteConfig[],
  currentPath: string,
  parentPath = '',
  parentBreadcrumbs: BreadcrumbItem[] = []
): BreadcrumbItem[] {
  for (const route of routes) {
    const fullPath = parentPath + route.path
    const breadcrumbs = [...parentBreadcrumbs]

    if (!route.hideInMenu) {
      breadcrumbs.push({
        title: route.title,
        path: fullPath,
      })
    }

    if (fullPath === currentPath) {
      return breadcrumbs
    }

    if (route.children && route.children.length > 0) {
      const childBreadcrumbs = generateBreadcrumbs(
        route.children,
        currentPath,
        fullPath + '/',
        breadcrumbs
      )
      if (childBreadcrumbs.length > 0) {
        return childBreadcrumbs
      }
    }

    const routePattern = fullPath.replace(/\/:[^/]+/g, '/[^/]+')
    const regex = new RegExp(`^${routePattern}$`)
    if (regex.test(currentPath)) {
      return breadcrumbs
    }
  }

  return []
}

const publicRoutes: RouteConfig[] = [
  {
    path: ROUTES.LOGIN,
    element: <PublicRoute>{lazyLoad(() => import('../pages/auth/Login'))}</PublicRoute>,
    title: '登录',
    icon: LogIn,
    hideInMenu: true,
  },
  {
    path: ROUTES.FORGOT_PASSWORD,
    element: <PublicRoute>{lazyLoad(() => import('../pages/auth/ForgotPassword'))}</PublicRoute>,
    title: '忘记密码',
    icon: KeyRound,
    hideInMenu: true,
  },
]

const protectedRoutes: RouteConfig[] = [
  {
    path: ROUTES.DASHBOARD,
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/dashboard/Dashboard'))}</ProtectedRoute>,
    title: '驾驶舱',
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    path: 'fields',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/fields/FieldsLayout'))}</ProtectedRoute>,
    title: '地块管理',
    icon: MapPin,
    roles: ['admin', 'farm_manager', 'agriculture_specialist'],
    children: [
      {
        path: 'list',
        element: lazyLoad(() => import('../pages/fields/FieldList')),
        title: '地块列表',
        icon: List,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
      },
      {
        path: ':id',
        element: lazyLoad(() => import('../pages/fields/FieldDetail')),
        title: '地块详情',
        icon: Eye,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
        hideInMenu: true,
      },
      {
        path: 'new',
        element: lazyLoad(() => import('../pages/fields/FieldNew')),
        title: '新增地块',
        icon: Plus,
        roles: ['admin', 'farm_manager'],
        hideInMenu: true,
      },
      {
        path: ':id/edit',
        element: lazyLoad(() => import('../pages/fields/FieldNew')),
        title: '编辑地块',
        icon: Plus,
        roles: ['admin', 'farm_manager'],
        hideInMenu: true,
      },
    ],
  },
  {
    path: 'irrigation',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/irrigation/IrrigationLayout'))}</ProtectedRoute>,
    title: '灌溉施肥',
    icon: Droplets,
    roles: ['admin', 'farm_manager', 'agriculture_specialist'],
    children: [
      {
        path: 'plans',
        element: lazyLoad(() => import('../pages/irrigation/PlanList')),
        title: '方案列表',
        icon: List,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
      },
      {
        path: 'plans/:id',
        element: lazyLoad(() => import('../pages/irrigation/PlanDetail')),
        title: '方案详情',
        icon: Eye,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
        hideInMenu: true,
      },
      {
        path: 'plans/new',
        element: lazyLoad(() => import('../pages/irrigation/PlanNew')),
        title: '新建方案',
        icon: Plus,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
        hideInMenu: true,
      },
      {
        path: 'plans/:id/edit',
        element: lazyLoad(() => import('../pages/irrigation/PlanNew')),
        title: '编辑方案',
        icon: Plus,
        roles: ['admin', 'farm_manager', 'agriculture_specialist'],
        hideInMenu: true,
      },
    ],
  },
  {
    path: 'machinery',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/machinery/MachineryLayout'))}</ProtectedRoute>,
    title: '农机管理',
    icon: Tractor,
    roles: ['admin', 'farm_manager', 'machinery_manager'],
    children: [
      {
        path: 'list',
        element: lazyLoad(() => import('../pages/machinery/MachineryList')),
        title: '农机列表',
        icon: List,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
      },
      {
        path: ':id',
        element: lazyLoad(() => import('../pages/machinery/MachineryDetail')),
        title: '农机详情',
        icon: Eye,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
        hideInMenu: true,
      },
      {
        path: 'new',
        element: lazyLoad(() => import('../pages/machinery/MachineryNew')),
        title: '新增农机',
        icon: Plus,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
        hideInMenu: true,
      },
      {
        path: ':id/edit',
        element: lazyLoad(() => import('../pages/machinery/MachineryNew')),
        title: '编辑农机',
        icon: Plus,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
        hideInMenu: true,
      },
      {
        path: 'monitor',
        element: lazyLoad(() => import('../pages/machinery/MachineryMonitor')),
        title: '实时监控',
        icon: Monitor,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
      },
      {
        path: 'maintenance',
        element: lazyLoad(() => import('../pages/machinery/MaintenanceOrders')),
        title: '维保工单',
        icon: Wrench,
        roles: ['admin', 'farm_manager', 'machinery_manager'],
      },
    ],
  },
  {
    path: 'inventory',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/inventory/InventoryLayout'))}</ProtectedRoute>,
    title: '库存管理',
    icon: Warehouse,
    roles: ['admin', 'inventory_manager'],
    children: [
      {
        path: 'items',
        element: lazyLoad(() => import('../pages/inventory/ItemList')),
        title: '物料列表',
        icon: Package,
        roles: ['admin', 'inventory_manager'],
      },
      {
        path: 'items/new',
        element: lazyLoad(() => import('../pages/inventory/ItemNew')),
        title: '新增物料',
        icon: Plus,
        roles: ['admin', 'inventory_manager'],
        hideInMenu: true,
      },
      {
        path: 'items/:id/edit',
        element: lazyLoad(() => import('../pages/inventory/ItemNew')),
        title: '编辑物料',
        icon: Plus,
        roles: ['admin', 'inventory_manager'],
        hideInMenu: true,
      },
      {
        path: 'alerts',
        element: lazyLoad(() => import('../pages/inventory/AlertList')),
        title: '预警列表',
        icon: AlertTriangle,
        roles: ['admin', 'inventory_manager'],
      },
      {
        path: 'transactions',
        element: lazyLoad(() => import('../pages/inventory/TransactionList')),
        title: '出入库记录',
        icon: ArrowLeftRight,
        roles: ['admin', 'inventory_manager'],
      },
    ],
  },
  {
    path: 'picking',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/picking/PickingLayout'))}</ProtectedRoute>,
    title: '采摘调度',
    icon: Hand,
    roles: ['admin', 'farm_manager', 'production_manager'],
    children: [
      {
        path: 'plans',
        element: lazyLoad(() => import('../pages/picking/PickingPlanList')),
        title: '采摘计划',
        icon: Calendar,
        roles: ['admin', 'farm_manager', 'production_manager'],
      },
      {
        path: 'pickers',
        element: lazyLoad(() => import('../pages/picking/PickerList')),
        title: '采摘员管理',
        icon: Users,
        roles: ['admin', 'farm_manager', 'production_manager'],
      },
      {
        path: 'shift-swaps',
        element: lazyLoad(() => import('../pages/picking/ShiftSwapList')),
        title: '调班申请',
        icon: RefreshCw,
        roles: ['admin', 'farm_manager', 'production_manager'],
      },
    ],
  },
  {
    path: 'production',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/production/ProductionLayout'))}</ProtectedRoute>,
    title: '加工排产',
    icon: Factory,
    roles: ['admin', 'production_manager'],
    children: [
      {
        path: 'schedules',
        element: lazyLoad(() => import('../pages/production/ScheduleList')),
        title: '排产计划',
        icon: Calendar,
        roles: ['admin', 'production_manager'],
      },
      {
        path: 'schedules/:id',
        element: lazyLoad(() => import('../pages/production/ScheduleDetail')),
        title: '排产详情',
        icon: Eye,
        roles: ['admin', 'production_manager'],
        hideInMenu: true,
      },
      {
        path: 'equipment',
        element: lazyLoad(() => import('../pages/production/EquipmentList')),
        title: '设备管理',
        icon: Wrench,
        roles: ['admin', 'production_manager'],
      },
      {
        path: 'products',
        element: lazyLoad(() => import('../pages/production/ProductList')),
        title: '产品管理',
        icon: Package,
        roles: ['admin', 'production_manager'],
      },
    ],
  },
  {
    path: 'quality',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/quality/QualityLayout'))}</ProtectedRoute>,
    title: '质量管理',
    icon: ShieldCheck,
    roles: ['admin', 'quality_inspector'],
    children: [
      {
        path: 'inspections',
        element: lazyLoad(() => import('../pages/quality/InspectionList')),
        title: '质检记录',
        icon: ClipboardList,
        roles: ['admin', 'quality_inspector'],
      },
      {
        path: 'defects',
        element: lazyLoad(() => import('../pages/quality/DefectList')),
        title: '不合格品处理',
        icon: XCircle,
        roles: ['admin', 'quality_inspector'],
      },
    ],
  },
  {
    path: 'sales',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/sales/SalesLayout'))}</ProtectedRoute>,
    title: '销售管理',
    icon: ShoppingCart,
    roles: ['admin', 'sales_manager'],
    children: [
      {
        path: 'orders',
        element: lazyLoad(() => import('../pages/sales/OrderList')),
        title: '销售订单',
        icon: FileText,
        roles: ['admin', 'sales_manager'],
      },
      {
        path: 'orders/:id',
        element: lazyLoad(() => import('../pages/sales/OrderDetail')),
        title: '订单详情',
        icon: Eye,
        roles: ['admin', 'sales_manager'],
        hideInMenu: true,
      },
      {
        path: 'shipments',
        element: lazyLoad(() => import('../pages/sales/ShipmentList')),
        title: '发货管理',
        icon: Truck,
        roles: ['admin', 'sales_manager'],
      },
    ],
  },
  {
    path: 'statistics',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/statistics/StatisticsLayout'))}</ProtectedRoute>,
    title: '统计报表',
    icon: BarChart3,
    roles: ['admin', 'farm_manager'],
    children: [
      {
        path: 'dashboard',
        element: lazyLoad(() => import('../pages/statistics/StatsDashboard')),
        title: '统计驾驶舱',
        icon: PieChart,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'fields',
        element: lazyLoad(() => import('../pages/statistics/FieldStats')),
        title: '地块统计',
        icon: Sprout,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'crops',
        element: lazyLoad(() => import('../pages/statistics/CropStats')),
        title: '作物统计',
        icon: Leaf,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'batches',
        element: lazyLoad(() => import('../pages/statistics/BatchStats')),
        title: '批次统计',
        icon: Layers,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'equipment',
        element: lazyLoad(() => import('../pages/statistics/EquipmentStats')),
        title: '设备统计',
        icon: Cpu,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'quality',
        element: lazyLoad(() => import('../pages/statistics/QualityStats')),
        title: '质量统计',
        icon: ShieldCheck,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'sales',
        element: lazyLoad(() => import('../pages/statistics/SalesStats')),
        title: '销售统计',
        icon: BadgeDollarSign,
        roles: ['admin', 'farm_manager'],
      },
      {
        path: 'reports',
        element: lazyLoad(() => import('../pages/statistics/MonthlyReports')),
        title: '月度报告',
        icon: BookOpen,
        roles: ['admin', 'farm_manager'],
      },
    ],
  },
  {
    path: 'system',
    element: <ProtectedRoute>{lazyLoad(() => import('../pages/system/SystemLayout'))}</ProtectedRoute>,
    title: '系统管理',
    icon: Settings,
    roles: ['admin'],
    children: [
      {
        path: 'users',
        element: lazyLoad(() => import('../pages/system/UserList')),
        title: '用户管理',
        icon: UserCog,
        roles: ['admin'],
      },
      {
        path: 'configs',
        element: lazyLoad(() => import('../pages/system/ConfigList')),
        title: '系统配置',
        icon: Sliders,
        roles: ['admin'],
      },
      {
        path: 'logs',
        element: lazyLoad(() => import('../pages/system/LogList')),
        title: '系统日志',
        icon: ScrollText,
        roles: ['admin'],
      },
    ],
  },
]

export { protectedRoutes }
export const routes: RouteConfig[] = [...publicRoutes, ...protectedRoutes]

export function convertToRouteObjects(configs: RouteConfig[]): RouteObject[] {
  return configs.map((config) => {
    const routeObject: RouteObject = {
      path: config.path,
      element: config.element,
    }
    if (config.children && config.children.length > 0) {
      routeObject.children = convertToRouteObjects(config.children)
    }
    return routeObject
  })
}

export const routeObjects: RouteObject[] = convertToRouteObjects(routes)

export default routes
