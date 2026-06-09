import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import {
  LayoutGrid, Sprout, Leaf, TrendingUp, DollarSign, Package, Calendar, Filter,
  ChevronDown, RefreshCw, Search, CheckCircle2, XCircle, Gauge, Clock,
  ChevronRight, ChevronDown as ChevronDownIcon, Factory, Warehouse
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import { getBatchStats, getCommonProducts } from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import type { Product } from '../../types'
import type { StatsQueryParams } from '../../services/api'

interface BatchData extends Record<string, unknown> {
  batch_no: string
  product_name: string
  field_name: string
  planting_date: string
  harvest_date: string
  expected_quantity: number
  actual_quantity: number
  processing_quantity: number
  finished_quantity: number
  total_cost: number
  unit_cost: number
  total_revenue: number
  profit: number
  quality_pass_rate: number
  production_cycle: number
  equipment_utilization: number
  timeline: Array<{ stage: string; start_date: string; end_date: string; duration: number }>
}

interface KpiCardData {
  title: string
  value: string | number
  unit?: string
  icon: React.ReactNode
  color: string
}

interface TimelineStep {
  stage: string
  icon: React.ReactNode
  color: string
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type QualityFilter = 'all' | 'pass' | 'fail'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']

const TIMELINE_STEPS: TimelineStep[] = [
  { stage: '种植', icon: <Sprout className="w-4 h-4" />, color: 'bg-primary-500' },
  { stage: '生长', icon: <Leaf className="w-4 h-4" />, color: 'bg-secondary-500' },
  { stage: '采摘', icon: <CheckCircle2 className="w-4 h-4" />, color: 'bg-warning-500' },
  { stage: '加工', icon: <Factory className="w-4 h-4" />, color: 'bg-secondary-400' },
  { stage: '质检', icon: <CheckCircle2 className="w-4 h-4" />, color: 'bg-primary-400' },
  { stage: '入库', icon: <Warehouse className="w-4 h-4" />, color: 'bg-dark-400' }
]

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
          <p className="text-2xl font-bold text-dark-100 mb-1">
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

function BatchTimeline({ timeline }: { timeline: BatchData['timeline'] }): React.ReactElement {
  return (
    <div className="py-4 px-2">
      <h4 className="text-sm font-semibold text-dark-200 mb-4">生产时间线</h4>
      <div className="relative">
        <div className="absolute top-5 left-0 right-0 h-0.5 bg-dark-700" style={{ left: '24px', right: '24px' }} />
        <div className="flex justify-between relative">
          {TIMELINE_STEPS.map((step, index) => {
            const timelineItem = timeline?.find(t => t.stage === step.stage)
            const isCompleted = !!timelineItem
            return (
              <div key={step.stage} className="flex flex-col items-center z-10">
                <div className={cn(
                  'w-12 h-12 rounded-full flex items-center justify-center border-2',
                  isCompleted
                    ? `${step.color} border-transparent text-white`
                    : 'bg-dark-800 border-dark-600 text-dark-500'
                )}>
                  {step.icon}
                </div>
                <div className="mt-2 text-center">
                  <p className={cn(
                    'text-sm font-medium',
                    isCompleted ? 'text-dark-200' : 'text-dark-500'
                  )}>
                    {step.stage}
                  </p>
                  {timelineItem && (
                    <>
                      <p className="text-xs text-dark-400 mt-1">
                        {timelineItem.start_date.slice(5)}
                      </p>
                      <p className="text-xs text-dark-500">
                        耗时 {timelineItem.duration} 天
                      </p>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function BatchStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [products, setProducts] = useState<Product[]>([])
  const [showProductFilter, setShowProductFilter] = useState(false)
  const [batchSearch, setBatchSearch] = useState('')
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('all')
  const [showQualityFilter, setShowQualityFilter] = useState(false)
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null)

  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [batchData, setBatchData] = useState<BatchData[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range,
      ...(selectedProductId && { crop_id: selectedProductId }),
      ...(batchSearch && { batch_no: batchSearch })
    }
  }, [timeRange, customStartDate, customEndDate, selectedProductId, batchSearch])

  const filteredBatchData = useMemo(() => {
    return batchData.filter(batch => {
      if (qualityFilter === 'pass') return batch.quality_pass_rate >= 85
      if (qualityFilter === 'fail') return batch.quality_pass_rate < 85
      return true
    })
  }, [batchData, qualityFilter])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [batchRes, productsRes] = await Promise.all([
        getBatchStats(queryParams),
        getCommonProducts()
      ])

      if (productsRes.success && productsRes.data) {
        setProducts(productsRes.data)
      }

      if (batchRes.success && batchRes.data) {
        const data = batchRes.data as unknown as BatchData[]
        setBatchData(data)

        const totalBatches = data.length
        const inProductionBatches = data.filter(b => !b.harvest_date || b.finished_quantity === 0).length
        const completedBatches = data.filter(b => b.harvest_date && b.finished_quantity > 0).length
        const totalOutput = data.reduce((sum, b) => sum + (b.actual_quantity || 0), 0)
        const totalRevenue = data.reduce((sum, b) => sum + (b.total_revenue || 0), 0)
        const totalCost = data.reduce((sum, b) => sum + (b.total_cost || 0), 0)
        const totalProfit = data.reduce((sum, b) => sum + (b.profit || 0), 0)
        const avgPassRate = data.length > 0
          ? data.reduce((sum, b) => sum + (b.quality_pass_rate || 0), 0) / data.length
          : 0
        const avgCycle = data.length > 0
          ? data.reduce((sum, b) => sum + (b.production_cycle || 0), 0) / data.length
          : 0
        const avgUtilization = data.length > 0
          ? data.reduce((sum, b) => sum + (b.equipment_utilization || 0), 0) / data.length
          : 0

        setKpiData([
          {
            title: '批次总数',
            value: formatNumber(totalBatches),
            unit: '批',
            icon: <LayoutGrid className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '在产批次',
            value: formatNumber(inProductionBatches),
            unit: '批',
            icon: <Sprout className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '已完成批次',
            value: formatNumber(completedBatches),
            unit: '批',
            icon: <CheckCircle2 className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总产量',
            value: formatNumber(totalOutput),
            unit: 'kg',
            icon: <Package className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '总产值',
            value: formatCurrency(totalRevenue),
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总成本',
            value: formatCurrency(totalCost),
            icon: <DollarSign className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '总利润',
            value: formatCurrency(totalProfit),
            icon: <DollarSign className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均合格率',
            value: formatPercentage(avgPassRate),
            icon: <CheckCircle2 className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均生产周期',
            value: avgCycle.toFixed(1),
            unit: '天',
            icon: <Clock className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '平均设备利用率',
            value: formatPercentage(avgUtilization),
            icon: <Gauge className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          }
        ])
      }
    } catch (error) {
      console.error('加载批次统计数据失败:', error)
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

  const handleRowClick = (record: BatchData): void => {
    setExpandedRowKey(expandedRowKey === record.batch_no ? null : record.batch_no)
  }

  const yieldChartData = useMemo(() => {
    return filteredBatchData.slice(0, 15).map(b => ({
      name: b.batch_no,
      预期: b.expected_quantity,
      实际: b.actual_quantity,
      成品: b.finished_quantity
    }))
  }, [filteredBatchData])

  const qualityChartData = useMemo(() => {
    return filteredBatchData.slice(0, 15).map(b => ({
      name: b.batch_no,
      合格率: b.quality_pass_rate
    }))
  }, [filteredBatchData])

  const cycleChartData = useMemo(() => {
    return filteredBatchData.slice(0, 15).map(b => ({
      name: b.batch_no,
      生产周期: b.production_cycle
    }))
  }, [filteredBatchData])

  const costProfitChartData = useMemo(() => {
    return filteredBatchData.slice(0, 15).map(b => ({
      name: b.batch_no,
      成本: b.total_cost,
      利润: b.profit
    }))
  }, [filteredBatchData])

  const tableColumns: Column<BatchData>[] = [
    {
      key: 'expand',
      title: '',
      width: 40,
      render: (_, record) => (
        <button
          onClick={(e) => {
            e.stopPropagation()
            handleRowClick(record)
          }}
          className="p-1 text-dark-400 hover:text-dark-200 transition-colors"
        >
          {expandedRowKey === record.batch_no ? (
            <ChevronDownIcon className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </button>
      )
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no',
      width: 130,
      render: (value) => (
        <span className="font-mono text-primary-400">{value as string}</span>
      )
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name',
      ellipsis: true,
      width: 120
    },
    {
      key: 'field_name',
      title: '种植地块',
      dataIndex: 'field_name',
      ellipsis: true,
      width: 120
    },
    {
      key: 'planting_date',
      title: '播种日期',
      dataIndex: 'planting_date',
      width: 110
    },
    {
      key: 'harvest_date',
      title: '收获日期',
      dataIndex: 'harvest_date',
      width: 110,
      render: (value) => (value as string) || '-'
    },
    {
      key: 'expected_quantity',
      title: '预期数量(kg)',
      dataIndex: 'expected_quantity',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'actual_quantity',
      title: '实际数量(kg)',
      dataIndex: 'actual_quantity',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'processing_quantity',
      title: '加工数量(kg)',
      dataIndex: 'processing_quantity',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'finished_quantity',
      title: '成品数量(kg)',
      dataIndex: 'finished_quantity',
      sortable: true,
      align: 'right',
      width: 120,
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'total_cost',
      title: '总成本(元)',
      dataIndex: 'total_cost',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'unit_cost',
      title: '单位成本(元/kg)',
      dataIndex: 'unit_cost',
      sortable: true,
      align: 'right',
      width: 130,
      render: (value) => (value as number).toFixed(2)
    },
    {
      key: 'total_revenue',
      title: '总收入(元)',
      dataIndex: 'total_revenue',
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
      key: 'quality_pass_rate',
      title: '合格率',
      dataIndex: 'quality_pass_rate',
      sortable: true,
      align: 'center',
      width: 90,
      render: (value) => {
        const rate = value as number
        return (
          <StatusBadge
            type={rate >= 95 ? 'success' : rate >= 85 ? 'warning' : 'danger'}
            text={formatPercentage(rate)}
          />
        )
      }
    },
    {
      key: 'production_cycle',
      title: '生产周期(天)',
      dataIndex: 'production_cycle',
      sortable: true,
      align: 'right',
      width: 110,
      render: (value) => (value as number).toFixed(1)
    },
    {
      key: 'equipment_utilization',
      title: '设备利用率',
      dataIndex: 'equipment_utilization',
      sortable: true,
      align: 'center',
      width: 100,
      render: (value) => formatPercentage(value as number)
    }
  ]

  const timeRangeOptions: { value: TimeRange; label: string }[] = [
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: '90d', label: '近90天' },
    { value: 'year', label: '本年' },
    { value: 'custom', label: '自定义' }
  ]

  const qualityOptions: { value: QualityFilter; label: string }[] = [
    { value: 'all', label: '全部' },
    { value: 'pass', label: '合格(≥85%)' },
    { value: 'fail', label: '不合格(<85%)' }
  ]

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">批次统计</h1>
          <p className="text-dark-400 text-sm mt-1">全方位批次数据分析，追溯生产全流程</p>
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
            onClick={() => setShowProductFilter(!showProductFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Leaf className="w-4 h-4" />
            {selectedProductId
              ? products.find(p => p.id === selectedProductId)?.name || '全部产品'
              : '全部产品'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showProductFilter && 'rotate-180')} />
          </button>
          {showProductFilter && (
            <div className="absolute top-full left-0 mt-2 w-56 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20 max-h-60 overflow-y-auto scrollbar-thin">
              <button
                onClick={() => { setSelectedProductId(''); setShowProductFilter(false) }}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                  !selectedProductId && 'text-primary-400 bg-primary-900/20'
                )}
              >
                全部产品
              </button>
              {products.map(product => (
                <button
                  key={product.id}
                  onClick={() => { setSelectedProductId(product.id); setShowProductFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    selectedProductId === product.id && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {product.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
          <input
            type="text"
            value={batchSearch}
            onChange={(e) => setBatchSearch(e.target.value)}
            placeholder="搜索批次号..."
            className="input-field pl-9 w-48"
            aria-label="搜索批次号"
          />
        </div>

        <div className="relative">
          <button
            onClick={() => setShowQualityFilter(!showQualityFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Filter className="w-4 h-4" />
            {qualityOptions.find(o => o.value === qualityFilter)?.label}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showQualityFilter && 'rotate-180')} />
          </button>
          {showQualityFilter && (
            <div className="absolute top-full left-0 mt-2 w-48 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20">
              {qualityOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => { setQualityFilter(option.value); setShowQualityFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors flex items-center gap-2',
                    qualityFilter === option.value && 'text-primary-400 bg-primary-900/20'
                  )}
                >
                  {option.value === 'all' && <Filter className="w-4 h-4" />}
                  {option.value === 'pass' && <CheckCircle2 className="w-4 h-4 text-primary-400" />}
                  {option.value === 'fail' && <XCircle className="w-4 h-4 text-danger-400" />}
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {(selectedProductId || batchSearch || qualityFilter !== 'all') && (
          <button
            onClick={() => {
              setSelectedProductId('')
              setBatchSearch('')
              setQualityFilter('all')
            }}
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
          <SkeletonChart />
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
              <h3 className="text-base font-semibold text-dark-100 mb-4">各批次产量对比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="name" stroke="#6B7280" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' kg', '']}
                    />
                    <Legend wrapperStyle={{ color: '#9CA3AF' }} />
                    <Bar dataKey="预期" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="实际" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="成品" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各批次合格率趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={qualityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="name" stroke="#6B7280" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#6B7280"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={[0, 100]}
                      tickFormatter={(value) => value + '%'}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatPercentage(value), '合格率']}
                    />
                    <Line
                      type="monotone"
                      dataKey="合格率"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ fill: '#10B981', r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">生产周期对比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cycleChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="name" stroke="#6B7280" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [value.toFixed(1) + ' 天', '生产周期']}
                    />
                    <Bar dataKey="生产周期" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">成本利润趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={costProfitChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="name" stroke="#6B7280" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatCurrency(value), '']}
                    />
                    <Legend wrapperStyle={{ color: '#9CA3AF' }} />
                    <Line type="monotone" dataKey="成本" stroke="#EF4444" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="利润" stroke="#10B981" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">批次详细数据</h3>
            {filteredBatchData.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-dark-400">暂无符合条件的数据</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredBatchData.map((record, index) => (
                  <div
                    key={record.batch_no}
                    className={cn(
                      'rounded-lg border border-dark-700 overflow-hidden transition-all',
                      index % 2 === 0 ? 'bg-dark-800/30' : 'bg-transparent',
                      'hover:bg-dark-700/50'
                    )}
                  >
                    <div
                      className="grid grid-cols-17 gap-2 px-4 py-3 cursor-pointer"
                      onClick={() => handleRowClick(record)}
                    >
                      <div className="w-10 flex items-center justify-center">
                        {expandedRowKey === record.batch_no ? (
                          <ChevronDownIcon className="w-4 h-4 text-dark-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-dark-400" />
                        )}
                      </div>
                      <div className="font-mono text-primary-400">{record.batch_no}</div>
                      <div className="truncate">{record.product_name}</div>
                      <div className="truncate">{record.field_name}</div>
                      <div>{record.planting_date}</div>
                      <div>{record.harvest_date || '-'}</div>
                      <div className="text-right">{formatNumber(record.expected_quantity)}</div>
                      <div className="text-right">{formatNumber(record.actual_quantity)}</div>
                      <div className="text-right">{formatNumber(record.processing_quantity)}</div>
                      <div className="text-right">{formatNumber(record.finished_quantity)}</div>
                      <div className="text-right">{formatCurrency(record.total_cost)}</div>
                      <div className="text-right">{record.unit_cost.toFixed(2)}</div>
                      <div className="text-right">{formatCurrency(record.total_revenue)}</div>
                      <div className={cn('text-right font-medium', record.profit >= 0 ? 'text-primary-400' : 'text-danger-400')}>
                        {formatCurrency(record.profit)}
                      </div>
                      <div className="text-center">
                        <StatusBadge
                          type={record.quality_pass_rate >= 95 ? 'success' : record.quality_pass_rate >= 85 ? 'warning' : 'danger'}
                          text={formatPercentage(record.quality_pass_rate)}
                        />
                      </div>
                      <div className="text-right">{record.production_cycle.toFixed(1)}</div>
                      <div className="text-center">{formatPercentage(record.equipment_utilization)}</div>
                    </div>
                    {expandedRowKey === record.batch_no && (
                      <div className="border-t border-dark-700 px-4">
                        <BatchTimeline timeline={record.timeline} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showDatePicker && (
        <div className="fixed inset-0 bg-dark-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-dark-800 border border-dark-700 rounded-xl p-6 w-full max-w-md shadow-2xl">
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
                className="btn-secondary px-4 py-2"
              >
                取消
              </button>
              <button
                onClick={handleCustomDateApply}
                disabled={!customStartDate || !customEndDate}
                className="btn-primary px-4 py-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
