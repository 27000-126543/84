import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  useParams,
  useNavigate,
} from 'react-router-dom'
import {
  Edit,
  Trash2,
  Wrench,
  MapPin,
  Calendar,
  Gauge,
  Thermometer,
  Gauge as Speedometer,
  Navigation,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Clock,
  User,
  Settings,
  Activity,
  History,
  Fuel,
  RotateCcw,
  Plus,
  X,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { cn } from '../../lib/utils'
import Breadcrumb from '../../components/Breadcrumb'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import {
  getMachineryDetail,
  getMachineryTelemetry,
  getMachineryMaintenance,
  createMaintenanceOrder,
  deleteMachinery,
  getMaintenanceTeams,
} from '../../services/api'
import {
  useMachineryTelemetryEvent,
  useWebSocket,
} from '../../services/websocket'
import type {
  Machinery,
  MachineryTelemetry,
  MaintenanceOrder,
  MaintenanceTeam,
} from '../../types'

function MachineryDetailSkeleton(): JSX.Element {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-4 w-48 bg-dark-700 rounded" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-24 bg-dark-700 rounded-lg" />
          <div className="h-10 w-24 bg-dark-700 rounded-lg" />
          <div className="h-10 w-32 bg-dark-700 rounded-lg" />
        </div>
      </div>

      <div className="h-10 w-80 bg-dark-700 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-6" />
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-4 w-16 bg-dark-700 rounded" />
                  <div className="h-5 w-32 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-32 bg-dark-700 rounded mb-4" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-4 w-12 bg-dark-700 rounded" />
                  <div className="h-8 w-20 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-32 bg-dark-700 rounded mb-4" />
            <div className="h-64 bg-dark-700 rounded-lg" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="h-48 bg-dark-700 rounded-lg" />
            <div className="mt-4 space-y-2">
              <div className="h-4 w-full bg-dark-700 rounded" />
              <div className="h-4 w-3/4 bg-dark-700 rounded" />
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex justify-between">
                  <div className="h-4 w-20 bg-dark-700 rounded" />
                  <div className="h-4 w-16 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex justify-between">
                    <div className="h-4 w-24 bg-dark-700 rounded" />
                    <div className="h-4 w-12 bg-dark-700 rounded" />
                  </div>
                  <div className="h-3 w-full bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function StatusCard({ machinery }: { machinery: Machinery }): JSX.Element {
  const statusItems = useMemo(() => [
    {
      label: '当前状态',
      value: machinery.status,
      icon: <Activity className="w-4 h-4" />,
    },
    {
      label: '运行时长',
      value: `${machinery.running_hours} 小时`,
      icon: <Clock className="w-4 h-4" />,
    },
    {
      label: '上次维保',
      value: `${machinery.last_maintenance_hours} 小时`,
      icon: <CheckCircle className="w-4 h-4" />,
    },
    {
      label: '下次维保',
      value: machinery.next_maintenance_hours ? `${machinery.next_maintenance_hours} 小时` : '--',
      icon: <Wrench className="w-4 h-4" />,
    },
    {
      label: '维保间隔',
      value: `${machinery.maintenance_interval} 小时`,
      icon: <RotateCcw className="w-4 h-4" />,
    },
  ], [machinery])

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'running':
        return 'text-primary-400'
      case 'idle':
        return 'text-secondary-400'
      case 'maintenance':
        return 'text-warning-400'
      case 'error':
        return 'text-danger-400'
      default:
        return 'text-dark-400'
    }
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-6">
        <Settings className="w-5 h-5 text-primary-400" />
        <h3 className="text-lg font-semibold">运行状态</h3>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {statusItems.map((item, index) => (
          <div
            key={index}
            className="bg-dark-800/50 rounded-lg p-4 text-center"
          >
            <div className="flex items-center justify-center gap-1 text-dark-400 text-sm mb-2">
              {item.icon}
              <span>{item.label}</span>
            </div>
            <p
              className={cn(
                'font-semibold text-lg',
                index === 0 ? getStatusColor(item.value) : 'text-white'
              )}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function TelemetryChart({
  data,
  title,
  dataKey,
  color,
  unit,
  icon,
}: {
  data: MachineryTelemetry[]
  title: string
  dataKey: keyof MachineryTelemetry
  color: string
  unit: string
  icon: React.ReactNode
}): JSX.Element {
  const chartData = useMemo(() => {
    return data
      .slice()
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .map((item) => ({
        time: new Date(item.timestamp).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        value: item[dataKey] ?? 0,
      }))
  }, [data, dataKey])

  const latestValue = useMemo(() => {
    if (data.length === 0) return null
    const latest = data.reduce((latest, item) =>
      new Date(item.timestamp) > new Date(latest.timestamp) ? item : latest
    )
    return latest[dataKey]
  }, [data, dataKey])

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className={cn('w-5 h-5', color)}>{icon}</span>
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
        {latestValue !== null && (
          <div className="flex items-center gap-1">
            <span className="text-2xl font-mono font-bold text-white">
              {latestValue}
            </span>
            <span className="text-sm text-dark-400">{unit}</span>
          </div>
        )}
      </div>

      {chartData.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-dark-400">
          暂无数据
        </div>
      ) : (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis
                dataKey="time"
                stroke="#6b7280"
                fontSize={10}
                tick={{ fill: '#6b7280' }}
              />
              <YAxis
                stroke="#6b7280"
                fontSize={10}
                tick={{ fill: '#6b7280' }}
                width={40}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1f2937',
                  border: '1px solid #374151',
                  borderRadius: '8px',
                  color: '#e5e7eb',
                }}
                labelStyle={{ color: '#9ca3af' }}
                formatter={(value: number) => [`${value} ${unit}`, title]}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke={color.startsWith('text-') ? '' : color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

function LocationCard({ machinery }: { machinery: Machinery }): JSX.Element {
  const mapUrl = useMemo(() => {
    if (machinery.current_lat === undefined || machinery.current_lng === undefined) return null
    return `https://picsum.photos/seed/machinery-${machinery.id}/600/400`
  }, [machinery])

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <MapPin className="w-5 h-5 text-danger-400" />
        <h3 className="text-lg font-semibold">位置信息</h3>
      </div>

      {machinery.current_lat !== undefined && machinery.current_lng !== undefined ? (
        <>
          <div className="relative h-48 rounded-lg overflow-hidden bg-dark-700">
            {mapUrl ? (
              <img
                src={mapUrl}
                alt={`${machinery.name}位置地图`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <MapPin className="w-12 h-12 text-dark-500" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-dark-900/60 to-transparent pointer-events-none" />
            <div className="absolute bottom-3 left-3 right-3">
              <div className="flex items-center gap-2 text-white text-sm">
                <Navigation className="w-4 h-4" />
                <span>{machinery.name}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-dark-400">纬度 (Latitude)</span>
              <span className="font-mono">{machinery.current_lat.toFixed(6)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-dark-400">经度 (Longitude)</span>
              <span className="font-mono">{machinery.current_lng.toFixed(6)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-dark-400">当前地块</span>
              <span className="font-medium">{machinery.current_field_id || '无'}</span>
            </div>
          </div>
        </>
      ) : (
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <MapPin className="w-12 h-12 mb-2" />
          <span>暂无位置信息</span>
        </div>
      )}
    </div>
  )
}

function OperatorCard({ machinery }: { machinery: Machinery }): JSX.Element {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <User className="w-5 h-5 text-secondary-400" />
        <h3 className="text-lg font-semibold">操作员信息</h3>
      </div>

      {machinery.operator_name ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary-500/20 flex items-center justify-center">
              <User className="w-6 h-6 text-primary-400" />
            </div>
            <div>
              <p className="font-medium">{machinery.operator_name}</p>
              <p className="text-sm text-dark-400">ID: {machinery.operator_id}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center text-dark-400 py-4">
          <User className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <span>暂无操作员</span>
        </div>
      )}
    </div>
  )
}

function BasicInfoTab({ machinery }: { machinery: Machinery }): JSX.Element {
  const infoItems = useMemo(() => [
    {
      label: '农机编号',
      value: machinery.code,
      icon: <Gauge className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '农机名称',
      value: machinery.name,
      icon: <Settings className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '农机类型',
      value: machinery.type,
      icon: <Activity className="w-4 h-4 text-success-400" />,
    },
    {
      label: '型号',
      value: machinery.model || '--',
      icon: <Gauge className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '生产厂家',
      value: machinery.manufacturer || '--',
      icon: <Settings className="w-4 h-4 text-warning-400" />,
    },
    {
      label: '购买日期',
      value: machinery.purchase_date || '--',
      icon: <Calendar className="w-4 h-4 text-danger-400" />,
    },
  ], [machinery])

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <Gauge className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">基本信息</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {infoItems.map((item, index) => (
            <div key={index} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
                {item.icon}
              </div>
              <div>
                <p className="text-sm text-dark-400">{item.label}</p>
                <p className="text-base font-medium mt-0.5">{item.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <StatusCard machinery={machinery} />
    </div>
  )
}

function RealtimeDataTab({
  telemetry,
}: {
  telemetry: MachineryTelemetry[]
}): JSX.Element {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <TelemetryChart
          data={telemetry}
          title="水温"
          dataKey="engine_temp"
          color="text-danger-400"
          unit="°C"
          icon={<Thermometer />}
        />
        <TelemetryChart
          data={telemetry}
          title="油量"
          dataKey="fuel_level"
          color="text-warning-400"
          unit="%"
          icon={<Fuel />}
        />
        <TelemetryChart
          data={telemetry}
          title="转速"
          dataKey="rpm"
          color="text-primary-400"
          unit="RPM"
          icon={<Gauge />}
        />
        <TelemetryChart
          data={telemetry}
          title="速度"
          dataKey="speed"
          color="text-secondary-400"
          unit="km/h"
          icon={<Speedometer />}
        />
      </div>

      {telemetry.length > 0 && (
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">最新遥测数据</h3>
            </div>
            <span className="text-xs text-dark-400">
              共 {telemetry.length} 条记录
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-dark-400 border-b border-dark-700">
                  <th className="text-left py-3 px-4">时间</th>
                  <th className="text-left py-3 px-4">水温(°C)</th>
                  <th className="text-left py-3 px-4">油量(%)</th>
                  <th className="text-left py-3 px-4">转速(RPM)</th>
                  <th className="text-left py-3 px-4">速度(km/h)</th>
                  <th className="text-left py-3 px-4">状态</th>
                </tr>
              </thead>
              <tbody>
                {telemetry
                  .slice()
                  .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                  .slice(0, 10)
                  .map((item) => (
                    <tr key={item.id} className="border-b border-dark-800">
                      <td className="py-3 px-4 font-mono text-xs">
                        {new Date(item.timestamp).toLocaleString('zh-CN')}
                      </td>
                      <td className="py-3 px-4">{item.engine_temp ?? '--'}</td>
                      <td className="py-3 px-4">{item.fuel_level ?? '--'}</td>
                      <td className="py-3 px-4">{item.rpm ?? '--'}</td>
                      <td className="py-3 px-4">{item.speed ?? '--'}</td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          type={item.is_running ? 'success' : 'inactive'}
                          text={item.is_running ? '运行中' : '已停止'}
                          size="sm"
                          dot
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function MaintenanceHistoryTab({
  maintenance,
}: {
  maintenance: MaintenanceOrder[]
}): JSX.Element {
  const getPriorityColor = (priority: string): 'success' | 'warning' | 'danger' | 'info' => {
    switch (priority) {
      case 'high':
        return 'danger'
      case 'medium':
        return 'warning'
      case 'low':
        return 'info'
      default:
        return 'info'
    }
  }

  const getPriorityText = (priority: string): string => {
    switch (priority) {
      case 'high':
        return '高'
      case 'medium':
        return '中'
      case 'low':
        return '低'
      default:
        return priority
    }
  }

  const getStatusColor = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'inactive' => {
    switch (status) {
      case 'completed':
        return 'success'
      case 'in_progress':
        return 'warning'
      case 'pending':
        return 'pending'
      case 'cancelled':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'completed':
        return '已完成'
      case 'in_progress':
        return '进行中'
      case 'pending':
        return '待处理'
      case 'cancelled':
        return '已取消'
      default:
        return status
    }
  }

  if (maintenance.length === 0) {
    return (
      <div className="glass-card p-12 text-center">
        <History className="w-16 h-16 text-dark-500 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">暂无维保记录</h3>
        <p className="text-dark-400">该农机还没有维保历史记录</p>
      </div>
    )
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">维保历史记录</h3>
        </div>
        <span className="text-sm text-dark-400">
          共 {maintenance.length} 条记录
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-dark-400 border-b border-dark-700">
              <th className="text-left py-3 px-4">工单编号</th>
              <th className="text-left py-3 px-4">类型</th>
              <th className="text-left py-3 px-4">优先级</th>
              <th className="text-left py-3 px-4">状态</th>
              <th className="text-left py-3 px-4">触发方式</th>
              <th className="text-left py-3 px-4">维保班组</th>
              <th className="text-left py-3 px-4">创建时间</th>
              <th className="text-left py-3 px-4">完成时间</th>
              <th className="text-left py-3 px-4">费用</th>
            </tr>
          </thead>
          <tbody>
            {maintenance
              .slice()
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
              .map((item) => (
                <tr key={item.id} className="border-b border-dark-800 hover:bg-dark-800/30">
                  <td className="py-3 px-4 font-mono text-xs">{item.id}</td>
                  <td className="py-3 px-4">{item.type}</td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      type={getPriorityColor(item.priority)}
                      text={getPriorityText(item.priority)}
                      size="sm"
                      dot
                    />
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      type={getStatusColor(item.status)}
                      text={getStatusText(item.status)}
                      size="sm"
                    />
                  </td>
                  <td className="py-3 px-4">{item.triggered_by}</td>
                  <td className="py-3 px-4">{item.assignee_team_name || '--'}</td>
                  <td className="py-3 px-4 text-xs text-dark-400">
                    {new Date(item.created_at).toLocaleString('zh-CN')}
                  </td>
                  <td className="py-3 px-4 text-xs text-dark-400">
                    {item.completed_at
                      ? new Date(item.completed_at).toLocaleString('zh-CN')
                      : '--'}
                  </td>
                  <td className="py-3 px-4 font-mono">
                    {item.cost ? `¥${item.cost.toFixed(2)}` : '--'}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

interface CreateMaintenanceModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: {
    type: string
    priority: string
    description: string
    assignee_team_id?: string
  }) => Promise<void>
  teams: MaintenanceTeam[]
  submitting: boolean
}

function CreateMaintenanceModal({
  isOpen,
  onClose,
  onSubmit,
  teams,
  submitting,
}: CreateMaintenanceModalProps): JSX.Element {
  const [type, setType] = useState('routine')
  const [priority, setPriority] = useState('medium')
  const [description, setDescription] = useState('')
  const [assigneeTeamId, setAssigneeTeamId] = useState('')

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    await onSubmit({
      type,
      priority,
      description,
      assignee_team_id: assigneeTeamId || undefined,
    })
    setType('routine')
    setPriority('medium')
    setDescription('')
    setAssigneeTeamId('')
  }

  return (
    <Modal open={isOpen} onClose={onClose} title="创建维保工单">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-dark-300 mb-1">
            维保类型 <span className="text-danger-400">*</span>
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
            required
          >
            <option value="routine">常规维保</option>
            <option value="repair">故障维修</option>
            <option value="inspection">定期检查</option>
            <option value="overhaul">大修</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-dark-300 mb-1">
            优先级 <span className="text-danger-400">*</span>
          </label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
            required
          >
            <option value="low">低</option>
            <option value="medium">中</option>
            <option value="high">高</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-dark-300 mb-1">
            维保班组
          </label>
          <select
            value={assigneeTeamId}
            onChange={(e) => setAssigneeTeamId(e.target.value)}
            className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
          >
            <option value="">请选择班组</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-dark-300 mb-1">
            问题描述
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="请详细描述需要维保的内容..."
            className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-white placeholder:text-dark-500 focus:outline-none focus:border-primary-500 resize-none"
          />
        </div>

        <div className="flex gap-3 justify-end pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center gap-2"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                创建中...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                创建工单
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default function MachineryDetail(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { subscribeMachinery, unsubscribeMachinery } = useWebSocket()

  const [loading, setLoading] = useState(true)
  const [machinery, setMachinery] = useState<Machinery | null>(null)
  const [telemetry, setTelemetry] = useState<MachineryTelemetry[]>([])
  const [maintenance, setMaintenance] = useState<MaintenanceOrder[]>([])
  const [maintenanceTeams, setMaintenanceTeams] = useState<MaintenanceTeam[]>([])
  const [activeTab, setActiveTab] = useState<'basic' | 'realtime' | 'maintenance'>('basic')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showCreateMaintenance, setShowCreateMaintenance] = useState(false)
  const [creatingMaintenance, setCreatingMaintenance] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const telemetryRef = useRef<MachineryTelemetry[]>([])

  const fetchData = useCallback(async (machineryId: string): Promise<void> => {
    setLoading(true)
    setError(null)

    try {
      const [machineryRes, telemetryRes, maintenanceRes, teamsRes] = await Promise.all([
        getMachineryDetail(machineryId),
        getMachineryTelemetry(machineryId, { pageSize: 100 }),
        getMachineryMaintenance(machineryId),
        getMaintenanceTeams(),
      ])

      if (machineryRes.success && machineryRes.data) {
        setMachinery(machineryRes.data)
      } else {
        setError(machineryRes.error || '获取农机信息失败')
      }

      if (telemetryRes.success && telemetryRes.data) {
        setTelemetry(telemetryRes.data)
        telemetryRef.current = telemetryRes.data
      }

      if (maintenanceRes.success && maintenanceRes.data) {
        setMaintenance(maintenanceRes.data)
      }

      if (teamsRes.success && teamsRes.data) {
        setMaintenanceTeams(teamsRes.data)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载数据失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (id) {
      fetchData(id)
      subscribeMachinery(id)
    }

    return () => {
      if (id) {
        unsubscribeMachinery(id)
      }
    }
  }, [id, fetchData, subscribeMachinery, unsubscribeMachinery])

  const handleTelemetryUpdate = useCallback((data: MachineryTelemetry): void => {
    if (!id || data.machinery_id !== id) return

    setTelemetry((prev) => {
      const newData = [...prev, data].slice(-100)
      telemetryRef.current = newData
      return newData
    })
  }, [id])

  useMachineryTelemetryEvent(handleTelemetryUpdate)

  const handleEdit = useCallback((): void => {
    if (id) {
      navigate(`/machinery/new?id=${id}`)
    }
  }, [id, navigate])

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!id) return

    try {
      const res = await deleteMachinery(id)
      if (res.success) {
        navigate('/machinery/list')
      } else {
        setError(res.error || '删除失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setShowDeleteConfirm(false)
    }
  }, [id, navigate])

  const handleCreateMaintenance = useCallback(
    async (data: {
      type: string
      priority: string
      description: string
      assignee_team_id?: string
    }): Promise<void> => {
      if (!id) return

      setCreatingMaintenance(true)
      try {
        const team = maintenanceTeams.find((t) => t.id === data.assignee_team_id)
        const res = await createMaintenanceOrder(id, {
          type: data.type,
          priority: data.priority,
          description: data.description,
          assignee_team_id: data.assignee_team_id,
          assignee_team_name: team?.name,
        })

        if (res.success && res.data) {
          setMaintenance((prev) => [res.data!, ...prev])
          setShowCreateMaintenance(false)
          setError(null)
        } else {
          setError(res.error || '创建维保工单失败')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '创建维保工单失败')
      } finally {
        setCreatingMaintenance(false)
      }
    },
    [id, maintenanceTeams]
  )

  const handleBack = useCallback((): void => {
    navigate('/machinery/list')
  }, [navigate])

  const getStatusBadgeType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'inactive' => {
    switch (status) {
      case 'running':
        return 'success'
      case 'idle':
        return 'info'
      case 'maintenance':
        return 'warning'
      case 'error':
        return 'danger'
      case 'inactive':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'running':
        return '运行中'
      case 'idle':
        return '空闲'
      case 'maintenance':
        return '维保中'
      case 'error':
        return '故障'
      case 'inactive':
        return '已停用'
      default:
        return status
    }
  }

  const tabs = useMemo(() => [
    { key: 'basic' as const, label: '基本信息', icon: <Gauge className="w-4 h-4" /> },
    { key: 'realtime' as const, label: '实时数据', icon: <Activity className="w-4 h-4" />, count: telemetry.length },
    { key: 'maintenance' as const, label: '维保历史', icon: <History className="w-4 h-4" />, count: maintenance.length },
  ], [telemetry.length, maintenance.length])

  if (loading) {
    return (
      <div className="h-full p-6 overflow-auto">
        <Breadcrumb className="mb-6" />
        <MachineryDetailSkeleton />
      </div>
    )
  }

  if (error && !machinery) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <AlertTriangle className="w-16 h-16 text-danger-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">加载失败</h2>
        <p className="text-dark-400 mb-4">{error}</p>
        <button
          onClick={() => id && fetchData(id)}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          重新加载
        </button>
      </div>
    )
  }

  if (!machinery) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <Gauge className="w-16 h-16 text-dark-500 mb-4" />
        <h2 className="text-xl font-semibold mb-2">农机不存在</h2>
        <button
          onClick={handleBack}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          返回列表
        </button>
      </div>
    )
  }

  return (
    <div className="h-full p-6 overflow-auto">
      <Breadcrumb className="mb-6" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <button
            onClick={handleBack}
            className="flex items-center gap-1 text-sm text-dark-400 hover:text-primary-400 transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回列表</span>
          </button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{machinery.name}</h1>
            <StatusBadge
              type={getStatusBadgeType(machinery.status)}
              text={getStatusText(machinery.status)}
              size="md"
            />
          </div>
          <p className="text-dark-400 mt-1">农机编号：{machinery.code}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleEdit}
            className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
          >
            <Edit className="w-4 h-4" />
            <span>编辑</span>
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-danger-600/20 hover:bg-danger-600/30 text-danger-400 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>删除</span>
          </button>
          <button
            onClick={() => setShowCreateMaintenance(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
          >
            <Wrench className="w-4 h-4" />
            <span>创建维保工单</span>
          </button>
        </div>
      </div>

      <div className="flex gap-1 mb-6 bg-dark-800/50 p-1 rounded-lg w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200',
              activeTab === tab.key
                ? 'bg-primary-600 text-white'
                : 'text-dark-400 hover:text-white hover:bg-dark-700'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span className="px-1.5 py-0.5 text-xs bg-dark-700 rounded-full">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {activeTab === 'basic' && <BasicInfoTab machinery={machinery} />}
          {activeTab === 'realtime' && <RealtimeDataTab telemetry={telemetry} />}
          {activeTab === 'maintenance' && <MaintenanceHistoryTab maintenance={maintenance} />}
        </div>

        <div className="space-y-6">
          <LocationCard machinery={machinery} />
          <OperatorCard machinery={machinery} />

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Gauge className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">设备概览</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">设备类型</span>
                <span className="font-medium">{machinery.type}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">设备型号</span>
                <span className="font-medium">{machinery.model || '--'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">运行时长</span>
                <span className="font-medium">{machinery.running_hours} 小时</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">遥测数据</span>
                <span className="font-medium">{telemetry.length} 条</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">维保记录</span>
                <span className="font-medium">{maintenance.length} 条</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-950/80 backdrop-blur-sm">
          <div className="glass-card p-6 w-full max-w-md mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-danger-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-danger-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">确认删除</h3>
                <p className="text-sm text-dark-400">此操作不可恢复</p>
              </div>
            </div>

            <p className="text-dark-300 mb-6">
              您确定要删除农机 <span className="font-semibold text-white">{machinery.name}</span> 吗？
              删除后相关数据将永久丢失。
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-danger-600 hover:bg-danger-500 text-white rounded-lg transition-colors"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateMaintenanceModal
        isOpen={showCreateMaintenance}
        onClose={() => setShowCreateMaintenance(false)}
        onSubmit={handleCreateMaintenance}
        teams={maintenanceTeams}
        submitting={creatingMaintenance}
      />

      {error && (
        <div className="fixed bottom-6 right-6 z-50 bg-danger-600 text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 animate-fade-in">
          <AlertTriangle className="w-5 h-5" />
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-2 hover:text-dark-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  )
}
