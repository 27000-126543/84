import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import {
  LayoutGrid, MapPin, Wheat, TrendingUp, DollarSign,
  Package, Calendar, Filter, ChevronDown, RefreshCw,
  Leaf, Search, Droplets, Sprout, PieChart as PieChartIcon
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import { getFieldStats, getCrops } from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import type { Crop } from '../../types'
import type { StatsQueryParams } from '../../services/api'

interface FieldStatsData extends Record<string, unknown> {
  field_id: string
  field_name: string
  area: number
  soil_fertility: string
  crop_name: string
  planting_date: string
  expected_yield: number
  actual_yield: number
  cost: number
  revenue: number
  profit: number
  yield_per_acre: number
  irrigation_count: number
  fertilizer_count: number
  growth_stage: string
  profit_margin: number
}

interface KpiCardData {
  title: string
  value: string | number
  unit?: string
  icon: React.ReactNode
  color: string
}

interface ChartDataPoint {
  name: string
  value: number
  color?: string
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type SoilFertility = 'all' | 'high' | 'medium' | 'low'

const FERTILITY_COLORS: Record<string, string> = {
  high: '#10B981',
  medium: '#F59E0B',
  low: '#EF4444'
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

function getProfitMarginType(margin: number): 'success' | 'warning' | 'danger' {
  if (margin >= 20) return 'success'
  if (margin >= 10) return 'warning'
  return 'danger'
}

function getSoilFertilityType(fertility: string): 'success' | 'warning' | 'danger' | 'info' {
  switch (fertility) {
    case 'high':
    case '高':
      return 'success'
    case 'medium':
    case '中':
      return 'warning'
    case 'low':
    case '低':
      return 'danger'
    default:
      return 'info'
  }
}

function getSoilFertilityLabel(fertility: string): string {
  switch (fertility) {
    case 'high':
      return '高'
    case 'medium':
      return '中'
    case 'low':
      return '低'
    default:
      return fertility
  }
}

export default function FieldStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [soilFertility, setSoilFertility] = useState<SoilFertility>('all')
  const [selectedCropId, setSelectedCropId] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [crops, setCrops] = useState<Crop[]>([])
  const [showFertilityFilter, setShowFertilityFilter] = useState(false)
  const [showCropFilter, setShowCropFilter] = useState(false)

  const [fieldStatsData, setFieldStatsData] = useState<FieldStatsData[]>([])
  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [yieldChartData, setYieldChartData] = useState<ChartDataPoint[]>([])
  const [profitChartData, setProfitChartData] = useState<ChartDataPoint[]>([])
  const [yieldPerAcreChartData, setYieldPerAcreChartData] = useState<ChartDataPoint[]>([])
  const [fertilityPieData, setFertilityPieData] = useState<ChartDataPoint[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range,
      ...(selectedCropId && { crop_id: selectedCropId })
    }
  }, [timeRange, customStartDate, customEndDate, selectedCropId])

  const filteredData = useMemo(() => {
    return fieldStatsData.filter(item => {
      if (soilFertility !== 'all' && item.soil_fertility !== soilFertility) {
        return false
      }
      if (searchKeyword && !item.field_name.includes(searchKeyword)) {
        return false
      }
      return true
    })
  }, [fieldStatsData, soilFertility, searchKeyword])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [fieldStatsRes, cropsRes] = await Promise.all([
        getFieldStats(queryParams),
        getCrops()
      ])

      if (cropsRes.success && cropsRes.data) {
        setCrops(cropsRes.data)
      }

      if (fieldStatsRes.success && fieldStatsRes.data) {
        const data: FieldStatsData[] = fieldStatsRes.data.map(item => ({
          ...item,
          profit_margin: item.cost > 0 ? (item.profit / item.cost) * 100 : 0
        }))
        setFieldStatsData(data)

        const totalFields = data.length
        const totalArea = data.reduce((sum, item) => sum + item.area, 0)
        const totalYield = data.reduce((sum, item) => sum + item.actual_yield, 0)
        const avgYieldPerAcre = totalArea > 0 ? totalYield / totalArea : 0
        const totalCost = data.reduce((sum, item) => sum + item.cost, 0)
        const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0)
        const totalProfit = data.reduce((sum, item) => sum + item.profit, 0)
        const avgProfitMargin = data.length > 0
          ? data.reduce((sum, item) => sum + item.profit_margin, 0) / data.length
          : 0

        setKpiData([
          {
            title: '地块总数',
            value: formatNumber(totalFields),
            unit: '块',
            icon: <LayoutGrid className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总面积',
            value: formatNumber(totalArea),
            unit: '亩',
            icon: <MapPin className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '总产量',
            value: formatNumber(totalYield),
            unit: 'kg',
            icon: <Wheat className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '平均亩均产量',
            value: formatNumber(avgYieldPerAcre),
            unit: 'kg/亩',
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总成本',
            value: formatCurrency(totalCost),
            icon: <Package className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '总收入',
            value: formatCurrency(totalRevenue),
            icon: <DollarSign className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总利润',
            value: formatCurrency(totalProfit),
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均利润率',
            value: formatPercentage(avgProfitMargin),
            icon: <PieChartIcon className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          }
        ])

        const yieldData = data
          .sort((a, b) => b.actual_yield - a.actual_yield)
          .slice(0, 10)
          .map(item => ({
            name: item.field_name,
            value: item.actual_yield
          }))
        setYieldChartData(yieldData)

        const profitData = data
          .sort((a, b) => b.profit - a.profit)
          .slice(0, 10)
          .map(item => ({
            name: item.field_name,
            value: item.profit
          }))
        setProfitChartData(profitData)

        const yieldPerAcreData = data
          .sort((a, b) => b.yield_per_acre - a.yield_per_acre)
          .slice(0, 10)
          .map(item => ({
            name: item.field_name,
            value: item.yield_per_acre
          }))
        setYieldPerAcreChartData(yieldPerAcreData)

        const fertilityCount: Record<string, number> = {}
        data.forEach(item => {
          const key = item.soil_fertility
          fertilityCount[key] = (fertilityCount[key] || 0) + 1
        })
        const pieData = Object.entries(fertilityCount).map(([name, value]) => ({
          name: getSoilFertilityLabel(name),
          value,
          color: FERTILITY_COLORS[name] || '#6B7280'
        }))
        setFertilityPieData(pieData)
      }
    } catch (error) {
      console.error('加载地块统计数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [queryParams])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleTimeRangeChange = (range: TimeRange): void => {
    setTimeRange(range)
  }

  const handleCustomDateApply = (): void => {
    if (customStartDate && customEndDate) {
      loadData()
    }
  }

  const tableColumns: Column<FieldStatsData>[] = [
    {
      key: 'field_name',
      title: '地块名称',
      dataIndex: 'field_name',
      ellipsis: true,
      width: 120
    },
    {
      key: 'area',
      title: '面积(亩)',
      dataIndex: 'area',
      sortable: true,
      align: 'right',
      width: 90,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'soil_fertility',
      title: '土壤肥力',
      dataIndex: 'soil_fertility',
      align: 'center',
      width: 90,
      render: (value) => (
        <StatusBadge
          type={getSoilFertilityType(value as string)}
          text={getSoilFertilityLabel(value as string)}
        />
      )
    },
    {
      key: 'crop_name',
      title: '种植作物',
      dataIndex: 'crop_name',
      ellipsis: true,
      width: 100
    },
    {
      key: 'planting_date',
      title: '播种日期',
      dataIndex: 'planting_date',
      width: 110
    },
    {
      key: 'expected_yield',
      title: '预期产量(kg)',
      dataIndex: 'expected_yield',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'actual_yield',
      title: '实际产量(kg)',
      dataIndex: 'actual_yield',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'cost',
      title: '成本(元)',
      dataIndex: 'cost',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'revenue',
      title: '收入(元)',
      dataIndex: 'revenue',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'profit',
      title: '利润(元)',
      dataIndex: 'profit',
      sortable: true,
      align: 'right',
      width: 110,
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
      key: 'yield_per_acre',
      title: '亩均产量(kg)',
      dataIndex: 'yield_per_acre',
      sortable: true,
      align: 'right',
      width: 130,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'profit_margin',
      title: '利润率',
      dataIndex: 'profit_margin',
      sortable: true,
      align: 'center',
      width: 90,
      render: (value) => {
        const margin = value as number
        return (
          <StatusBadge
            type={getProfitMarginType(margin)}
            text={formatPercentage(margin)}
          />
        )
      }
    },
    {
      key: 'irrigation_count',
      title: '灌溉次数',
      dataIndex: 'irrigation_count',
      sortable: true,
      align: 'center',
      width: 90,
      render: (value) => (
        <div className="flex items-center justify-center gap-1">
          <Droplets className="w-3.5 h-3.5 text-secondary-400" />
          <span>{value as number}</span>
        </div>
      )
    },
    {
      key: 'fertilizer_count',
      title: '施肥次数',
      dataIndex: 'fertilizer_count',
      sortable: true,
      align: 'center',
      width: 90,
      render: (value) => (
        <div className="flex items-center justify-center gap-1">
          <Sprout className="w-3.5 h-3.5 text-primary-400" />
          <span>{value as number}</span>
        </div>
      )
    },
    {
      key: 'growth_stage',
      title: '生长阶段',
      dataIndex: 'growth_stage',
      ellipsis: true,
      width: 100
    }
  ]

  const timeRangeOptions: { value: TimeRange; label: string }[] = [
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: '90d', label: '近90天' },
    { value: 'year', label: '本年' },
    { value: 'custom', label: '自定义' }
  ]

  const fertilityOptions: { value: SoilFertility; label: string }[] = [
    { value: 'all', label: '全部肥力' },
    { value: 'high', label: '高肥力' },
    { value: 'medium', label: '中肥力' },
    { value: 'low', label: '低肥力' }
  ]

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">地块统计</h1>
          <p className="text-dark-400 text-sm mt-1">各地块生产经营数据统计分析</p>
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

        {timeRange === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="input-field w-auto py-1.5 text-sm"
              max={customEndDate || undefined}
            />
            <span className="text-dark-400">至</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="input-field w-auto py-1.5 text-sm"
              min={customStartDate || undefined}
            />
            <button
              onClick={handleCustomDateApply}
              disabled={!customStartDate || !customEndDate}
              className="btn-primary px-3 py-1.5 text-sm"
            >
              应用
            </button>
          </div>
        )}

        <div className="relative">
          <button
            onClick={() => setShowFertilityFilter(!showFertilityFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Filter className="w-4 h-4" />
            {fertilityOptions.find(f => f.value === soilFertility)?.label || '全部肥力'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showFertilityFilter && 'rotate-180')} />
          </button>
          {showFertilityFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20">
              {fertilityOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => { setSoilFertility(option.value); setShowFertilityFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors first:rounded-t-lg last:rounded-b-lg',
                    soilFertility === option.value && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {option.label}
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

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="搜索地块名称..."
            className="input-field pl-9 w-48"
          />
        </div>

        {(soilFertility !== 'all' || selectedCropId || searchKeyword) && (
          <button
            onClick={() => { setSoilFertility('all'); setSelectedCropId(''); setSearchKeyword('') }}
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
      ) : fieldStatsData.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loading text="暂无数据" size="lg" />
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
              <h3 className="text-base font-semibold text-dark-100 mb-4">各地块产量对比 Top10</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldChartData} layout="vertical">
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
                      itemStyle={{ color: '#3B82F6' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '产量']}
                    />
                    <Bar dataKey="value" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各地块利润对比 Top10</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={profitChartData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      type="number"
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => '¥' + formatNumber(value)}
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
                      itemStyle={{ color: '#10B981' }}
                      formatter={(value: number) => [formatCurrency(value), '利润']}
                    />
                    <Bar dataKey="value" fill="#10B981" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">亩均产量排名 Top10</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldPerAcreChartData} layout="vertical">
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
                      itemStyle={{ color: '#F59E0B' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg/亩', '亩均产量']}
                    />
                    <Bar dataKey="value" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">土壤肥力分布</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={fertilityPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name}肥力 ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {fertilityPieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [value + ' 块', '地块数']}
                    />
                    <Legend
                      formatter={(value) => value + '肥力'}
                      wrapperStyle={{ color: '#9CA3AF' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">地块详细数据表</h3>
            <DataTable<FieldStatsData>
              columns={tableColumns}
              data={filteredData}
              pagination={false}
              stripe
              bordered
            />
          </div>
        </div>
      )}
    </div>
  )
}
