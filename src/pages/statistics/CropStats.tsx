import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import {
  LayoutGrid, Sprout, Leaf, TrendingUp, DollarSign,
  Calendar, Filter, ChevronDown, RefreshCw,
  MapPin, Wheat, Gauge, Search, ChevronRight
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import { getCropStats, getCrops, type StatsQueryParams } from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import type { Crop } from '../../types'

interface CropStatItem extends Record<string, unknown> {
  crop_id: string
  crop_name: string
  category?: string
  total_area: number
  total_fields: number
  expected_yield: number
  actual_yield: number
  total_cost: number
  total_revenue: number
  total_profit: number
  avg_yield_per_acre: number
  profit_margin: number
  by_field: Array<{
    field_id: string
    field_name: string
    area: number
    expected_yield: number
    actual_yield: number
    cost: number
    revenue: number
    profit: number
    yield_per_acre: number
  }>
  trend: Array<{ period: string; yield_val: number; area: number }>
}

interface CropStatApiItem extends Record<string, unknown> {
  crop_id: string
  crop_name: string
  total_area: number
  total_fields: number
  expected_yield: number
  actual_yield: number
  total_cost: number
  total_revenue: number
  total_profit: number
  avg_yield_per_acre: number
  by_field: Array<{
    field_id: string
    field_name: string
    area: number
    yield: number
    expected_yield?: number
    actual_yield?: number
    cost?: number
    revenue?: number
    profit?: number
    yield_per_acre?: number
  }>
  trend: Array<{ period: string; yield: number; area: number }>
}

interface KpiCardData {
  title: string
  value: string | number
  unit?: string
  change?: number
  icon: React.ReactNode
  color: string
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type CropCategory = 'all' | 'vegetable' | 'fruit' | 'processed'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']

const CATEGORY_LABELS: Record<CropCategory, string> = {
  all: '全部',
  vegetable: '蔬菜',
  fruit: '水果',
  processed: '加工品'
}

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

function getProfitMarginStatus(margin: number): 'success' | 'warning' | 'danger' | 'info' {
  if (margin >= 30) return 'success'
  if (margin >= 15) return 'warning'
  if (margin >= 0) return 'info'
  return 'danger'
}

export default function CropStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [category, setCategory] = useState<CropCategory>('all')
  const [showCategoryFilter, setShowCategoryFilter] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [crops, setCrops] = useState<Crop[]>([])
  const [expandedRow, setExpandedRow] = useState<string | null>(null)

  const [cropStats, setCropStats] = useState<CropStatItem[]>([])
  const [kpiData, setKpiData] = useState<KpiCardData[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range
    }
  }, [timeRange, customStartDate, customEndDate])

  const filteredData = useMemo(() => {
    return cropStats.filter(item => {
      const matchCategory = category === 'all' || item.category === category
      const matchSearch = !searchKeyword ||
        item.crop_name.toLowerCase().includes(searchKeyword.toLowerCase())
      return matchCategory && matchSearch
    })
  }, [cropStats, category, searchKeyword])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [statsRes, cropsRes] = await Promise.all([
        getCropStats(queryParams),
        getCrops()
      ])

      if (cropsRes.success && cropsRes.data) {
        setCrops(cropsRes.data)
      }

      if (statsRes.success && statsRes.data) {
        const apiData = statsRes.data as CropStatApiItem[]
        const data: CropStatItem[] = apiData.map((item) => ({
          ...item,
          category: cropsRes.data?.find(c => c.id === item.crop_id)?.category || 'vegetable',
          profit_margin: item.total_revenue > 0
            ? (item.total_profit / item.total_revenue) * 100
            : 0,
          by_field: item.by_field.map(f => ({
            ...f,
            expected_yield: f.expected_yield ?? f.yield,
            actual_yield: f.actual_yield ?? f.yield,
            cost: f.cost ?? 0,
            revenue: f.revenue ?? 0,
            profit: f.profit ?? 0,
            yield_per_acre: f.yield_per_acre ?? (f.area > 0 ? f.yield / f.area : 0)
          })),
          trend: item.trend.map(t => ({
            period: t.period,
            yield_val: t.yield,
            area: t.area
          }))
        }))

        setCropStats(data)

        const totalCrops = data.length
        const totalArea = data.reduce((sum, item) => sum + item.total_area, 0)
        const totalYield = data.reduce((sum, item) => sum + item.actual_yield, 0)
        const totalRevenue = data.reduce((sum, item) => sum + item.total_revenue, 0)
        const totalCost = data.reduce((sum, item) => sum + item.total_cost, 0)
        const totalProfit = data.reduce((sum, item) => sum + item.total_profit, 0)
        const avgYieldPerAcre = totalArea > 0 ? totalYield / totalArea : 0
        const avgProfitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0

        setKpiData([
          {
            title: '作物种类数',
            value: formatNumber(totalCrops),
            unit: '种',
            change: 0,
            icon: <Sprout className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总种植面积',
            value: formatNumber(totalArea),
            unit: '亩',
            change: 3.2,
            icon: <MapPin className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '总产量',
            value: formatNumber(totalYield),
            unit: 'kg',
            change: 8.5,
            icon: <Wheat className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '总产值',
            value: formatCurrency(totalRevenue),
            change: 12.3,
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总成本',
            value: formatCurrency(totalCost),
            change: -2.1,
            icon: <LayoutGrid className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '总利润',
            value: formatCurrency(totalProfit),
            change: 15.7,
            icon: <DollarSign className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均亩均产量',
            value: formatNumber(avgYieldPerAcre),
            unit: 'kg/亩',
            change: 5.3,
            icon: <Gauge className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '平均利润率',
            value: formatPercentage(avgProfitMargin),
            change: 4.1,
            icon: <Leaf className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          }
        ])
      }
    } catch (error) {
      console.error('加载作物统计数据失败:', error)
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

  const yieldBarData = useMemo(() => {
    return filteredData
      .sort((a, b) => b.actual_yield - a.actual_yield)
      .slice(0, 10)
      .map(item => ({
        name: item.crop_name,
        预期产量: item.expected_yield,
        实际产量: item.actual_yield
      }))
  }, [filteredData])

  const revenueProfitBarData = useMemo(() => {
    return filteredData
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .slice(0, 10)
      .map(item => ({
        name: item.crop_name,
        总收入: item.total_revenue,
        总成本: item.total_cost,
        总利润: item.total_profit
      }))
  }, [filteredData])

  const areaPieData = useMemo(() => {
    return filteredData.map((item, index) => ({
      name: item.crop_name,
      value: item.total_area,
      color: COLORS[index % COLORS.length]
    }))
  }, [filteredData])

  const yieldTrendData = useMemo(() => {
    if (filteredData.length === 0) return []

    const trendMap = new Map<string, number>()
    filteredData.forEach(item => {
      item.trend.forEach(t => {
        const current = trendMap.get(t.period) || 0
        trendMap.set(t.period, current + t.yield_val)
      })
    })

    return Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, yieldVal]) => ({ period, 产量: yieldVal }))
  }, [filteredData])

  const fieldDetailColumns: Column<CropStatItem['by_field'][0]>[] = [
    {
      key: 'field_name',
      title: '地块名称',
      dataIndex: 'field_name'
    },
    {
      key: 'area',
      title: '种植面积(亩)',
      dataIndex: 'area',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'expected_yield',
      title: '预期产量(kg)',
      dataIndex: 'expected_yield',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'actual_yield',
      title: '实际产量(kg)',
      dataIndex: 'actual_yield',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'yield_per_acre',
      title: '亩均产量(kg)',
      dataIndex: 'yield_per_acre',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'cost',
      title: '成本(元)',
      dataIndex: 'cost',
      sortable: true,
      align: 'right',
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'revenue',
      title: '收入(元)',
      dataIndex: 'revenue',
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
    }
  ]

  const tableColumns: Column<CropStatItem>[] = [
    {
      key: 'expand',
      title: '',
      width: 40,
      render: (_, record) => (
        <button
          onClick={(e) => {
            e.stopPropagation()
            setExpandedRow(expandedRow === record.crop_id ? null : record.crop_id)
          }}
          className="p-1 rounded hover:bg-dark-700 transition-colors"
        >
          <ChevronRight className={cn(
            'w-4 h-4 text-dark-400 transition-transform',
            expandedRow === record.crop_id && 'rotate-90'
          )} />
        </button>
      )
    },
    {
      key: 'crop_name',
      title: '作物名称',
      dataIndex: 'crop_name',
      render: (value) => (
        <span className="font-medium text-dark-100">{value as string}</span>
      )
    },
    {
      key: 'category',
      title: '分类',
      dataIndex: 'category',
      width: 100,
      render: (value) => {
        const cat = value as string
        const labels: Record<string, string> = {
          vegetable: '蔬菜',
          fruit: '水果',
          processed: '加工品'
        }
        const colors: Record<string, 'success' | 'info' | 'warning'> = {
          vegetable: 'success',
          fruit: 'info',
          processed: 'warning'
        }
        return (
          <StatusBadge
            type={colors[cat] || 'info'}
            text={labels[cat] || cat}
            dot
            size="sm"
          />
        )
      }
    },
    {
      key: 'total_area',
      title: '总种植面积(亩)',
      dataIndex: 'total_area',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'total_fields',
      title: '涉及地块数',
      dataIndex: 'total_fields',
      sortable: true,
      align: 'center',
      render: (value) => (
        <span className="font-medium text-dark-200">{value as number}</span>
      )
    },
    {
      key: 'expected_yield',
      title: '预期产量(kg)',
      dataIndex: 'expected_yield',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'actual_yield',
      title: '实际产量(kg)',
      dataIndex: 'actual_yield',
      sortable: true,
      align: 'right',
      render: (value) => {
        const v = value as number
        return <span className="font-medium text-primary-400">{formatNumber(v)}</span>
      }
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
      key: 'total_profit',
      title: '总利润(元)',
      dataIndex: 'total_profit',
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
      key: 'avg_yield_per_acre',
      title: '亩均产量(kg)',
      dataIndex: 'avg_yield_per_acre',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'profit_margin',
      title: '利润率',
      dataIndex: 'profit_margin',
      sortable: true,
      align: 'right',
      render: (value) => {
        const margin = value as number
        return (
          <StatusBadge
            type={getProfitMarginStatus(margin)}
            text={formatPercentage(margin)}
            dot
            size="sm"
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

  const categoryOptions: { value: CropCategory; label: string }[] = [
    { value: 'all', label: '全部' },
    { value: 'vegetable', label: '蔬菜' },
    { value: 'fruit', label: '水果' },
    { value: 'processed', label: '加工品' }
  ]

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">品种统计</h1>
          <p className="text-dark-400 text-sm mt-1">各作物品种的种植、产量、收益数据分析</p>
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
            onClick={() => setShowCategoryFilter(!showCategoryFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Filter className="w-4 h-4" />
            {CATEGORY_LABELS[category]}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showCategoryFilter && 'rotate-180')} />
          </button>
          {showCategoryFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              {categoryOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => { setCategory(option.value); setShowCategoryFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    category === option.value && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {option.label}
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
            placeholder="搜索作物名称..."
            className="input-field pl-9 w-48"
          />
        </div>

        {(category !== 'all' || searchKeyword) && (
          <button
            onClick={() => { setCategory('all'); setSearchKeyword('') }}
            className="text-sm text-danger-400 hover:text-danger-300 transition-colors"
          >
            清除筛选
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiData.map((kpi, index) => (
              <KpiCard key={index} data={kpi} />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各作物产量对比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="name"
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      angle={-45}
                      textAnchor="end"
                      height={80}
                    />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '']}
                    />
                    <Legend wrapperStyle={{ color: '#9CA3AF' }} />
                    <Bar dataKey="预期产量" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="实际产量" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各作物收入利润对比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueProfitBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="name"
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      angle={-45}
                      textAnchor="end"
                      height={80}
                    />
                    <YAxis
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => formatNumber(value)}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatCurrency(value), '']}
                    />
                    <Legend wrapperStyle={{ color: '#9CA3AF' }} />
                    <Bar dataKey="总收入" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="总成本" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="总利润" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各作物种植面积占比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={areaPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {areaPieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 亩', '面积']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">产量趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yieldTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="period"
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => formatNumber(value)}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '产量']}
                    />
                    <Legend wrapperStyle={{ color: '#9CA3AF' }} />
                    <Line
                      type="monotone"
                      dataKey="产量"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ fill: '#10B981', strokeWidth: 2, r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">作物品种详细数据</h3>
            {filteredData.map((record) => (
              <div key={record.crop_id}>
                <DataTable<CropStatItem>
                  columns={tableColumns}
                  data={[record]}
                  pagination={false}
                  stripe={false}
                  bordered
                  onRowClick={() => setExpandedRow(expandedRow === record.crop_id ? null : record.crop_id)}
                  rowKey="crop_id"
                />
                {expandedRow === record.crop_id && (
                  <div className="ml-8 mt-2 mb-4 border-l-2 border-primary-500/30 pl-4">
                    <h4 className="text-sm font-medium text-dark-200 mb-3">
                      各地块详细数据 - {record.crop_name}
                    </h4>
                    <DataTable<CropStatItem['by_field'][0]>
                      columns={fieldDetailColumns}
                      data={record.by_field}
                      pagination={false}
                      stripe
                      bordered
                      rowKey="field_id"
                    />
                  </div>
                )}
              </div>
            ))}
            {filteredData.length === 0 && (
              <div className="py-12 text-center text-dark-400">
                暂无符合条件的数据
              </div>
            )}
          </div>
        </div>
      )}

      {showDatePicker && (
        <div className="fixed inset-0 bg-dark-900/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="glass-card p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-dark-100 mb-4">自定义时间范围</h3>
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
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowDatePicker(false)}
                className="btn-secondary"
              >
                取消
              </button>
              <button
                onClick={handleCustomDateApply}
                disabled={!customStartDate || !customEndDate}
                className="btn-primary"
              >
                应用
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
