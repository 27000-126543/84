import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Tractor,
  Thermometer,
  Fuel,
  Gauge,
  Activity,
  Grid,
  List,
  Filter,
  RefreshCw,
  AlertTriangle,
  Clock,
  MapPin,
  Wifi,
  WifiOff,
  PlayCircle,
  PauseCircle,
  AlertCircle,
  ChevronRight,
  Monitor
} from 'lucide-react'
import { cn } from '../../lib/utils'
import StatusBadge from '../../components/StatusBadge'
import { getRealtimeTelemetry } from '../../services/api'
import { useMachineryTelemetryEvent, useWebSocket } from '../../services/websocket'
import type { RealtimeTelemetry, MachineryTelemetry } from '../../types'

type ViewMode = 'grid' | 'list'
type StatusFilter = 'all' | 'online' | 'offline' | 'running' | 'idle' | 'fault'

interface StatsData {
  total: number
  online: number
  offline: number
  running: number
  idle: number
  fault: number
}

const ENGINE_TEMP_THRESHOLD = 95
const FUEL_LEVEL_THRESHOLD = 20

function getStatusType(status: string): 'success' | 'warning' | 'danger' | 'info' | 'inactive' {
  switch (status) {
    case 'running':
      return 'success'
    case 'idle':
      return 'warning'
    case 'maintenance':
    case 'fault':
      return 'danger'
    case 'online':
      return 'success'
    case 'offline':
      return 'inactive'
    default:
      return 'info'
  }
}

function getStatusText(status: string): string {
  switch (status) {
    case 'running':
      return '运行中'
    case 'idle':
      return '待机'
    case 'maintenance':
      return '维保中'
    case 'fault':
      return '故障'
    case 'online':
      return '在线'
    case 'offline':
      return '离线'
    default:
      return status
  }
}

function isTempHigh(temp?: number): boolean {
  return temp !== undefined && temp >= ENGINE_TEMP_THRESHOLD
}

function isFuelLow(fuel?: number): boolean {
  return fuel !== undefined && fuel <= FUEL_LEVEL_THRESHOLD
}

function hasAlert(machinery: RealtimeTelemetry): boolean {
  return machinery.status === 'fault' || isTempHigh(machinery.engine_temp) || isFuelLow(machinery.fuel_level)
}

function formatTime(timeStr?: string): string {
  if (!timeStr) return '--'
  try {
    const date = new Date(timeStr)
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  } catch {
    return timeStr
  }
}

interface StatCardProps {
  title: string
  value: number
  icon: React.ReactNode
  color: string
  bgColor: string
}

function StatCard({ title, value, icon, color, bgColor }: StatCardProps): JSX.Element {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', bgColor)}>
        <div className={color}>{icon}</div>
      </div>
      <div>
        <p className="text-sm text-dark-400">{title}</p>
        <p className="text-2xl font-bold text-dark-100 font-mono">{value}</p>
      </div>
    </div>
  )
}

interface MachineryCardProps {
  machinery: RealtimeTelemetry
  viewMode: ViewMode
  onClick: () => void
}

function MachineryCard({ machinery, viewMode, onClick }: MachineryCardProps): JSX.Element {
  const isRunning = machinery.status === 'running' || machinery.is_running === 1
  const isFault = machinery.status === 'fault'
  const hasTempAlert = isTempHigh(machinery.engine_temp)
  const hasFuelAlert = isFuelLow(machinery.fuel_level)
  const hasAlerts = hasAlert(machinery)

  if (viewMode === 'list') {
    return (
      <div
        onClick={onClick}
        className={cn(
          'glass-card p-4 cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover group',
          isFault && 'ring-2 ring-danger-500/50 animate-glow',
          isRunning && !isFault && 'hover:ring-2 hover:ring-primary-500/30'
        )}
      >
        <div className="flex items-center gap-4">
          <div
            className={cn(
              'w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 relative',
              isRunning ? 'bg-primary-500/20' : isFault ? 'bg-danger-500/20' : 'bg-dark-700'
            )}
          >
            <Tractor
              className={cn(
                'w-7 h-7',
                isRunning ? 'text-primary-400' : isFault ? 'text-danger-400' : 'text-dark-400',
                isRunning && 'animate-pulse-slow'
              )}
            />
            {isRunning && (
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary-500 rounded-full animate-ping" />
            )}
            {hasAlerts && !isFault && (
              <span className="absolute -top-1 -right-1">
                <AlertCircle className="w-4 h-4 text-warning-500" />
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <h4 className="font-medium text-dark-100 truncate">{machinery.name}</h4>
              <span className="text-xs text-dark-500 font-mono">{machinery.code}</span>
              <StatusBadge
                type={getStatusType(machinery.status)}
                text={getStatusText(machinery.status)}
                size="sm"
                dot
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-dark-400">
              <span className="px-2 py-0.5 rounded bg-dark-700">{machinery.type}</span>
              {machinery.operator_name && (
                <span>操作员: {machinery.operator_name}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 flex-shrink-0">
            <div className="text-center min-w-[60px]">
              <div className="flex items-center justify-center gap-1 mb-1">
                <Thermometer className={cn('w-4 h-4', hasTempAlert ? 'text-danger-400' : 'text-dark-400')} />
                {hasTempAlert && <AlertTriangle className="w-3 h-3 text-danger-400" />}
              </div>
              <p className={cn('text-sm font-mono font-medium', hasTempAlert ? 'text-danger-400' : 'text-dark-200')}>
                {machinery.engine_temp?.toFixed(0) ?? '--'}°C
              </p>
              <p className="text-xs text-dark-500">水温</p>
            </div>

            <div className="text-center min-w-[60px]">
              <div className="flex items-center justify-center gap-1 mb-1">
                <Fuel className={cn('w-4 h-4', hasFuelAlert ? 'text-danger-400' : 'text-warning-400')} />
                {hasFuelAlert && <AlertTriangle className="w-3 h-3 text-danger-400" />}
              </div>
              <p className={cn('text-sm font-mono font-medium', hasFuelAlert ? 'text-danger-400' : 'text-dark-200')}>
                {machinery.fuel_level?.toFixed(0) ?? '--'}%
              </p>
              <p className="text-xs text-dark-500">油量</p>
            </div>

            <div className="text-center min-w-[60px]">
              <Gauge className="w-4 h-4 text-secondary-400 mx-auto mb-1" />
              <p className="text-sm font-mono font-medium text-dark-200">
                {machinery.rpm?.toFixed(0) ?? '--'}
              </p>
              <p className="text-xs text-dark-500">转速</p>
            </div>

            <div className="text-center min-w-[60px]">
              <Activity className="w-4 h-4 text-primary-400 mx-auto mb-1" />
              <p className="text-sm font-mono font-medium text-dark-200">
                {machinery.speed?.toFixed(1) ?? '--'}
              </p>
              <p className="text-xs text-dark-500">速度</p>
            </div>

            <div className="text-center min-w-[80px]">
              <MapPin className="w-4 h-4 text-soil-400 mx-auto mb-1" />
              <p className="text-xs font-mono text-dark-200">
                {machinery.lat?.toFixed(4) ?? '--'}
              </p>
              <p className="text-xs font-mono text-dark-200">
                {machinery.lng?.toFixed(4) ?? '--'}
              </p>
            </div>

            <div className="text-center min-w-[100px]">
              <Clock className="w-4 h-4 text-dark-400 mx-auto mb-1" />
              <p className="text-xs font-mono text-dark-300">
                {formatTime(machinery.telemetry_time)}
              </p>
              <p className="text-xs text-dark-500">更新时间</p>
            </div>
          </div>

          <ChevronRight className="w-5 h-5 text-dark-500 group-hover:text-primary-400 transition-colors flex-shrink-0" />
        </div>
      </div>
    )
  }

  return (
    <div
      onClick={onClick}
      className={cn(
        'glass-card p-5 cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover group relative overflow-hidden',
        isFault && 'ring-2 ring-danger-500/50',
        isRunning && !isFault && 'hover:ring-2 hover:ring-primary-500/30'
      )}
    >
      {isRunning && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-br from-primary-500/5 to-transparent animate-pulse-slow" />
        </div>
      )}

      {isFault && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-danger-500">
          <div className="h-full bg-danger-400 animate-pulse" />
        </div>
      )}

      <div className="flex items-start justify-between mb-4 relative">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-12 h-12 rounded-xl flex items-center justify-center relative',
              isRunning ? 'bg-primary-500/20' : isFault ? 'bg-danger-500/20' : 'bg-dark-700'
            )}
          >
            <Tractor
              className={cn(
                'w-6 h-6',
                isRunning ? 'text-primary-400' : isFault ? 'text-danger-400' : 'text-dark-400',
                isRunning && 'animate-pulse-slow'
              )}
            />
            {isRunning && (
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary-500 rounded-full animate-ping" />
            )}
          </div>
          <div>
            <h4 className="font-medium text-dark-100">{machinery.name}</h4>
            <p className="text-xs text-dark-500 font-mono">{machinery.code}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasAlerts && (
            <div className="p-1.5 rounded-lg bg-danger-500/20 text-danger-400 animate-pulse">
              <AlertTriangle className="w-4 h-4" />
            </div>
          )}
          <StatusBadge
            type={getStatusType(machinery.status)}
            text={getStatusText(machinery.status)}
            size="sm"
            dot
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className={cn(
          'bg-dark-800/50 rounded-lg p-3',
          hasTempAlert && 'ring-1 ring-danger-500/50 bg-danger-500/10'
        )}>
          <div className="flex items-center justify-between mb-1">
            <Thermometer className={cn('w-4 h-4', hasTempAlert ? 'text-danger-400' : 'text-dark-400')} />
            {hasTempAlert && <AlertTriangle className="w-3 h-3 text-danger-400" />}
          </div>
          <p className={cn('text-lg font-mono font-bold', hasTempAlert ? 'text-danger-400' : 'text-dark-100')}>
            {machinery.engine_temp?.toFixed(0) ?? '--'}
            <span className="text-sm font-normal text-dark-500 ml-1">°C</span>
          </p>
          <p className="text-xs text-dark-500">水温</p>
        </div>

        <div className={cn(
          'bg-dark-800/50 rounded-lg p-3',
          hasFuelAlert && 'ring-1 ring-danger-500/50 bg-danger-500/10'
        )}>
          <div className="flex items-center justify-between mb-1">
            <Fuel className={cn('w-4 h-4', hasFuelAlert ? 'text-danger-400' : 'text-warning-400')} />
            {hasFuelAlert && <AlertTriangle className="w-3 h-3 text-danger-400" />}
          </div>
          <p className={cn('text-lg font-mono font-bold', hasFuelAlert ? 'text-danger-400' : 'text-dark-100')}>
            {machinery.fuel_level?.toFixed(0) ?? '--'}
            <span className="text-sm font-normal text-dark-500 ml-1">%</span>
          </p>
          <p className="text-xs text-dark-500">油量</p>
        </div>

        <div className="bg-dark-800/50 rounded-lg p-3">
          <Gauge className="w-4 h-4 text-secondary-400 mb-1" />
          <p className="text-lg font-mono font-bold text-dark-100">
            {machinery.rpm?.toFixed(0) ?? '--'}
            <span className="text-sm font-normal text-dark-500 ml-1">rpm</span>
          </p>
          <p className="text-xs text-dark-500">转速</p>
        </div>

        <div className="bg-dark-800/50 rounded-lg p-3">
          <Activity className="w-4 h-4 text-primary-400 mb-1" />
          <p className="text-lg font-mono font-bold text-dark-100">
            {machinery.speed?.toFixed(1) ?? '--'}
            <span className="text-sm font-normal text-dark-500 ml-1">km/h</span>
          </p>
          <p className="text-xs text-dark-500">速度</p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-dark-700">
        <div className="flex items-center gap-2 text-xs text-dark-400">
          <MapPin className="w-3.5 h-3.5" />
          <span className="font-mono">
            {machinery.lat?.toFixed(4) ?? '--'}, {machinery.lng?.toFixed(4) ?? '--'}
          </span>
        </div>
        <div className="flex items-center gap-1 text-xs text-dark-400">
          <Clock className="w-3.5 h-3.5" />
          <span className="font-mono">{formatTime(machinery.telemetry_time)}</span>
        </div>
      </div>

      <div className="flex items-center justify-end mt-2 text-sm text-dark-400 group-hover:text-primary-400 transition-colors">
        <span>查看详情</span>
        <ChevronRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
      </div>
    </div>
  )
}

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'online', label: '在线' },
  { value: 'offline', label: '离线' },
  { value: 'running', label: '运行中' },
  { value: 'idle', label: '待机' },
  { value: 'fault', label: '故障' },
]

export default function MachineryMonitor(): JSX.Element {
  const navigate = useNavigate()
  const { isConnected, connect, subscribeAllMachinery, unsubscribeAllMachinery } = useWebSocket()

  const [machineryList, setMachineryList] = useState<RealtimeTelemetry[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [lastUpdateTime, setLastUpdateTime] = useState<string>('')

  const fetchData = useCallback(async (showLoading: boolean = true): Promise<void> => {
    if (showLoading) setLoading(true)
    setRefreshing(true)

    try {
      const response = await getRealtimeTelemetry()
      if (response.success && response.data) {
        setMachineryList(response.data)
        setLastUpdateTime(new Date().toLocaleString('zh-CN'))
      }
    } catch (error) {
      console.error('获取农机实时数据失败:', error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (!isConnected) {
      connect()
    }
    subscribeAllMachinery()

    return () => {
      unsubscribeAllMachinery()
    }
  }, [isConnected, connect, subscribeAllMachinery, unsubscribeAllMachinery])

  useMachineryTelemetryEvent(
    useCallback((telemetry: MachineryTelemetry) => {
      setMachineryList((prev) =>
        prev.map((m) =>
          m.id === telemetry.machinery_id
            ? {
                ...m,
                engine_temp: telemetry.engine_temp,
                fuel_level: telemetry.fuel_level,
                rpm: telemetry.rpm,
                speed: telemetry.speed,
                direction: telemetry.direction,
                lat: telemetry.lat,
                lng: telemetry.lng,
                is_running: telemetry.is_running,
                telemetry_time: telemetry.timestamp,
                status: telemetry.is_running === 1 ? 'running' : m.status === 'offline' ? 'online' : m.status,
              }
            : m
        )
      )
      setLastUpdateTime(new Date().toLocaleString('zh-CN'))
    }, [])
  )

  const stats = useMemo<StatsData>(() => {
    const total = machineryList.length
    const online = machineryList.filter((m) => m.status !== 'offline').length
    const offline = total - online
    const running = machineryList.filter((m) => m.status === 'running' || m.is_running === 1).length
    const idle = machineryList.filter((m) => m.status === 'idle').length
    const fault = machineryList.filter((m) => m.status === 'fault' || hasAlert(m)).length

    return { total, online, offline, running, idle, fault }
  }, [machineryList])

  const filteredMachinery = useMemo(() => {
    return machineryList.filter((m) => {
      switch (statusFilter) {
        case 'online':
          return m.status !== 'offline'
        case 'offline':
          return m.status === 'offline'
        case 'running':
          return m.status === 'running' || m.is_running === 1
        case 'idle':
          return m.status === 'idle'
        case 'fault':
          return m.status === 'fault' || hasAlert(m)
        default:
          return true
      }
    })
  }, [machineryList, statusFilter])

  const handleCardClick = useCallback(
    (id: string) => {
      navigate(`/machinery/${id}`)
    },
    [navigate]
  )

  const handleRefresh = useCallback(() => {
    fetchData(false)
  }, [fetchData])

  return (
    <div className="h-full flex flex-col p-6 overflow-auto">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Monitor className="w-7 h-7 text-primary-400" />
          <h1 className="text-2xl font-bold text-dark-100">农机实时监控</h1>
          <StatusBadge
            type={isConnected ? 'active' : 'inactive'}
            text={isConnected ? '实时连接' : '连接断开'}
            icon={isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            size="sm"
          />
        </div>
        <p className="text-dark-400 text-sm">
          实时监控所有农机的运行状态和遥测数据 · 最后更新: {lastUpdateTime || '--'}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        <StatCard
          title="农机总数"
          value={stats.total}
          icon={<Tractor className="w-6 h-6" />}
          color="text-primary-400"
          bgColor="bg-primary-500/20"
        />
        <StatCard
          title="在线"
          value={stats.online}
          icon={<Wifi className="w-6 h-6" />}
          color="text-success-400"
          bgColor="bg-primary-500/20"
        />
        <StatCard
          title="离线"
          value={stats.offline}
          icon={<WifiOff className="w-6 h-6" />}
          color="text-dark-400"
          bgColor="bg-dark-700"
        />
        <StatCard
          title="运行中"
          value={stats.running}
          icon={<PlayCircle className="w-6 h-6" />}
          color="text-primary-400"
          bgColor="bg-primary-500/20"
        />
        <StatCard
          title="待机"
          value={stats.idle}
          icon={<PauseCircle className="w-6 h-6" />}
          color="text-warning-400"
          bgColor="bg-warning-500/20"
        />
        <StatCard
          title="故障告警"
          value={stats.fault}
          icon={<AlertTriangle className="w-6 h-6" />}
          color="text-danger-400"
          bgColor="bg-danger-500/20"
        />
      </div>

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-dark-800 rounded-lg p-1">
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                'p-2 rounded-md transition-all duration-200',
                viewMode === 'grid'
                  ? 'bg-primary-600 text-white'
                  : 'text-dark-400 hover:text-white hover:bg-dark-700'
              )}
              title="网格视图"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'p-2 rounded-md transition-all duration-200',
                viewMode === 'list'
                  ? 'bg-primary-600 text-white'
                  : 'text-dark-400 hover:text-white hover:bg-dark-700'
              )}
              title="列表视图"
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-dark-400" />
            <div className="flex items-center gap-1 bg-dark-800 rounded-lg p-1">
              {FILTER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setStatusFilter(option.value)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-sm transition-all duration-200',
                    statusFilter === option.value
                      ? 'bg-primary-600 text-white'
                      : 'text-dark-400 hover:text-white hover:bg-dark-700'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-dark-400">
            共 {filteredMachinery.length} 台农机
          </span>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 rounded-lg bg-dark-800 hover:bg-dark-700 text-dark-300 hover:text-white transition-all duration-200 disabled:opacity-50"
            title="刷新数据"
          >
            <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {loading && machineryList.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-dark-400">正在加载农机数据...</p>
            </div>
          </div>
        ) : filteredMachinery.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <Tractor className="w-16 h-16 text-dark-600 mx-auto mb-4" />
              <p className="text-dark-400 text-lg">暂无符合条件的农机</p>
              <p className="text-dark-500 text-sm mt-1">请尝试调整筛选条件</p>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in">
            {filteredMachinery.map((machinery) => (
              <MachineryCard
                key={machinery.id}
                machinery={machinery}
                viewMode="grid"
                onClick={() => handleCardClick(machinery.id)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3 animate-fade-in">
            {filteredMachinery.map((machinery) => (
              <MachineryCard
                key={machinery.id}
                machinery={machinery}
                viewMode="list"
                onClick={() => handleCardClick(machinery.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
