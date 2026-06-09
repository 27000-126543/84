import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Wrench,
  Package,
  ShoppingCart,
  ShieldAlert,
  CheckCircle,
  Clock,
  Bell,
  Filter,
  CheckCheck,
  Volume2,
  VolumeX
} from 'lucide-react'
import { cn } from '../../lib/utils'
import StatusBadge from '../StatusBadge'
import Empty from '../Empty'
import {
  getInventoryAlerts,
  getMaintenanceOrders,
  getOverdueOrders,
  getQualityInspections,
  resolveInventoryAlert
} from '../../services/api'
import { useWebSocketEvent } from '../../services/websocket'
import type {
  InventoryAlert,
  MaintenanceOrder,
  SalesOrder,
  QualityInspection
} from '../../types'

type AlertType = 'inventory' | 'maintenance' | 'order' | 'quality'
type AlertLevel = 'critical' | 'warning' | 'info'
type AlertStatus = 'pending' | 'resolved'

interface UnifiedAlert {
  id: string
  type: AlertType
  level: AlertLevel
  title: string
  content: string
  time: string
  status: AlertStatus
  referenceId?: string
  isNew?: boolean
}

interface AlertPanelProps {
  maxItems?: number
  autoRefresh?: boolean
}

const alertTypeConfig: Record<AlertType, {
  icon: React.ReactNode
  label: string
  color: string
  bgColor: string
  borderColor: string
  path: string
}> = {
  inventory: {
    icon: <Package className="w-5 h-5" />,
    label: '库存预警',
    color: 'text-danger-400',
    bgColor: 'bg-danger-500/10',
    borderColor: 'border-danger-500/30',
    path: '/inventory/alerts'
  },
  maintenance: {
    icon: <Wrench className="w-5 h-5" />,
    label: '维保预警',
    color: 'text-warning-400',
    bgColor: 'bg-warning-500/10',
    borderColor: 'border-warning-500/30',
    path: '/machinery/maintenance'
  },
  order: {
    icon: <ShoppingCart className="w-5 h-5" />,
    label: '订单超时',
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/10',
    borderColor: 'border-orange-500/30',
    path: '/sales/orders'
  },
  quality: {
    icon: <ShieldAlert className="w-5 h-5" />,
    label: '质检预警',
    color: 'text-secondary-400',
    bgColor: 'bg-secondary-500/10',
    borderColor: 'border-secondary-500/30',
    path: '/quality/inspections'
  }
}

const levelColorMap: Record<AlertLevel, string> = {
  critical: '#ef4444',
  warning: '#f97316',
  info: '#3b82f6'
}

const levelBadgeType: Record<AlertLevel, 'danger' | 'warning' | 'info'> = {
  critical: 'danger',
  warning: 'warning',
  info: 'info'
}

function AlertPanel({ maxItems = 20, autoRefresh = true }: AlertPanelProps) {
  const navigate = useNavigate()
  const [alerts, setAlerts] = useState<UnifiedAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState<AlertType | 'all'>('all')
  const [filterLevel, setFilterLevel] = useState<AlertLevel | 'all'>('all')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    todayNew: 0,
    byType: {
      inventory: 0,
      maintenance: 0,
      order: 0,
      quality: 0
    }
  })

  const containerRef = useRef<HTMLDivElement>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const newAlertIdsRef = useRef<Set<string>>(new Set())

  const playNotificationSound = useCallback(() => {
    if (!soundEnabled) return
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      }
      const ctx = audioContextRef.current
      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()
      oscillator.connect(gainNode)
      gainNode.connect(ctx.destination)
      oscillator.frequency.value = 800
      oscillator.type = 'sine'
      gainNode.gain.setValueAtTime(0.1, ctx.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2)
      oscillator.start(ctx.currentTime)
      oscillator.stop(ctx.currentTime + 0.2)
    } catch {
      console.log('Audio notification not available')
    }
  }, [soundEnabled])

  const formatTime = useCallback((dateStr: string): string => {
    const date = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)

    if (minutes < 1) return '刚刚'
    if (minutes < 60) return `${minutes}分钟前`
    if (hours < 24) return `${hours}小时前`
    if (days < 7) return `${days}天前`
    return date.toLocaleDateString('zh-CN')
  }, [])

  const isToday = useCallback((dateStr: string): boolean => {
    const date = new Date(dateStr)
    const today = new Date()
    return date.toDateString() === today.toDateString()
  }, [])

  const transformInventoryAlert = useCallback((alert: InventoryAlert): UnifiedAlert => {
    const level = (alert.level as AlertLevel) || 'warning'
    return {
      id: `inv_${alert.id}`,
      type: 'inventory',
      level,
      title: `${alert.item_name} 库存${level === 'critical' ? '严重' : ''}不足`,
      content: alert.message || `当前库存 ${alert.current_quantity}，阈值 ${alert.threshold}`,
      time: alert.created_at,
      status: alert.status === 'resolved' ? 'resolved' : 'pending',
      referenceId: alert.item_id
    }
  }, [])

  const transformMaintenanceOrder = useCallback((order: MaintenanceOrder): UnifiedAlert => {
    const level: AlertLevel = order.priority === 'high' ? 'critical' : order.priority === 'medium' ? 'warning' : 'info'
    return {
      id: `maint_${order.id}`,
      type: 'maintenance',
      level,
      title: `${order.machinery_name} 需${order.type === 'preventive' ? '定期维保' : '维修'}`,
      content: order.description || `运行时长已达维保阈值`,
      time: order.created_at,
      status: order.status === 'completed' ? 'resolved' : 'pending',
      referenceId: order.machinery_id
    }
  }, [])

  const transformOverdueOrder = useCallback((order: SalesOrder): UnifiedAlert => {
    return {
      id: `order_${order.id}`,
      type: 'order',
      level: 'warning',
      title: `订单 ${order.order_no} 已超时`,
      content: `客户: ${order.customer_name}，交货日期: ${new Date(order.delivery_date).toLocaleDateString('zh-CN')}`,
      time: order.delivery_date,
      status: 'pending',
      referenceId: order.id
    }
  }, [])

  const transformQualityInspection = useCallback((inspection: QualityInspection): UnifiedAlert => {
    const level: AlertLevel = inspection.overall_result === 'unqualified' ? 'critical' : 'info'
    return {
      id: `quality_${inspection.id}`,
      type: 'quality',
      level,
      title: `${inspection.reference_no} 质检${inspection.overall_result === 'unqualified' ? '不合格' : '完成'}`,
      content: inspection.product_name ? `产品: ${inspection.product_name}` : `类型: ${inspection.type}`,
      time: inspection.inspection_time,
      status: inspection.overall_result === 'unqualified' ? 'pending' : 'resolved',
      referenceId: inspection.id
    }
  }, [])

  const fetchAlerts = useCallback(async () => {
    try {
      setLoading(true)
      const [
        inventoryRes,
        maintenanceRes,
        ordersRes,
        qualityRes
      ] = await Promise.all([
        getInventoryAlerts({ pageSize: maxItems, sortBy: 'created_at', sortOrder: 'desc' }),
        getMaintenanceOrders({ pageSize: maxItems, sortBy: 'created_at', sortOrder: 'desc' }),
        getOverdueOrders({ pageSize: maxItems }),
        getQualityInspections({ pageSize: maxItems, sortBy: 'inspection_time', sortOrder: 'desc' })
      ])

      const allAlerts: UnifiedAlert[] = []

      if (inventoryRes.success && inventoryRes.data) {
        allAlerts.push(...inventoryRes.data.map(transformInventoryAlert))
      }
      if (maintenanceRes.success && maintenanceRes.data) {
        allAlerts.push(...maintenanceRes.data.map(transformMaintenanceOrder))
      }
      if (ordersRes.success && ordersRes.data) {
        allAlerts.push(...ordersRes.data.map(transformOverdueOrder))
      }
      if (qualityRes.success && qualityRes.data) {
        const unqualifiedOrRecent = qualityRes.data
          .filter(q => q.overall_result === 'unqualified' || isToday(q.inspection_time))
          .slice(0, maxItems)
        allAlerts.push(...unqualifiedOrRecent.map(transformQualityInspection))
      }

      allAlerts.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      const limitedAlerts = allAlerts.slice(0, maxItems)

      const todayCount = limitedAlerts.filter(a => isToday(a.time)).length
      const pendingCount = limitedAlerts.filter(a => a.status === 'pending').length
      const byType = {
        inventory: limitedAlerts.filter(a => a.type === 'inventory').length,
        maintenance: limitedAlerts.filter(a => a.type === 'maintenance').length,
        order: limitedAlerts.filter(a => a.type === 'order').length,
        quality: limitedAlerts.filter(a => a.type === 'quality').length
      }

      setAlerts(limitedAlerts)
      setStats({
        total: limitedAlerts.length,
        pending: pendingCount,
        todayNew: todayCount,
        byType
      })
    } catch (error) {
      console.error('Failed to fetch alerts:', error)
    } finally {
      setLoading(false)
    }
  }, [maxItems, transformInventoryAlert, transformMaintenanceOrder, transformOverdueOrder, transformQualityInspection, isToday])

  useEffect(() => {
    fetchAlerts()

    if (autoRefresh) {
      const interval = setInterval(fetchAlerts, 30000)
      return () => clearInterval(interval)
    }
  }, [fetchAlerts, autoRefresh])

  useWebSocketEvent<InventoryAlert>('inventory:alert', (data) => {
    const newAlert = transformInventoryAlert(data)
    newAlert.isNew = true
    newAlertIdsRef.current.add(newAlert.id)
    setAlerts(prev => {
      const filtered = prev.filter(a => a.id !== newAlert.id)
      const updated = [newAlert, ...filtered].slice(0, maxItems)
      return updated
    })
    setStats(prev => ({
      ...prev,
      total: Math.min(prev.total + 1, maxItems),
      pending: prev.pending + 1,
      todayNew: prev.todayNew + 1,
      byType: {
        ...prev.byType,
        inventory: prev.byType.inventory + 1
      }
    }))
    playNotificationSound()

    setTimeout(() => {
      newAlertIdsRef.current.delete(newAlert.id)
      setAlerts(prev => prev.map(a => a.id === newAlert.id ? { ...a, isNew: false } : a))
    }, 5000)
  })

  useWebSocketEvent<MaintenanceOrder>('maintenance:new', (data) => {
    const newAlert = transformMaintenanceOrder(data)
    newAlert.isNew = true
    newAlertIdsRef.current.add(newAlert.id)
    setAlerts(prev => {
      const filtered = prev.filter(a => a.id !== newAlert.id)
      const updated = [newAlert, ...filtered].slice(0, maxItems)
      return updated
    })
    setStats(prev => ({
      ...prev,
      total: Math.min(prev.total + 1, maxItems),
      pending: prev.pending + 1,
      todayNew: prev.todayNew + 1,
      byType: {
        ...prev.byType,
        maintenance: prev.byType.maintenance + 1
      }
    }))
    playNotificationSound()

    setTimeout(() => {
      newAlertIdsRef.current.delete(newAlert.id)
      setAlerts(prev => prev.map(a => a.id === newAlert.id ? { ...a, isNew: false } : a))
    }, 5000)
  })

  useWebSocketEvent<{ orderId: string; orderNo: string }>('order:overdue', (data) => {
    const newAlert: UnifiedAlert = {
      id: `order_${data.orderId}`,
      type: 'order',
      level: 'warning',
      title: `订单 ${data.orderNo} 已超时`,
      content: '请及时处理发货',
      time: new Date().toISOString(),
      status: 'pending',
      referenceId: data.orderId,
      isNew: true
    }
    newAlertIdsRef.current.add(newAlert.id)
    setAlerts(prev => {
      const filtered = prev.filter(a => a.id !== newAlert.id)
      const updated = [newAlert, ...filtered].slice(0, maxItems)
      return updated
    })
    setStats(prev => ({
      ...prev,
      total: Math.min(prev.total + 1, maxItems),
      pending: prev.pending + 1,
      todayNew: prev.todayNew + 1,
      byType: {
        ...prev.byType,
        order: prev.byType.order + 1
      }
    }))
    playNotificationSound()

    setTimeout(() => {
      newAlertIdsRef.current.delete(newAlert.id)
      setAlerts(prev => prev.map(a => a.id === newAlert.id ? { ...a, isNew: false } : a))
    }, 5000)
  })

  const handleResolve = useCallback(async (alert: UnifiedAlert) => {
    try {
      if (alert.type === 'inventory' && alert.referenceId) {
        await resolveInventoryAlert(alert.referenceId)
      }
      setAlerts(prev => prev.map(a =>
        a.id === alert.id ? { ...a, status: 'resolved' } : a
      ))
      setStats(prev => ({
        ...prev,
        pending: Math.max(0, prev.pending - 1)
      }))
    } catch (error) {
      console.error('Failed to resolve alert:', error)
    }
  }, [])

  const handleResolveAll = useCallback(async () => {
    try {
      const pendingAlerts = alerts.filter(a => a.status === 'pending')
      for (const alert of pendingAlerts) {
        if (alert.type === 'inventory' && alert.referenceId) {
          await resolveInventoryAlert(alert.referenceId)
        }
      }
      setAlerts(prev => prev.map(a => ({ ...a, status: 'resolved' })))
      setStats(prev => ({ ...prev, pending: 0 }))
    } catch (error) {
      console.error('Failed to resolve all alerts:', error)
    }
  }, [alerts])

  const handleClick = useCallback((alert: UnifiedAlert) => {
    const config = alertTypeConfig[alert.type]
    navigate(config.path)
  }, [navigate])

  const filteredAlerts = useMemo(() => {
    return alerts.filter(alert => {
      if (filterType !== 'all' && alert.type !== filterType) return false
      if (filterLevel !== 'all' && alert.level !== filterLevel) return false
      return true
    })
  }, [alerts, filterType, filterLevel])

  const pendingCount = useMemo(() =>
    filteredAlerts.filter(a => a.status === 'pending').length
  , [filteredAlerts])

  useEffect(() => {
    if (!containerRef.current) return

    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const alertId = entry.target.getAttribute('data-alert-id')
            if (alertId && newAlertIdsRef.current.has(alertId)) {
              newAlertIdsRef.current.delete(alertId)
              setAlerts(prev => prev.map(a =>
                a.id === alertId ? { ...a, isNew: false } : a
              ))
            }
          }
        })
      },
      { threshold: 0.5 }
    )

    const alertElements = containerRef.current.querySelectorAll('[data-alert-id]')
    alertElements.forEach(el => observerRef.current?.observe(el))

    return () => {
      observerRef.current?.disconnect()
    }
  }, [alerts])

  return (
    <div className="glass-card rounded-2xl p-6 bg-dark-800/60 backdrop-blur-xl border border-dark-700/50 shadow-card">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Bell className="w-6 h-6 text-primary-400" />
            {stats.pending > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-danger-500 text-white text-xs font-bold rounded-full flex items-center justify-center animate-pulse">
                {stats.pending > 99 ? '99+' : stats.pending}
              </span>
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">预警中心</h2>
            <p className="text-sm text-dark-400">实时监控系统异常</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={cn(
              'p-2 rounded-lg transition-colors',
              soundEnabled
                ? 'bg-primary-500/20 text-primary-400 hover:bg-primary-500/30'
                : 'bg-dark-700/50 text-dark-400 hover:bg-dark-700'
            )}
            title={soundEnabled ? '关闭声音' : '开启声音'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {pendingCount > 0 && (
            <button
              onClick={handleResolveAll}
              className="flex items-center gap-1.5 px-3 py-2 bg-primary-500/20 text-primary-400 rounded-lg hover:bg-primary-500/30 transition-colors text-sm font-medium"
            >
              <CheckCheck className="w-4 h-4" />
              全部处理
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {Object.entries(alertTypeConfig).map(([type, config]) => (
          <div
            key={type}
            className={cn(
              'p-3 rounded-xl border transition-all cursor-pointer',
              config.bgColor,
              config.borderColor,
              filterType === type ? 'ring-2 ring-primary-500' : 'hover:bg-dark-700/50'
            )}
            onClick={() => setFilterType(filterType === type ? 'all' : type as AlertType)}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className={config.color}>{config.icon}</span>
              <span className="text-dark-300 text-sm">{config.label}</span>
            </div>
            <div className="text-2xl font-bold text-white">
              {stats.byType[type as AlertType]}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 mb-4 px-1">
        <div className="flex items-center gap-2">
          <span className="text-dark-400 text-sm">
            未处理: <span className="text-danger-400 font-bold">{stats.pending}</span>
          </span>
          <span className="text-dark-500">|</span>
          <span className="text-dark-400 text-sm">
            今日新增: <span className="text-primary-400 font-bold">{stats.todayNew}</span>
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-dark-400" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as AlertType | 'all')}
            className="bg-dark-700/50 text-dark-200 text-sm rounded-lg px-3 py-1.5 border border-dark-600 focus:outline-none focus:border-primary-500"
          >
            <option value="all">全部类型</option>
            <option value="inventory">库存预警</option>
            <option value="maintenance">维保预警</option>
            <option value="order">订单超时</option>
            <option value="quality">质检预警</option>
          </select>
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value as AlertLevel | 'all')}
            className="bg-dark-700/50 text-dark-200 text-sm rounded-lg px-3 py-1.5 border border-dark-600 focus:outline-none focus:border-primary-500"
          >
            <option value="all">全部级别</option>
            <option value="critical">严重</option>
            <option value="warning">警告</option>
            <option value="info">提示</option>
          </select>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative max-h-96 overflow-y-auto custom-scrollbar"
      >
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
          </div>
        ) : filteredAlerts.length === 0 ? (
          <Empty
            title="暂无预警，一切正常"
            description="系统运行良好，没有需要处理的预警"
            icon={<CheckCircle className="w-12 h-12 text-primary-500" />}
          />
        ) : (
          <div className="relative">
            <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-dark-700" />
            <div className="space-y-4">
              {filteredAlerts.map((alert, index) => {
                const config = alertTypeConfig[alert.type]
                const isLast = index === filteredAlerts.length - 1
                return (
                  <div
                    key={alert.id}
                    data-alert-id={alert.id}
                    className={cn(
                      'relative pl-14 pr-4 py-3 rounded-xl transition-all duration-300 cursor-pointer group',
                      'hover:bg-dark-700/50 hover:translate-x-1',
                      alert.status === 'resolved' && 'opacity-60',
                      alert.isNew && 'animate-pulse bg-primary-500/10 border border-primary-500/30'
                    )}
                    onClick={() => handleClick(alert)}
                  >
                    <div
                      className={cn(
                        'absolute left-3 top-3.5 w-6 h-6 rounded-full flex items-center justify-center border-2 z-10',
                        config.bgColor,
                        config.borderColor,
                        alert.isNew && 'ring-2 ring-primary-500 ring-offset-2 ring-offset-dark-800'
                      )}
                      style={{ borderColor: levelColorMap[alert.level] }}
                    >
                      <span style={{ color: levelColorMap[alert.level] }}>
                        {React.cloneElement(config.icon as React.ReactElement, { className: 'w-3 h-3' })}
                      </span>
                    </div>

                    {!isLast && (
                      <div className="absolute left-5.5 top-9 bottom-0 w-0.5 bg-dark-700" />
                    )}

                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-semibold text-white truncate">
                            {alert.title}
                          </h4>
                          {alert.isNew && (
                            <span className="px-1.5 py-0.5 text-xs bg-primary-500/20 text-primary-400 rounded font-medium">
                              NEW
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-dark-400 mb-2 line-clamp-1">
                          {alert.content}
                        </p>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-dark-500 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatTime(alert.time)}
                          </span>
                          <StatusBadge
                            type={levelBadgeType[alert.level]}
                            text={alert.level === 'critical' ? '严重' : alert.level === 'warning' ? '警告' : '提示'}
                            size="sm"
                            dot
                          />
                          <StatusBadge
                            type={alert.status === 'resolved' ? 'success' : 'warning'}
                            text={alert.status === 'resolved' ? '已处理' : '未处理'}
                            size="sm"
                            dot
                          />
                        </div>
                      </div>

                      {alert.status === 'pending' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleResolve(alert)
                          }}
                          className="flex-shrink-0 p-2 rounded-lg bg-dark-700/50 text-dark-400 hover:bg-primary-500/20 hover:text-primary-400 transition-colors opacity-0 group-hover:opacity-100"
                          title="标记为已处理"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(51, 65, 85, 0.5);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(100, 116, 139, 0.8);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(148, 163, 184, 0.8);
        }
        .line-clamp-1 {
          display: -webkit-box;
          -webkit-line-clamp: 1;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        @keyframes flash {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .animate-flash {
          animation: flash 1s ease-in-out infinite;
        }
      `}</style>
    </div>
  )
}

export default AlertPanel
