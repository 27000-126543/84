import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import {
  LayoutGrid, Play, Pause, Wrench, Clock, Gauge,
  CheckCircle2, AlertTriangle, TrendingUp, DollarSign,
  Calendar, Filter, ChevronDown, RefreshCw, Search,
  Cpu, Settings, Wrench as WrenchIcon,
  ChevronUp, ChevronDown as ChevronDownIcon
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import { getEquipmentStats } from '../../services/api'
import type { Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import type { StatsQueryParams } from '../../services/api'

interface KpiCardData {
  title: string
  value: string | number
  unit?: string
  change?: number
  icon: React.ReactNode
  color: string
}

interface EquipmentStatItem {
  equipment_id: string
  equipment_name: string
  equipment_type: string
  equipment_status?: string
  total_running_hours: number
  total_maintenance_count: number
  total_failure_count: number
  utilization_rate: number
  availability_rate: number
  mean_time_between_failures: number
  maintenance_cost: number
  by_month: Array<{
    month: string
    running_hours: number
    maintenance_count: number
    failure_count: number
  }>
  maintenance_records: Array<{
    date: string
    type: string
    cost: number
    duration: number
  }>
}

interface UtilizationData {
  name: string
  utilization: number
}

interface RunningHoursData {
  name: string
  hours: number
}

interface MaintenanceCostTrend {
  date: string
  cost: number
}

interface FailureDistribution {
  name: string
  value: number
  color: string
}

interface EquipmentTableRow extends Record<string, unknown> {
  equipment_id: string
  equipment_name: string
  equipment_type: string
  equipment_status?: string
  total_running_hours: number
  total_maintenance_count: number
  total_failure_count: number
  utilization_rate: number
  availability_rate: number
  mean_time_between_failures: number
  maintenance_cost: number
  by_month: Array<{
    month: string
    running_hours: number
    maintenance_count: number
    failure_count: number
  }>
  maintenance_records: Array<{
    date: string
    type: string
    cost: number
    duration: number
  }>
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type EquipmentType = 'washer' | 'cutter' | 'packer' | 'sterilizer' | 'conveyor' | 'all'
type EquipmentStatus = 'running' | 'standby' | 'maintenance' | 'all'

const EQUIPMENT_TYPE_MAP: Record<EquipmentType, string> = {
  all: '全部类型',
  washer: '清洗机',
  cutter: '切割机',
  packer: '包装机',
  sterilizer: '杀菌机',
  conveyor: '输送机'
}

const EQUIPMENT_STATUS_MAP: Record<EquipmentStatus, string> = {
  all: '全部状态',
  running: '运行中',
  standby: '待机',
  maintenance: '维修中'
}

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']

function getDateRange(range: TimeRange): { start_date: string; end_date: string } {
  const end = new Date()
  const start = new Date()

  switch (range) {
    case '7d':
      start.setDate(start.getDate() - 7)
      break
    case '30d':
      start.setDate(start.getDate() - 30)
      break
    case '90d':
      start.setDate(start.getDate() - 90)
      break
    case 'year':
      start.setFullYear(start.getFullYear() - 1)
      break
    case 'custom':
    default:
      break
  }

  return {
    start_date: start.toISOString().split('T')[0],
    end_date: end.toISOString().split('T')[0]
  }
}

function getUtilizationColor(rate: number): string {
  if (rate >= 80) return '#10B981'
  if (rate >= 60) return '#F59E0B'
  return '#EF4444'
}

function SkeletonCard(): React.ReactElement {
  return (
    <div className="glass-card p-5 animate-pulse">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="h-4 bg-dark-700 rounded w-24 mb-3" />
          <div className="h-8 bg-dark-700 rounded w-32 mb-2" />
          <div className="h-3 bg-dark-700 rounded w-20" />
        </div>
        <div className="w-12 h-12 bg-dark-700 rounded-lg" />
      </div>
    </div>
  )
}

function SkeletonChart(): React.ReactElement {
  return (
    <div className="glass-card p-5 animate-pulse">
      <div className="h-5 bg-dark-700 rounded w-32 mb-4" />
      <div className="h-64 bg-dark-700/50 rounded-lg" />
    </div>
  )
}

function KpiCard({ data }: { data: KpiCardData }): React.ReactElement {
  const isPositive = (data.change ?? 0) >= 0

  return (
    <div className="glass-card p-5 hover:shadow-card-hover transition-all duration-300 hover:-translate-y-0.5 group">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm text-dark-400 mb-1 group-hover:text-dark-300 transition-colors">
            {data.title}
          </p>
          <p className="text-2xl font-bold text-dark-100 mb-1.5">
            {data.value}
            {data.unit && <span className="text-sm font-normal text-dark-400 ml-1">{data.unit}</span>}
          </p>
          {data.change !== undefined && (
            <div className={cn(
              'flex items-center gap-1 text-xs font-medium',
              isPositive ? 'text-primary-400' : 'text-danger-400'
            )}>
              <TrendingUp className={cn('w-3 h-3', !isPositive && 'rotate-180')} />
              <span>{isPositive ? '+' : ''}{data.change.toFixed(1)}%</span>
              <span className="text-dark-500 ml-1">较上期</span>
            </div>
          )}
        </div>
        <div className={cn(
          'w-12 h-12 rounded-lg flex items-center justify-center transition-all duration-300',
          data.color
        )}>
          {data.icon}
        </div>
      </div>
    </div>
  )
}

function ProgressBar({ value, max = 100 }: { value: number; max?: number }): React.ReactElement {
  const percentage = Math.min((value / max) * 100, 100)
  const color = getUtilizationColor(percentage)

  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-2 bg-dark-700 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${percentage}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-sm font-medium min-w-[45px] text-right" style={{ color }}>
        {percentage.toFixed(1)}%
      </span>
    </div>
  )
}

export default function EquipmentStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [equipmentType, setEquipmentType] = useState<EquipmentType>('all')
  const [equipmentStatus, setEquipmentStatus] = useState<EquipmentStatus>('all')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showTypeFilter, setShowTypeFilter] = useState(false)
  const [showStatusFilter, setShowStatusFilter] = useState(false)
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null)

  const [equipmentData, setEquipmentData] = useState<EquipmentStatItem[]>([])
  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [utilizationData, setUtilizationData] = useState<UtilizationData[]>([])
  const [runningHoursData, setRunningHoursData] = useState<RunningHoursData[]>([])
  const [maintenanceCostTrend, setMaintenanceCostTrend] = useState<MaintenanceCostTrend[]>([])
  const [failureDistribution, setFailureDistribution] = useState<FailureDistribution[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range
    }
  }, [timeRange, customStartDate, customEndDate])

  const filteredData = useMemo((): EquipmentTableRow[] => {
    return equipmentData
      .filter((item): item is EquipmentStatItem => {
        if (equipmentType !== 'all' && item.equipment_type !== EQUIPMENT_TYPE_MAP[equipmentType]) {
          return false
        }
        if (equipmentStatus !== 'all' && (item as EquipmentStatItem).equipment_status !== equipmentStatus) {
          return false
        }
        if (searchKeyword && !item.equipment_name.toLowerCase().includes(searchKeyword.toLowerCase())) {
          return false
        }
        return true
      })
      .map(item => ({
        equipment_id: item.equipment_id,
        equipment_name: item.equipment_name,
        equipment_type: item.equipment_type,
        equipment_status: item.equipment_status,
        total_running_hours: item.total_running_hours,
        total_maintenance_count: item.total_maintenance_count,
        total_failure_count: item.total_failure_count,
        utilization_rate: item.utilization_rate,
        availability_rate: item.availability_rate,
        mean_time_between_failures: item.mean_time_between_failures,
        maintenance_cost: item.maintenance_cost,
        by_month: item.by_month,
        maintenance_records: item.maintenance_records
      }))
  }, [equipmentData, equipmentType, equipmentStatus, searchKeyword])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getEquipmentStats(queryParams)

      if (res.success && res.data) {
        const data = res.data
        setEquipmentData(data)

        const totalEquipment = data.length
        const runningEquipment = data.filter(d => (d as EquipmentStatItem).equipment_status === 'running').length
        const standbyEquipment = data.filter(d => (d as EquipmentStatItem).equipment_status === 'standby').length
        const maintenanceEquipment = data.filter(d => (d as EquipmentStatItem).equipment_status === 'maintenance').length

        const totalRunningHours = data.reduce((sum, d) => sum + d.total_running_hours, 0)
        const avgUtilization = data.length > 0
          ? data.reduce((sum, d) => sum + d.utilization_rate, 0) / data.length
          : 0
        const avgAvailability = data.length > 0
          ? data.reduce((sum, d) => sum + d.availability_rate, 0) / data.length
          : 0

        const totalMaintenanceCount = data.reduce((sum, d) => sum + d.total_maintenance_count, 0)
        const totalFailureCount = data.reduce((sum, d) => sum + d.total_failure_count, 0)
        const avgMTBF = data.length > 0
          ? data.reduce((sum, d) => sum + d.mean_time_between_failures, 0) / data.length
          : 0
        const totalMaintenanceCost = data.reduce((sum, d) => sum + d.maintenance_cost, 0)

        setKpiData([
          {
            title: '设备总数',
            value: formatNumber(totalEquipment),
            unit: '台',
            change: 3.5,
            icon: <LayoutGrid className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '运行中设备',
            value: formatNumber(runningEquipment),
            unit: '台',
            change: 5.2,
            icon: <Play className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '待机设备',
            value: formatNumber(standbyEquipment),
            unit: '台',
            change: -2.1,
            icon: <Pause className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '维修中设备',
            value: formatNumber(maintenanceEquipment),
            unit: '台',
            change: 0,
            icon: <Wrench className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '总运行工时',
            value: formatNumber(totalRunningHours),
            unit: '小时',
            change: 8.7,
            icon: <Clock className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '平均利用率',
            value: formatPercentage(avgUtilization),
            change: 4.3,
            icon: <Gauge className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均可用率',
            value: formatPercentage(avgAvailability),
            change: 2.8,
            icon: <CheckCircle2 className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总维护次数',
            value: formatNumber(totalMaintenanceCount),
            unit: '次',
            change: -5.4,
            icon: <Settings className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '总故障次数',
            value: formatNumber(totalFailureCount),
            unit: '次',
            change: -12.3,
            icon: <AlertTriangle className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '平均故障间隔',
            value: formatNumber(avgMTBF),
            unit: '小时',
            change: 6.5,
            icon: <Cpu className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总维护成本',
            value: formatCurrency(totalMaintenanceCost),
            change: -3.2,
            icon: <DollarSign className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          }
        ])

        const utilData = data
          .sort((a, b) => b.utilization_rate - a.utilization_rate)
          .map(d => ({
            name: d.equipment_name,
            utilization: d.utilization_rate
          }))
        setUtilizationData(utilData)

        const hoursData = data
          .sort((a, b) => b.total_running_hours - a.total_running_hours)
          .map(d => ({
            name: d.equipment_name,
            hours: d.total_running_hours
          }))
        setRunningHoursData(hoursData)

        const monthlyCostMap = new Map<string, number>()
        const failureTypeMap = new Map<string, number>()

        data.forEach(item => {
          item.by_month.forEach(m => {
            const current = monthlyCostMap.get(m.month) || 0
            monthlyCostMap.set(m.month, current + (m.maintenance_count * 500))
          })

          item.maintenance_records.forEach(r => {
            if (r.type === '故障维修') {
              const current = failureTypeMap.get(item.equipment_type) || 0
              failureTypeMap.set(item.equipment_type, current + 1)
            }
          })
        })

        const costTrend = Array.from(monthlyCostMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, cost]) => ({ date, cost }))
        setMaintenanceCostTrend(costTrend)

        const failureDist = Array.from(failureTypeMap.entries())
          .map(([name, value], index) => ({
            name,
            value,
            color: COLORS[index % COLORS.length]
          }))
        setFailureDistribution(failureDist)
      }
    } catch (error) {
      console.error('加载设备统计数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [queryParams])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleTimeRangeChange = (range: TimeRange): void => {
    setTimeRange(range)
    if (range === 'custom') {
      setShowDatePicker(true)
    }
  }

  const handleCustomDateApply = (): void => {
    if (customStartDate && customEndDate) {
      setShowDatePicker(false)
    }
  }

  const handleRowClick = (record: EquipmentTableRow): void => {
    setExpandedRowId(expandedRowId === record.equipment_id ? null : record.equipment_id)
  }

  const timeRangeOptions: { value: TimeRange; label: string }[] = [
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: '90d', label: '近90天' },
    { value: 'year', label: '本年' },
    { value: 'custom', label: '自定义' }
  ]

  const tableColumns: Column<EquipmentTableRow>[] = [
    {
      key: 'expand',
      title: '',
      width: 40,
      render: (_value, record) => (
        <button
          onClick={(e) => {
            e.stopPropagation()
            handleRowClick(record)
          }}
          className="p-1 hover:bg-dark-700 rounded transition-colors"
        >
          {expandedRowId === record.equipment_id ? (
            <ChevronUp className="w-4 h-4 text-dark-400" />
          ) : (
            <ChevronDownIcon className="w-4 h-4 text-dark-400" />
          )}
        </button>
      )
    },
    {
      key: 'equipment_id',
      title: '设备编号',
      dataIndex: 'equipment_id',
      width: 120,
      render: (value) => (
        <span className="font-mono text-primary-400">{value as string}</span>
      )
    },
    {
      key: 'equipment_name',
      title: '设备名称',
      dataIndex: 'equipment_name',
      ellipsis: true
    },
    {
      key: 'equipment_type',
      title: '设备类型',
      dataIndex: 'equipment_type',
      width: 100,
      render: (value) => (
        <StatusBadge
          type="info"
          text={value as string}
          size="sm"
          dot
        />
      )
    },
    {
      key: 'total_running_hours',
      title: '总运行工时',
      dataIndex: 'total_running_hours',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => formatNumber(value as number) + ' h'
    },
    {
      key: 'total_maintenance_count',
      title: '维护次数',
      dataIndex: 'total_maintenance_count',
      sortable: true,
      align: 'right',
      width: 90,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'total_failure_count',
      title: '故障次数',
      dataIndex: 'total_failure_count',
      sortable: true,
      align: 'right',
      width: 90,
      render: (value) => {
        const v = value as number
        return (
          <span className={cn(v > 0 ? 'text-danger-400' : 'text-dark-200', 'font-medium')}>
            {formatNumber(v)}
          </span>
        )
      }
    },
    {
      key: 'utilization_rate',
      title: '利用率',
      dataIndex: 'utilization_rate',
      sortable: true,
      align: 'center',
      width: 180,
      render: (value) => {
        const rate = value as number
        return (
          <div className="w-full">
            <ProgressBar value={rate} />
          </div>
        )
      }
    },
    {
      key: 'availability_rate',
      title: '可用率',
      dataIndex: 'availability_rate',
      sortable: true,
      align: 'center',
      width: 100,
      render: (value) => {
        const rate = value as number
        return (
          <StatusBadge
            type={rate >= 90 ? 'success' : rate >= 75 ? 'warning' : 'danger'}
            text={formatPercentage(rate)}
            size="sm"
          />
        )
      }
    },
    {
      key: 'mean_time_between_failures',
      title: '平均故障间隔',
      dataIndex: 'mean_time_between_failures',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number) + ' h'
    },
    {
      key: 'maintenance_cost',
      title: '维护成本',
      dataIndex: 'maintenance_cost',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => formatCurrency(value as number)
    }
  ]

  const renderExpandedRow = (record: EquipmentTableRow): React.ReactElement => {
    return (
      <div className="p-4 bg-dark-800/50 border-t border-dark-700">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-semibold text-dark-100 mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary-400" />
              月度统计
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-dark-700">
                    <th className="text-left py-2 px-3 text-dark-400 font-medium">月份</th>
                    <th className="text-right py-2 px-3 text-dark-400 font-medium">运行工时</th>
                    <th className="text-right py-2 px-3 text-dark-400 font-medium">维护次数</th>
                    <th className="text-right py-2 px-3 text-dark-400 font-medium">故障次数</th>
                  </tr>
                </thead>
                <tbody>
                  {record.by_month.map((month, idx) => (
                    <tr key={idx} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                      <td className="py-2 px-3 text-dark-200">{month.month}</td>
                      <td className="py-2 px-3 text-right text-dark-200">{formatNumber(month.running_hours)} h</td>
                      <td className="py-2 px-3 text-right text-dark-200">{month.maintenance_count}</td>
                      <td className="py-2 px-3 text-right">
                        <span className={month.failure_count > 0 ? 'text-danger-400' : 'text-dark-200'}>
                          {month.failure_count}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-dark-100 mb-3 flex items-center gap-2">
              <WrenchIcon className="w-4 h-4 text-primary-400" />
              维护记录
            </h4>
            <div className="relative pl-6 border-l-2 border-dark-700 space-y-4 max-h-64 overflow-y-auto scrollbar-thin">
              {record.maintenance_records.length > 0 ? (
                record.maintenance_records.map((recordItem, idx) => (
                  <div key={idx} className="relative">
                    <div className="absolute -left-[25px] top-1 w-3 h-3 rounded-full bg-primary-500 border-2 border-dark-900" />
                    <div className="glass-card p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-dark-400">{recordItem.date}</span>
                        <StatusBadge
                          type={recordItem.type === '故障维修' ? 'danger' : 'info'}
                          text={recordItem.type}
                          size="sm"
                        />
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-dark-300">
                          耗时: <span className="text-dark-100">{recordItem.duration} 小时</span>
                        </span>
                        <span className="text-warning-400 font-medium">
                          {formatCurrency(recordItem.cost)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-dark-500">
                  暂无维护记录
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">设备统计</h1>
          <p className="text-dark-400 text-sm mt-1">设备运行状态、利用率、维护成本全方位数据分析</p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="btn-secondary flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          刷新数据
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-dark-400" />
          <span className="text-sm text-dark-300">时间范围:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {timeRangeOptions.map(option => (
            <button
              key={option.value}
              onClick={() => handleTimeRangeChange(option.value)}
              className={cn(
                'px-3 py-1.5 text-sm rounded-lg transition-all duration-200',
                timeRange === option.value
                  ? 'bg-primary-600 text-white shadow-glow-green'
                  : 'bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowTypeFilter(!showTypeFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Filter className="w-4 h-4" />
            {EQUIPMENT_TYPE_MAP[equipmentType]}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showTypeFilter && 'rotate-180')} />
          </button>
          {showTypeFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              {(Object.entries(EQUIPMENT_TYPE_MAP) as [EquipmentType, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => { setEquipmentType(value); setShowTypeFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    equipmentType === value && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowStatusFilter(!showStatusFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Cpu className="w-4 h-4" />
            {EQUIPMENT_STATUS_MAP[equipmentStatus]}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showStatusFilter && 'rotate-180')} />
          </button>
          {showStatusFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              {(Object.entries(EQUIPMENT_STATUS_MAP) as [EquipmentStatus, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => { setEquipmentStatus(value); setShowStatusFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    equipmentStatus === value && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="搜索设备名称"
            className="input-field pl-9 w-48"
          />
        </div>

        {(equipmentType !== 'all' || equipmentStatus !== 'all' || searchKeyword) && (
          <button
            onClick={() => { setEquipmentType('all'); setEquipmentStatus('all'); setSearchKeyword('') }}
            className="text-sm text-danger-400 hover:text-danger-300 transition-colors"
          >
            清除筛选
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SkeletonChart />
            <SkeletonChart />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SkeletonChart />
            <SkeletonChart />
          </div>
          <SkeletonChart />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {kpiData.map((kpi, index) => (
              <KpiCard key={index} data={kpi} />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">设备利用率对比</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={utilizationData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => value + '%'}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      stroke="#6B7280"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      width={80}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [value.toFixed(1) + '%', '利用率']}
                    />
                    <Bar dataKey="utilization" radius={[0, 4, 4, 0]}>
                      {utilizationData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={getUtilizationColor(entry.utilization)}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-center gap-4 mt-4 pt-4 border-t border-dark-700">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-primary-500" />
                  <span className="text-xs text-dark-400">≥80% 优秀</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-warning-500" />
                  <span className="text-xs text-dark-400">≥60% 良好</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-danger-500" />
                  <span className="text-xs text-dark-400">&lt;60% 待改进</span>
                </div>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">设备运行工时对比</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={runningHoursData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      type="number"
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => formatNumber(value)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      stroke="#6B7280"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      width={80}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 小时', '运行工时']}
                    />
                    <Bar dataKey="hours" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">维护成本趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={maintenanceCostTrend}>
                    <defs>
                      <linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => formatCurrency(value)}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#F59E0B' }}
                      formatter={(value: number) => [formatCurrency(value), '维护成本']}
                    />
                    <Line
                      type="monotone"
                      dataKey="cost"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      dot={{ fill: '#F59E0B', strokeWidth: 2, r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">故障次数分布</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={failureDistribution.length > 0 ? failureDistribution : [{ name: '暂无数据', value: 1, color: '#6B7280' }]}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {failureDistribution.length > 0
                        ? failureDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))
                        : <Cell fill="#6B7280" />
                      }
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [value + ' 次', '故障次数']}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={36}
                      formatter={(value) => <span className="text-dark-300 text-sm">{value}</span>}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">设备详细统计</h3>
            <div className="overflow-x-auto">
              <table className="w-full" role="grid">
                <thead>
                  <tr className="bg-dark-800/50">
                    {tableColumns.map((column) => (
                      <th
                        key={String(column.key)}
                        className={cn(
                          'table-header',
                          column.align === 'center' && 'text-center',
                          column.align === 'right' && 'text-right'
                        )}
                        style={{ width: column.width }}
                        scope="col"
                      >
                        <div className={cn(
                          'flex items-center gap-1',
                          column.align === 'center' && 'justify-center',
                          column.align === 'right' && 'justify-end'
                        )}>
                          <span>{column.title}</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredData.length === 0 ? (
                    <tr>
                      <td
                        colSpan={tableColumns.length}
                        className="table-cell text-center py-12"
                      >
                        <div className="text-dark-400">暂无数据</div>
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((record, index) => {
                      const key = record.equipment_id
                      const isExpanded = expandedRowId === key
                      return (
                        <React.Fragment key={key}>
                          <tr
                            className={cn(
                              'transition-colors duration-150 cursor-pointer',
                              index % 2 === 0 ? 'bg-dark-800/30' : 'bg-transparent',
                              'hover:bg-dark-700/50',
                              isExpanded && 'bg-primary-900/20 hover:bg-primary-900/30'
                            )}
                            onClick={() => handleRowClick(record)}
                          >
                            {tableColumns.map(column => (
                              <td
                                key={String(column.key)}
                                className={cn(
                                  'table-cell',
                                  column.align === 'center' && 'text-center',
                                  column.align === 'right' && 'text-right',
                                  column.ellipsis && 'max-w-xs truncate'
                                )}
                              >
                                {column.render
                                  ? column.render(column.dataIndex ? record[column.dataIndex] : undefined, record, index)
                                  : column.dataIndex
                                    ? (record[column.dataIndex] as React.ReactNode) ?? '-'
                                    : '-'
                                }
                              </td>
                            ))}
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={tableColumns.length} className="p-0">
                                {renderExpandedRow(record)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={showDatePicker}
        title="自定义时间范围"
        onClose={() => setShowDatePicker(false)}
        onConfirm={handleCustomDateApply}
        confirmText="应用"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-dark-300 mb-2">开始日期</label>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="input-field"
              max={customEndDate || undefined}
            />
          </div>
          <div>
            <label className="block text-sm text-dark-300 mb-2">结束日期</label>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="input-field"
              min={customStartDate || undefined}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
