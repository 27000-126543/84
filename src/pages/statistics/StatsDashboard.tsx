import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area
} from 'recharts'
import {
  LayoutGrid, Sprout, Leaf, TrendingUp, DollarSign,
  Package, Calendar, Filter, ChevronDown, RefreshCw,
  MapPin, Wheat, Gauge, CheckCircle2, ClipboardList
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import {
  getFieldStats, getCropStats, getEquipmentStats,
  getQualityStatsData, getSalesStatsData, getBatchStats,
  getDashboardStatsFull, getFields, getCrops
} from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import type { Field, Crop } from '../../types'
import type { StatsQueryParams, DashboardStatsFull } from '../../services/api'

interface KpiCardData {
  title: string
  value: string | number
  unit?: string
  change?: number
  icon: React.ReactNode
  color: string
}

interface TrendDataPoint {
  date: string
  value: number
  value2?: number
}

interface CropYieldData {
  name: string
  value: number
  color: string
}

interface FieldRankingData {
  name: string
  yield: number
  area: number
}

interface EquipmentUtilData {
  name: string
  utilization: number
}

interface BatchCompareData extends Record<string, unknown> {
  batch_no: string
  product_name: string
  field_name: string
  actual_quantity: number
  total_cost: number
  total_revenue: number
  profit: number
  unit_cost: number
  quality_pass_rate: number
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'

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

export default function StatsDashboard(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [selectedFieldId, setSelectedFieldId] = useState<string>('')
  const [selectedCropId, setSelectedCropId] = useState<string>('')
  const [fields, setFields] = useState<Field[]>([])
  const [crops, setCrops] = useState<Crop[]>([])
  const [showFieldFilter, setShowFieldFilter] = useState(false)
  const [showCropFilter, setShowCropFilter] = useState(false)

  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [yieldTrend, setYieldTrend] = useState<TrendDataPoint[]>([])
  const [outputTrend, setOutputTrend] = useState<TrendDataPoint[]>([])
  const [salesTrend, setSalesTrend] = useState<TrendDataPoint[]>([])
  const [costProfitTrend, setCostProfitTrend] = useState<TrendDataPoint[]>([])
  const [cropYieldData, setCropYieldData] = useState<CropYieldData[]>([])
  const [fieldRankingData, setFieldRankingData] = useState<FieldRankingData[]>([])
  const [equipmentUtilData, setEquipmentUtilData] = useState<EquipmentUtilData[]>([])
  const [batchCompareData, setBatchCompareData] = useState<BatchCompareData[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range,
      ...(selectedFieldId && { field_id: selectedFieldId }),
      ...(selectedCropId && { crop_id: selectedCropId })
    }
  }, [timeRange, customStartDate, customEndDate, selectedFieldId, selectedCropId])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [
        dashboardRes,
        fieldStatsRes,
        cropStatsRes,
        equipmentRes,
        qualityRes,
        salesRes,
        batchRes,
        fieldsRes,
        cropsRes
      ] = await Promise.all([
        getDashboardStatsFull(),
        getFieldStats(queryParams),
        getCropStats(queryParams),
        getEquipmentStats(queryParams),
        getQualityStatsData(queryParams),
        getSalesStatsData(queryParams),
        getBatchStats(queryParams),
        getFields(),
        getCrops()
      ])

      if (fieldsRes.success && fieldsRes.data) {
        setFields(fieldsRes.data)
      }
      if (cropsRes.success && cropsRes.data) {
        setCrops(cropsRes.data)
      }

      if (dashboardRes.success && dashboardRes.data) {
        const d = dashboardRes.data
        setKpiData([
          {
            title: '总地块数',
            value: formatNumber(d.total_fields ?? 0),
            unit: '块',
            change: 2.5,
            icon: <LayoutGrid className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总种植面积',
            value: formatNumber(d.total_area ?? 0),
            unit: '亩',
            change: 3.2,
            icon: <MapPin className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '作物种类',
            value: formatNumber(d.total_crops ?? 0),
            unit: '种',
            change: 0,
            icon: <Sprout className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总产量',
            value: formatNumber(d.output ?? 0),
            unit: 'kg',
            change: 8.5,
            icon: <Wheat className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '总产值',
            value: formatCurrency(d.production ?? 0),
            change: 12.3,
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总成本',
            value: formatCurrency(d.cost ?? 0),
            change: -2.1,
            icon: <Package className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '总利润',
            value: formatCurrency(d.profit ?? 0),
            change: 15.7,
            icon: <DollarSign className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '设备利用率',
            value: formatPercentage(78.5),
            change: 5.2,
            icon: <Gauge className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '质检合格率',
            value: formatPercentage(qualityRes.data?.pass_rate ?? 0),
            change: 1.8,
            icon: <CheckCircle2 className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '订单履约率',
            value: formatPercentage(96.2),
            change: 2.3,
            icon: <ClipboardList className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          }
        ])
      }

      if (cropStatsRes.success && cropStatsRes.data) {
        const cropData = cropStatsRes.data.map((crop, index) => ({
          name: crop.crop_name,
          value: crop.actual_yield,
          color: COLORS[index % COLORS.length]
        }))
        setCropYieldData(cropData)

        const trend = cropStatsRes.data[0]?.trend || []
        setYieldTrend(trend.map(t => ({
          date: t.period,
          value: t.yield
        })))
      }

      if (fieldStatsRes.success && fieldStatsRes.data) {
        const fieldData = fieldStatsRes.data
          .sort((a, b) => b.actual_yield - a.actual_yield)
          .slice(0, 10)
          .map(f => ({
            name: f.field_name,
            yield: f.actual_yield,
            area: f.area
          }))
        setFieldRankingData(fieldData)
      }

      if (equipmentRes.success && equipmentRes.data) {
        const equipData = equipmentRes.data.map(e => ({
          name: e.equipment_name,
          utilization: e.utilization_rate
        }))
        setEquipmentUtilData(equipData)
      }

      if (salesRes.success && salesRes.data) {
        setSalesTrend(salesRes.data.trend?.map(t => ({
          date: t.date,
          value: t.sales
        })) || [])

        setOutputTrend(salesRes.data.trend?.map(t => ({
          date: t.date,
          value: t.orders
        })) || [])
      }

      if (batchRes.success && batchRes.data) {
        const costProfit = batchRes.data.map(b => ({
          date: b.harvest_date || b.planting_date,
          value: b.total_cost,
          value2: b.profit
        }))
        setCostProfitTrend(costProfit)

        const batchData = batchRes.data.map(b => ({
          batch_no: b.batch_no,
          product_name: b.product_name,
          field_name: b.field_name,
          actual_quantity: b.actual_quantity,
          total_cost: b.total_cost,
          total_revenue: b.total_revenue,
          profit: b.profit,
          unit_cost: b.unit_cost,
          quality_pass_rate: b.quality_pass_rate
        }))
        setBatchCompareData(batchData)
      }
    } catch (error) {
      console.error('加载统计数据失败:', error)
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

  const tableColumns: Column<BatchCompareData>[] = [
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no',
      width: 140,
      render: (value) => (
        <span className="font-mono text-primary-400">{value as string}</span>
      )
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name',
      ellipsis: true
    },
    {
      key: 'field_name',
      title: '种植地块',
      dataIndex: 'field_name',
      ellipsis: true
    },
    {
      key: 'actual_quantity',
      title: '产量(kg)',
      dataIndex: 'actual_quantity',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'total_cost',
      title: '总成本(元)',
      dataIndex: 'total_cost',
      sortable: true,
      align: 'right',
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'total_revenue',
      title: '总收入(元)',
      dataIndex: 'total_revenue',
      sortable: true,
      align: 'right',
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'profit',
      title: '利润(元)',
      dataIndex: 'profit',
      sortable: true,
      align: 'right',
      render: (value) => {
        const v = value as number
        return (
          <span className={cn(v >= 0 ? 'text-primary-400' : 'text-danger-400', 'font-medium')}>
            {formatCurrency(v)}
          </span>
        )
      }
    },
    {
      key: 'unit_cost',
      title: '单位成本(元/kg)',
      dataIndex: 'unit_cost',
      sortable: true,
      align: 'right',
      render: (value) => (value as number).toFixed(2)
    },
    {
      key: 'quality_pass_rate',
      title: '合格率',
      dataIndex: 'quality_pass_rate',
      sortable: true,
      align: 'center',
      render: (value) => {
        const rate = value as number
        return (
          <StatusBadge
            type={rate >= 95 ? 'success' : rate >= 85 ? 'warning' : 'danger'}
            text={formatPercentage(rate)}
          />
        )
      }
    }
  ]

  const timeRangeOptions: { value: TimeRange; label: string }[] = [
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: '90d', label: '近90天' },
    { value: 'year', label: '本年' },
    { value: 'custom', label: '自定义' }
  ]

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">统计驾驶舱</h1>
          <p className="text-dark-400 text-sm mt-1">全方位数据可视化分析，实时监控生产运营状况</p>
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
            onClick={() => setShowFieldFilter(!showFieldFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Filter className="w-4 h-4" />
            {selectedFieldId
              ? fields.find(f => f.id === selectedFieldId)?.name || '全部地块'
              : '全部地块'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showFieldFilter && 'rotate-180')} />
          </button>
          {showFieldFilter && (
            <div className="absolute top-full left-0 mt-2 w-56 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              <button
                onClick={() => { setSelectedFieldId(''); setShowFieldFilter(false) }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                  !selectedFieldId && 'text-primary-400 bg-primary-900/20'
                )}
              >
                全部地块
              </button>
              {fields.map(field => (
                <button
                  key={field.id}
                  onClick={() => { setSelectedFieldId(field.id); setShowFieldFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    selectedFieldId === field.id && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {field.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowCropFilter(!showCropFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Leaf className="w-4 h-4" />
            {selectedCropId
              ? crops.find(c => c.id === selectedCropId)?.name || '全部作物'
              : '全部作物'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showCropFilter && 'rotate-180')} />
          </button>
          {showCropFilter && (
            <div className="absolute top-full left-0 mt-2 w-56 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              <button
                onClick={() => { setSelectedCropId(''); setShowCropFilter(false) }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                  !selectedCropId && 'text-primary-400 bg-primary-900/20'
                )}
              >
                全部作物
              </button>
              {crops.map(crop => (
                <button
                  key={crop.id}
                  onClick={() => { setSelectedCropId(crop.id); setShowCropFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    selectedCropId === crop.id && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {crop.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {(selectedFieldId || selectedCropId) && (
          <button
            onClick={() => { setSelectedFieldId(''); setSelectedCropId('') }}
            className="text-sm text-danger-400 hover:text-danger-300 transition-colors"
          >
            清除筛选
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SkeletonChart />
            <SkeletonChart />
            <SkeletonChart />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {kpiData.map((kpi, index) => (
              <KpiCard key={index} data={kpi} />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">产量趋势（近30天）</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={yieldTrend}>
                    <defs>
                      <linearGradient id="yieldGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#10B981' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '产量']}
                    />
                    <Area type="monotone" dataKey="value" stroke="#10B981" strokeWidth={2} fill="url(#yieldGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">产值趋势（近30天）</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={outputTrend}>
                    <defs>
                      <linearGradient id="outputGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#3B82F6' }}
                      formatter={(value: number) => [formatCurrency(value), '产值']}
                    />
                    <Area type="monotone" dataKey="value" stroke="#3B82F6" strokeWidth={2} fill="url(#outputGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">销量趋势（近30天）</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={salesTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#F59E0B' }}
                      formatter={(value: number) => [formatCurrency(value), '销售额']}
                    />
                    <Line type="monotone" dataKey="value" stroke="#F59E0B" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">成本利润趋势（近30天）</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={costProfitTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number, name: string) => [formatCurrency(value), name === 'value' ? '成本' : '利润']}
                    />
                    <Legend
                      formatter={(value) => value === 'value' ? '成本' : '利润'}
                      wrapperStyle={{ color: '#9CA3AF' }}
                    />
                    <Line type="monotone" dataKey="value" stroke="#EF4444" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="value2" stroke="#10B981" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">作物产量占比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={cropYieldData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {cropYieldData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '产量']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">地块产量排名 Top10</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fieldRankingData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis type="number" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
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
                      formatter={(value: number, name: string) => [
                        name === 'yield' ? formatNumber(value) + ' kg' : formatNumber(value) + ' 亩',
                        name === 'yield' ? '产量' : '面积'
                      ]}
                    />
                    <Bar dataKey="yield" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">设备利用率</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={equipmentUtilData} layout="vertical">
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
                    <Bar dataKey="utilization" fill="#10B981" radius={[0, 4, 4, 0]}>
                      {equipmentUtilData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.utilization >= 80 ? '#10B981' : entry.utilization >= 60 ? '#F59E0B' : '#EF4444'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">各品种产量成本利润对比表</h3>
            <DataTable<BatchCompareData>
              columns={tableColumns}
              data={batchCompareData}
              pagination={false}
              stripe
              bordered
            />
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
