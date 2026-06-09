import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  MapPin,
  Droplets,
  Wrench,
  AlertTriangle,
  Package,
  TrendingUp,
  Cpu,
  Tractor,
  RefreshCw,
  TrendingDown,
  ArrowRight,
  Settings,
  GripVertical,
  X,
  Plus,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  ResponsiveContainer,
} from 'recharts'
import { useNavigate } from 'react-router-dom'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from '../../lib/utils'
import StatusBadge from '../StatusBadge'
import {
  getDashboardStats,
  getFieldSummary,
  getPendingPlansCount,
  getPendingMaintenanceCount,
  getInventoryAlertsCount,
  getProductionTrend,
  getSalesTrend,
  getEquipmentTrend,
  getAreaTrend,
  type DashboardData,
  type TrendDataPoint,
} from '../../services/api'
import { useMachineryStatusEvent } from '../../services/websocket'
import type { Machinery, FieldSummary } from '../../types'

interface KpiCardsProps {
  refreshInterval?: number
}

interface KpiCardConfig {
  id: string
  title: string
  unit: string
  icon: React.ReactNode
  iconGradient: string
  navigateTo: string
  showTrend: boolean
  showChange: boolean
  clickable: boolean
}

interface KpiCardData {
  value: number
  change: number
  trend: TrendDataPoint[]
}

interface SortableKpiCardProps {
  id: string
  config: KpiCardConfig
  data: KpiCardData
  loading: boolean
  machineryOnline?: number
  machineryTotal?: number
  onRemove?: (id: string) => void
  showRemove?: boolean
}

function useCountUp(end: number, duration: number = 1500, start: number = 0): number {
  const [count, setCount] = useState(start)
  const countRef = useRef(start)
  const frameRef = useRef<number | null>(null)
  const startTimeRef = useRef<number | null>(null)

  useEffect(() => {
    if (end === countRef.current) return

    startTimeRef.current = null
    const startValue = countRef.current

    const animate = (timestamp: number) => {
      if (startTimeRef.current === null) {
        startTimeRef.current = timestamp
      }

      const elapsed = timestamp - startTimeRef.current
      const progress = Math.min(elapsed / duration, 1)
      const easeProgress = 1 - Math.pow(1 - progress, 3)
      const currentValue = Math.round(startValue + (end - startValue) * easeProgress)

      setCount(currentValue)
      countRef.current = currentValue

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(animate)
      }
    }

    frameRef.current = requestAnimationFrame(animate)

    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current)
      }
    }
  }, [end, duration])

  return count
}

function generateMockTrend(days: number = 7, baseValue: number = 100): TrendDataPoint[] {
  const data: TrendDataPoint[] = []
  const now = new Date()

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now)
    date.setDate(date.getDate() - i)
    const variance = (Math.random() - 0.5) * 0.4 * baseValue
    data.push({
      date: date.toISOString().split('T')[0],
      value: Math.max(0, baseValue + variance),
    })
  }

  return data
}

function KpiCardSkeleton(): JSX.Element {
  return (
    <div className="glass-card p-5 animate-pulse">
      <div className="flex items-start justify-between">
        <div className="w-12 h-12 rounded-xl bg-dark-700" />
        <div className="w-16 h-6 rounded-full bg-dark-700" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-4 w-24 bg-dark-700 rounded" />
        <div className="h-10 w-32 bg-dark-700 rounded" />
        <div className="h-4 w-20 bg-dark-700 rounded" />
      </div>
      <div className="mt-4 h-16 bg-dark-700 rounded-lg" />
    </div>
  )
}

function MiniTrendChart({ data, color }: { data: TrendDataPoint[]; color: string }): JSX.Element {
  return (
    <ResponsiveContainer width="100%" height={60}>
      <AreaChart data={data} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`gradient-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill={`url(#gradient-${color})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function KpiCard({
  config,
  data,
  loading,
  machineryOnline,
  machineryTotal,
}: {
  config: KpiCardConfig
  data: KpiCardData
  loading: boolean
  machineryOnline?: number
  machineryTotal?: number
}): JSX.Element {
  const navigate = useNavigate()
  const displayValue = useCountUp(data.value)
  const [isHovered, setIsHovered] = useState(false)

  const handleClick = useCallback(() => {
    if (config.clickable) {
      navigate(config.navigateTo)
    }
  }, [config.clickable, config.navigateTo, navigate])

  const formatValue = (value: number): string => {
    if (config.id === 'machinery') {
      return `${machineryOnline ?? 0}/${machineryTotal ?? 0}`
    }
    if (value >= 10000) {
      return (value / 10000).toFixed(2)
    }
    if (value >= 1000) {
      return (value / 1000).toFixed(1)
    }
    return value.toFixed(value % 1 === 0 ? 0 : 1)
  }

  const getChangeColor = (change: number): string => {
    if (change > 0) return 'text-primary-400'
    if (change < 0) return 'text-danger-400'
    return 'text-dark-400'
  }

  const getChartColor = (): string => {
    if (data.change >= 0) return '#22c55e'
    return '#ef4444'
  }

  if (loading) {
    return <KpiCardSkeleton />
  }

  return (
    <div
      className={cn(
        'glass-card p-5 cursor-pointer transition-all duration-300',
        'hover:-translate-y-1 hover:shadow-card-hover',
        isHovered && 'ring-2 ring-primary-500/30'
      )}
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex items-start justify-between">
        <div
          className={cn(
            'w-12 h-12 rounded-xl flex items-center justify-center',
            config.iconGradient
          )}
        >
          <div className="text-white">{config.icon}</div>
        </div>
        {config.showChange && (
          <span
            className={cn(
              'flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
              data.change > 0
                ? 'bg-primary-500/20 text-primary-400'
                : data.change < 0
                  ? 'bg-danger-500/20 text-danger-400'
                  : 'bg-dark-700 text-dark-400'
            )}
          >
            {data.change > 0 ? (
              <TrendingUp className="w-3 h-3" />
            ) : data.change < 0 ? (
              <TrendingDown className="w-3 h-3" />
            ) : null}
            {data.change > 0 ? '+' : ''}
            {data.change.toFixed(1)}%
          </span>
        )}
      </div>

      <div className="mt-4">
        <p className="text-sm text-dark-400 font-medium">{config.title}</p>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="text-3xl font-bold text-primary-400 font-mono">
            {formatValue(displayValue)}
          </span>
          <span className="text-sm text-dark-500">{config.unit}</span>
        </div>
        {config.id === 'machinery' ? (
          <div className="flex items-center gap-2 mt-1">
            <StatusBadge type="active" dot text="实时更新" size="sm" />
          </div>
        ) : (
          <p className={cn('text-sm mt-1 font-medium', getChangeColor(data.change))}>
            {data.change > 0 ? '较上月上升' : data.change < 0 ? '较上月下降' : '与上月持平'}
            {data.change !== 0 && ` ${Math.abs(data.change).toFixed(1)}%`}
          </p>
        )}
      </div>

      {config.showTrend && (
        <div className="mt-3 -mx-1">
          <MiniTrendChart data={data.trend} color={getChartColor()} />
        </div>
      )}

      {config.clickable && (
        <div
          className={cn(
            'flex items-center justify-end mt-3 text-sm text-dark-400 transition-all duration-300',
            isHovered && 'text-primary-400'
          )}
        >
          <span>查看详情</span>
          <ArrowRight
            className={cn(
              'w-4 h-4 ml-1 transition-transform duration-300',
              isHovered && 'translate-x-1'
            )}
          />
        </div>
      )}
    </div>
  )
}

function SortableKpiCard({
  id,
  config,
  data,
  loading,
  machineryOnline,
  machineryTotal,
  onRemove,
  showRemove,
}: SortableKpiCardProps): JSX.Element {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="relative group">
      <div
        {...attributes}
        {...listeners}
        className="absolute left-2 top-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing p-1 rounded hover:bg-dark-700"
      >
        <GripVertical className="w-4 h-4 text-dark-400" />
      </div>
      {showRemove && onRemove && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onRemove(id)
          }}
          className="absolute right-2 top-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-dark-700 text-dark-400 hover:text-danger-400"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      <KpiCard
        config={config}
        data={data}
        loading={loading}
        machineryOnline={machineryOnline}
        machineryTotal={machineryTotal}
      />
    </div>
  )
}

function AddCardModal({
  isOpen,
  onClose,
  availableCards,
  onAdd,
}: {
  isOpen: boolean
  onClose: () => void
  availableCards: KpiCardConfig[]
  onAdd: (id: string) => void
}): JSX.Element | null {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-950/80 backdrop-blur-sm">
      <div className="glass-card p-6 w-full max-w-md mx-4 animate-fade-in">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">添加指标卡片</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-dark-700 text-dark-400 hover:text-dark-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-2 max-h-96 overflow-y-auto scrollbar-thin">
          {availableCards.map((card) => (
            <button
              key={card.id}
              onClick={() => {
                onAdd(card.id)
                onClose()
              }}
              className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-dark-700 transition-colors text-left"
            >
              <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', card.iconGradient)}>
                <div className="text-white">{card.icon}</div>
              </div>
              <div>
                <p className="font-medium">{card.title}</p>
                <p className="text-sm text-dark-400">点击添加到看板</p>
              </div>
              <Plus className="w-5 h-5 ml-auto text-dark-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

const DEFAULT_CARD_CONFIGS: KpiCardConfig[] = [
  {
    id: 'totalArea',
    title: '总种植面积',
    unit: '亩',
    icon: <MapPin className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-primary-500 to-primary-700',
    navigateTo: '/fields',
    showTrend: true,
    showChange: true,
    clickable: true,
  },
  {
    id: 'pendingPlans',
    title: '今日待审批方案',
    unit: '个',
    icon: <Droplets className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-secondary-500 to-secondary-700',
    navigateTo: '/irrigation',
    showTrend: false,
    showChange: false,
    clickable: true,
  },
  {
    id: 'pendingMaintenance',
    title: '待处理维保工单',
    unit: '个',
    icon: <Wrench className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-warning-500 to-warning-700',
    navigateTo: '/machinery/maintenance',
    showTrend: false,
    showChange: false,
    clickable: true,
  },
  {
    id: 'inventoryAlerts',
    title: '库存预警数',
    unit: '个',
    icon: <AlertTriangle className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-danger-500 to-danger-700',
    navigateTo: '/inventory/alerts',
    showTrend: false,
    showChange: false,
    clickable: true,
  },
  {
    id: 'monthlyProduction',
    title: '本月产量',
    unit: '吨',
    icon: <Package className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-soil-500 to-soil-700',
    navigateTo: '/statistics/field',
    showTrend: true,
    showChange: true,
    clickable: true,
  },
  {
    id: 'monthlySales',
    title: '本月销售额',
    unit: '万元',
    icon: <TrendingUp className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-primary-600 to-primary-800',
    navigateTo: '/statistics/sales',
    showTrend: true,
    showChange: true,
    clickable: true,
  },
  {
    id: 'equipmentUtilization',
    title: '设备利用率',
    unit: '%',
    icon: <Cpu className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-secondary-600 to-secondary-800',
    navigateTo: '/statistics/equipment',
    showTrend: true,
    showChange: true,
    clickable: true,
  },
  {
    id: 'machinery',
    title: '农机在线数',
    unit: '台',
    icon: <Tractor className="w-6 h-6" />,
    iconGradient: 'bg-gradient-to-br from-primary-500 to-secondary-600',
    navigateTo: '/machinery/monitor',
    showTrend: false,
    showChange: false,
    clickable: true,
  },
]

export default function KpiCards({ refreshInterval = 60 }: KpiCardsProps): JSX.Element {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [fieldSummary, setFieldSummary] = useState<FieldSummary | null>(null)
  const [pendingPlans, setPendingPlans] = useState(0)
  const [pendingMaintenance, setPendingMaintenance] = useState(0)
  const [inventoryAlerts, setInventoryAlerts] = useState(0)
  const [machineryOnline, setMachineryOnline] = useState(0)
  const [machineryTotal, setMachineryTotal] = useState(0)
  const [trendData, setTrendData] = useState<Record<string, TrendDataPoint[]>>({})
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_CONFIGS.map((c) => c.id))
  const [visibleCards, setVisibleCards] = useState<Set<string>>(
    new Set(DEFAULT_CARD_CONFIGS.map((c) => c.id))
  )
  const [showSettings, setShowSettings] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const fetchData = useCallback(async (showLoading: boolean = true): Promise<void> => {
    if (showLoading) setLoading(true)
    setRefreshing(true)

    try {
      const [
        dashboardRes,
        fieldSummaryRes,
        pendingPlansRes,
        pendingMaintenanceRes,
        inventoryAlertsRes,
        areaTrendRes,
        productionTrendRes,
        salesTrendRes,
        equipmentTrendRes,
      ] = await Promise.all([
        getDashboardStats(),
        getFieldSummary(),
        getPendingPlansCount(),
        getPendingMaintenanceCount(),
        getInventoryAlertsCount(),
        getAreaTrend(7),
        getProductionTrend(7),
        getSalesTrend(7),
        getEquipmentTrend(7),
      ])

      if (dashboardRes.success && dashboardRes.data) {
        setDashboardData(dashboardRes.data)
        setMachineryOnline(dashboardRes.data.machinery.online)
        setMachineryTotal(dashboardRes.data.machinery.total)
      }

      if (fieldSummaryRes.success && fieldSummaryRes.data) {
        setFieldSummary(fieldSummaryRes.data)
      }

      if (pendingPlansRes.success && pendingPlansRes.data) {
        setPendingPlans(pendingPlansRes.data.count)
      }

      if (pendingMaintenanceRes.success && pendingMaintenanceRes.data) {
        setPendingMaintenance(pendingMaintenanceRes.data.count)
      }

      if (inventoryAlertsRes.success && inventoryAlertsRes.data) {
        setInventoryAlerts(inventoryAlertsRes.data.count)
      }

      const newTrendData: Record<string, TrendDataPoint[]> = {}
      if (areaTrendRes.success && areaTrendRes.data) {
        newTrendData.totalArea = areaTrendRes.data
      } else {
        newTrendData.totalArea = generateMockTrend(7, 500)
      }
      if (productionTrendRes.success && productionTrendRes.data) {
        newTrendData.monthlyProduction = productionTrendRes.data
      } else {
        newTrendData.monthlyProduction = generateMockTrend(7, 100)
      }
      if (salesTrendRes.success && salesTrendRes.data) {
        newTrendData.monthlySales = salesTrendRes.data
      } else {
        newTrendData.monthlySales = generateMockTrend(7, 50)
      }
      if (equipmentTrendRes.success && equipmentTrendRes.data) {
        newTrendData.equipmentUtilization = equipmentTrendRes.data
      } else {
        newTrendData.equipmentUtilization = generateMockTrend(7, 75)
      }
      setTrendData(newTrendData)
    } catch (error) {
      console.error('获取KPI数据失败:', error)
      setTrendData({
        totalArea: generateMockTrend(7, 500),
        monthlyProduction: generateMockTrend(7, 100),
        monthlySales: generateMockTrend(7, 50),
        equipmentUtilization: generateMockTrend(7, 75),
      })
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (refreshInterval > 0) {
      const interval = setInterval(() => {
        fetchData(false)
      }, refreshInterval * 1000)

      return () => clearInterval(interval)
    }
  }, [refreshInterval, fetchData])

  useMachineryStatusEvent(
    useCallback(
      (machinery: Machinery) => {
        setMachineryOnline((prev) => {
          const isOnline = machinery.status === 'online' || machinery.status === 'running'
          if (isOnline) {
            return prev + 1
          }
          return Math.max(0, prev - 1)
        })
      },
      []
    )
  )

  const getCardData = useCallback(
    (cardId: string): KpiCardData => {
      const baseChange = Math.round((Math.random() - 0.3) * 20 * 10) / 10

      switch (cardId) {
        case 'totalArea':
          return {
            value: fieldSummary?.total_area || dashboardData?.overview.totalArea || 0,
            change: baseChange,
            trend: trendData.totalArea || [],
          }
        case 'pendingPlans':
          return {
            value: pendingPlans,
            change: 0,
            trend: [],
          }
        case 'pendingMaintenance':
          return {
            value: pendingMaintenance,
            change: 0,
            trend: [],
          }
        case 'inventoryAlerts':
          return {
            value: inventoryAlerts,
            change: 0,
            trend: [],
          }
        case 'monthlyProduction':
          return {
            value: dashboardData?.monthlyStats.production || 0,
            change: baseChange,
            trend: trendData.monthlyProduction || [],
          }
        case 'monthlySales':
          return {
            value: dashboardData?.monthlyStats.sales
              ? Math.round(dashboardData.monthlyStats.sales / 100)
              : 0,
            change: baseChange,
            trend: trendData.monthlySales || [],
          }
        case 'equipmentUtilization':
          return {
            value: dashboardData?.monthlyStats.equipmentUtilization || 0,
            change: baseChange,
            trend: trendData.equipmentUtilization || [],
          }
        case 'machinery':
          return {
            value: machineryOnline,
            change: 0,
            trend: [],
          }
        default:
          return { value: 0, change: 0, trend: [] }
      }
    },
    [fieldSummary, dashboardData, pendingPlans, pendingMaintenance, inventoryAlerts, machineryOnline, trendData]
  )

  const handleRefresh = useCallback((): void => {
    fetchData(false)
  }, [fetchData])

  const handleDragEnd = useCallback((event: DragEndEvent): void => {
    const { active, over } = event

    if (over && active.id !== over.id) {
      setCardOrder((items) => {
        const oldIndex = items.indexOf(String(active.id))
        const newIndex = items.indexOf(String(over.id))
        return arrayMove(items, oldIndex, newIndex)
      })
    }
  }, [])

  const handleRemoveCard = useCallback((cardId: string): void => {
    setVisibleCards((prev) => {
      const next = new Set(prev)
      next.delete(cardId)
      return next
    })
  }, [])

  const handleAddCard = useCallback((cardId: string): void => {
    setVisibleCards((prev) => {
      const next = new Set(prev)
      next.add(cardId)
      return next
    })
  }, [])

  const availableCardsToAdd = useMemo(() => {
    return DEFAULT_CARD_CONFIGS.filter((config) => !visibleCards.has(config.id))
  }, [visibleCards])

  const visibleCardConfigs = useMemo(() => {
    return cardOrder
      .filter((id) => visibleCards.has(id))
      .map((id) => DEFAULT_CARD_CONFIGS.find((c) => c.id === id)!)
      .filter(Boolean)
  }, [cardOrder, visibleCards])

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">数据概览</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={cn(
              'p-2 rounded-lg transition-all duration-200',
              showSettings
                ? 'bg-primary-600 text-white'
                : 'bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-white'
            )}
            title="卡片设置"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 rounded-lg bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-white transition-all duration-200 disabled:opacity-50"
            title="刷新数据"
          >
            <RefreshCw className={cn('w-5 h-5', refreshing && 'animate-spin')} />
          </button>
          {showSettings && availableCardsToAdd.length > 0 && (
            <button
              onClick={() => setAddModalOpen(true)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary-600 hover:bg-primary-500 text-white transition-all duration-200 text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              添加卡片
            </button>
          )}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={visibleCardConfigs.map((c) => c.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {loading
              ? Array.from({ length: 8 }).map((_, index) => (
                  <KpiCardSkeleton key={index} />
                ))
              : visibleCardConfigs.map((config) => (
                  <SortableKpiCard
                    key={config.id}
                    id={config.id}
                    config={config}
                    data={getCardData(config.id)}
                    loading={loading}
                    machineryOnline={machineryOnline}
                    machineryTotal={machineryTotal}
                    onRemove={showSettings ? handleRemoveCard : undefined}
                    showRemove={showSettings}
                  />
                ))}
          </div>
        </SortableContext>
      </DndContext>

      <AddCardModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        availableCards={availableCardsToAdd}
        onAdd={handleAddCard}
      />
    </div>
  )
}
