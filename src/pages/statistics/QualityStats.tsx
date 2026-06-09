import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import {
  CheckCircle2, XCircle, AlertTriangle, TrendingUp,
  Package, Calendar, Filter, ChevronDown, RefreshCw,
  Search, ChevronRight, RotateCcw, Trash2, Clock, CheckCheck
} from 'lucide-react'
import { cn, formatNumber, formatPercentage } from '../../lib/utils'
import { getQualityStatsData, getCommonProducts, type StatsQueryParams } from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import type { Product, QualityInspection, DefectItem } from '../../types'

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
  pass_rate: number
  inspections: number
}

interface PieDataItem {
  name: string
  value: number
  color: string
}

interface ProductQualityData extends Record<string, unknown> {
  id: string
  product_name: string
  batch_no: string
  inspection_count: number
  pass_count: number
  fail_count: number
  pass_rate: number
  defect_count: number
  rework_count: number
  scrap_count: number
  inspections: QualityInspection[]
  defects: DefectItem[]
}

interface QualityStatsFull {
  total_inspections: number
  pass_count: number
  fail_count: number
  pass_rate: number
  defect_rate: number
  pending_defects: number
  handled_defects: number
  rework_rate: number
  scrap_rate: number
  by_type: Array<{ defect_type: string; count: number; percentage: number }>
  by_severity: Array<{ severity: string; count: number; percentage: number }>
  by_handling: Array<{ handling_method: string; count: number; percentage: number }>
  by_product: Array<{
    product_id: string
    product_name: string
    inspections: number
    pass_count: number
    fail_count: number
    pass_rate: number
    defects: number
    rework_count: number
    scrap_count: number
  }>
  trend: Array<{ date: string; inspections: number; pass_count: number; pass_rate: number }>
  product_details: Array<{
    id: string
    product_name: string
    batch_no: string
    inspection_count: number
    pass_count: number
    fail_count: number
    pass_rate: number
    defect_count: number
    rework_count: number
    scrap_count: number
    inspections: QualityInspection[]
    defects: DefectItem[]
  }>
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type InspectionType = 'all' | 'raw_material' | 'process' | 'finished'
type InspectionResult = 'all' | 'pass' | 'fail'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']
const SEVERITY_COLORS: Record<string, string> = {
  'critical': '#EF4444',
  'major': '#F59E0B',
  'minor': '#3B82F6',
  '轻微': '#3B82F6',
  '一般': '#F59E0B',
  '严重': '#EF4444'
}
const HANDLING_COLORS: Record<string, string> = {
  'rework': '#F59E0B',
  'scrap': '#EF4444',
  'sell_as_is': '#3B82F6',
  'return_to_supplier': '#8B5CF6',
  '返工': '#F59E0B',
  '报废': '#EF4444',
  '让步接收': '#3B82F6',
  '退回供应商': '#8B5CF6'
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

function PassRateProgress({ rate }: { rate: number }): React.ReactElement {
  const getColor = (): string => {
    if (rate >= 95) return 'bg-primary-500'
    if (rate >= 85) return 'bg-warning-500'
    return 'bg-danger-500'
  }

  const getTextColor = (): string => {
    if (rate >= 95) return 'text-primary-400'
    if (rate >= 85) return 'text-warning-400'
    return 'text-danger-400'
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-dark-700 rounded-full overflow-hidden min-w-[60px]">
        <div
          className={cn('h-full rounded-full transition-all duration-500', getColor())}
          style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
        />
      </div>
      <span className={cn('text-sm font-medium min-w-[50px]', getTextColor())}>
        {formatPercentage(rate)}
      </span>
    </div>
  )
}

function ExpandedRowDetail({ data }: { data: ProductQualityData }): React.ReactElement {
  return (
    <div className="p-4 bg-dark-800/50 space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary-400" />
          质检记录
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-dark-700">
                <th className="text-left py-2 px-3 text-dark-400 font-medium">质检时间</th>
                <th className="text-left py-2 px-3 text-dark-400 font-medium">质检类型</th>
                <th className="text-left py-2 px-3 text-dark-400 font-medium">质检员</th>
                <th className="text-center py-2 px-3 text-dark-400 font-medium">结果</th>
                <th className="text-left py-2 px-3 text-dark-400 font-medium">备注</th>
              </tr>
            </thead>
            <tbody>
              {data.inspections.length > 0 ? (
                data.inspections.map((inspection) => (
                  <tr key={inspection.id} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                    <td className="py-2 px-3 text-dark-300">{inspection.inspection_time}</td>
                    <td className="py-2 px-3 text-dark-300">
                      {inspection.type === 'raw_material' ? '原料质检' :
                       inspection.type === 'process' ? '过程质检' : '成品质检'}
                    </td>
                    <td className="py-2 px-3 text-dark-300">{inspection.inspector_name}</td>
                    <td className="py-2 px-3 text-center">
                      <StatusBadge
                        type={inspection.overall_result === 'pass' ? 'success' : 'danger'}
                        text={inspection.overall_result === 'pass' ? '合格' : '不合格'}
                        size="sm"
                      />
                    </td>
                    <td className="py-2 px-3 text-dark-400">{inspection.remarks || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-dark-500">暂无质检记录</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
          <XCircle className="w-4 h-4 text-danger-400" />
          不合格品列表
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-dark-700">
                <th className="text-left py-2 px-3 text-dark-400 font-medium">缺陷描述</th>
                <th className="text-left py-2 px-3 text-dark-400 font-medium">缺陷类型</th>
                <th className="text-center py-2 px-3 text-dark-400 font-medium">严重程度</th>
                <th className="text-right py-2 px-3 text-dark-400 font-medium">数量</th>
                <th className="text-left py-2 px-3 text-dark-400 font-medium">处理方式</th>
                <th className="text-center py-2 px-3 text-dark-400 font-medium">状态</th>
              </tr>
            </thead>
            <tbody>
              {data.defects.length > 0 ? (
                data.defects.map((defect) => (
                  <tr key={defect.id} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                    <td className="py-2 px-3 text-dark-300">{defect.defect_description || '-'}</td>
                    <td className="py-2 px-3 text-dark-300">{defect.defect_type || '-'}</td>
                    <td className="py-2 px-3 text-center">
                      <StatusBadge
                        type={defect.severity === 'critical' || defect.severity === '严重' ? 'danger' :
                              defect.severity === 'major' || defect.severity === '一般' ? 'warning' : 'info'}
                        text={defect.severity}
                        size="sm"
                      />
                    </td>
                    <td className="py-2 px-3 text-right text-dark-300">{formatNumber(defect.quantity)}</td>
                    <td className="py-2 px-3 text-dark-300">
                      {defect.handling_method === 'rework' ? '返工' :
                       defect.handling_method === 'scrap' ? '报废' :
                       defect.handling_method === 'sell_as_is' ? '让步接收' :
                       defect.handling_method === 'return_to_supplier' ? '退回供应商' :
                       defect.handling_method || '待处理'}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <StatusBadge
                        type={defect.status === 'pending' ? 'pending' :
                              defect.status === 'handled' ? 'success' : 'info'}
                        text={defect.status === 'pending' ? '待处理' :
                              defect.status === 'handled' ? '已处理' : defect.status}
                        size="sm"
                      />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-dark-500">暂无不合格品记录</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default function QualityStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [inspectionType, setInspectionType] = useState<InspectionType>('all')
  const [inspectionResult, setInspectionResult] = useState<InspectionResult>('all')
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [batchSearch, setBatchSearch] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [showTypeFilter, setShowTypeFilter] = useState(false)
  const [showResultFilter, setShowResultFilter] = useState(false)
  const [showProductFilter, setShowProductFilter] = useState(false)
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null)

  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [passRateTrend, setPassRateTrend] = useState<TrendDataPoint[]>([])
  const [defectTypeData, setDefectTypeData] = useState<PieDataItem[]>([])
  const [severityData, setSeverityData] = useState<PieDataItem[]>([])
  const [productPassRateData, setProductPassRateData] = useState<Array<{ name: string; pass_rate: number; inspections: number }>>([])
  const [handlingMethodData, setHandlingMethodData] = useState<PieDataItem[]>([])
  const [tableData, setTableData] = useState<ProductQualityData[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range,
      ...(selectedProductId && { field_id: selectedProductId })
    }
  }, [timeRange, customStartDate, customEndDate, selectedProductId])

  const filteredTableData = useMemo(() => {
    return tableData.filter(item => {
      if (batchSearch && !item.batch_no.toLowerCase().includes(batchSearch.toLowerCase())) {
        return false
      }
      return true
    })
  }, [tableData, batchSearch])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [qualityRes, productsRes] = await Promise.all([
        getQualityStatsData(queryParams),
        getCommonProducts()
      ])

      if (productsRes.success && productsRes.data) {
        setProducts(productsRes.data)
      }

      if (qualityRes.success && qualityRes.data) {
        const d = qualityRes.data as unknown as QualityStatsFull

        setKpiData([
          {
            title: '质检总数',
            value: formatNumber(d.total_inspections ?? 0),
            unit: '次',
            change: 5.2,
            icon: <CheckCircle2 className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '合格数',
            value: formatNumber(d.pass_count ?? 0),
            unit: '次',
            change: 6.8,
            icon: <CheckCheck className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '不合格数',
            value: formatNumber(d.fail_count ?? 0),
            unit: '次',
            change: -3.5,
            icon: <XCircle className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '合格率',
            value: formatPercentage(d.pass_rate ?? 0),
            change: 1.2,
            icon: <TrendingUp className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '缺陷率',
            value: formatPercentage(d.defect_rate ?? 0),
            change: -0.8,
            icon: <AlertTriangle className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '待处理不合格品',
            value: formatNumber(d.pending_defects ?? 0),
            unit: '件',
            change: -12.3,
            icon: <Clock className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '已处理不合格品',
            value: formatNumber(d.handled_defects ?? 0),
            unit: '件',
            change: 8.7,
            icon: <CheckCircle2 className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '返工率',
            value: formatPercentage(d.rework_rate ?? 0),
            change: -2.1,
            icon: <RotateCcw className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '报废率',
            value: formatPercentage(d.scrap_rate ?? 0),
            change: -1.5,
            icon: <Trash2 className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          }
        ])

        if (d.trend) {
          setPassRateTrend(d.trend.map(t => ({
            date: t.date,
            pass_rate: t.pass_rate,
            inspections: t.inspections
          })))
        }

        if (d.by_type) {
          setDefectTypeData(d.by_type.map((item, index) => ({
            name: item.defect_type,
            value: item.count,
            color: COLORS[index % COLORS.length]
          })))
        }

        if (d.by_severity) {
          setSeverityData(d.by_severity.map(item => ({
            name: item.severity,
            value: item.count,
            color: SEVERITY_COLORS[item.severity] || COLORS[0]
          })))
        }

        if (d.by_product) {
          setProductPassRateData(d.by_product.map(item => ({
            name: item.product_name,
            pass_rate: item.pass_rate,
            inspections: item.inspections
          })))
        }

        if (d.by_handling) {
          setHandlingMethodData(d.by_handling.map(item => ({
            name: item.handling_method === 'rework' ? '返工' :
                  item.handling_method === 'scrap' ? '报废' :
                  item.handling_method === 'sell_as_is' ? '让步接收' :
                  item.handling_method === 'return_to_supplier' ? '退回供应商' : item.handling_method,
            value: item.count,
            color: HANDLING_COLORS[item.handling_method] || COLORS[0]
          })))
        }

        if (d.product_details) {
          setTableData(d.product_details)
        } else if (d.by_product) {
          setTableData(d.by_product.map((item, index) => ({
            id: `product-${index}`,
            product_name: item.product_name,
            batch_no: `BATCH-${String(index + 1).padStart(4, '0')}`,
            inspection_count: item.inspections,
            pass_count: item.pass_count,
            fail_count: item.fail_count,
            pass_rate: item.pass_rate,
            defect_count: item.defects,
            rework_count: item.rework_count,
            scrap_count: item.scrap_count,
            inspections: [],
            defects: []
          })))
        }
      }
    } catch (error) {
      console.error('加载质量统计数据失败:', error)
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

  const handleRowClick = (record: ProductQualityData): void => {
    setExpandedRowId(expandedRowId === record.id ? null : record.id)
  }

  const tableColumns: Column<ProductQualityData>[] = [
    {
      key: 'expand',
      title: '',
      width: 40,
      render: (_, record) => (
        <ChevronRight
          className={cn(
            'w-4 h-4 text-dark-400 transition-transform duration-200',
            expandedRowId === record.id && 'rotate-90'
          )}
        />
      )
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name',
      ellipsis: true
    },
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
      key: 'inspection_count',
      title: '质检次数',
      dataIndex: 'inspection_count',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'pass_count',
      title: '合格数',
      dataIndex: 'pass_count',
      sortable: true,
      align: 'right',
      render: (value) => <span className="text-primary-400">{formatNumber(value as number)}</span>
    },
    {
      key: 'fail_count',
      title: '不合格数',
      dataIndex: 'fail_count',
      sortable: true,
      align: 'right',
      render: (value) => <span className="text-danger-400">{formatNumber(value as number)}</span>
    },
    {
      key: 'pass_rate',
      title: '合格率',
      dataIndex: 'pass_rate',
      sortable: true,
      width: 180,
      render: (value) => <PassRateProgress rate={value as number} />
    },
    {
      key: 'defect_count',
      title: '缺陷数',
      dataIndex: 'defect_count',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'rework_count',
      title: '返工数',
      dataIndex: 'rework_count',
      sortable: true,
      align: 'right',
      render: (value) => <span className="text-warning-400">{formatNumber(value as number)}</span>
    },
    {
      key: 'scrap_count',
      title: '报废数',
      dataIndex: 'scrap_count',
      sortable: true,
      align: 'right',
      render: (value) => <span className="text-danger-400">{formatNumber(value as number)}</span>
    }
  ]

  const timeRangeOptions: { value: TimeRange; label: string }[] = [
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: '90d', label: '近90天' },
    { value: 'year', label: '本年' },
    { value: 'custom', label: '自定义' }
  ]

  const typeOptions: { value: InspectionType; label: string }[] = [
    { value: 'all', label: '全部类型' },
    { value: 'raw_material', label: '原料质检' },
    { value: 'process', label: '过程质检' },
    { value: 'finished', label: '成品质检' }
  ]

  const resultOptions: { value: InspectionResult; label: string }[] = [
    { value: 'all', label: '全部结果' },
    { value: 'pass', label: '合格' },
    { value: 'fail', label: '不合格' }
  ]

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">质量统计</h1>
          <p className="text-dark-400 text-sm mt-1">全面分析质检数据，监控产品质量趋势</p>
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
            {typeOptions.find(t => t.value === inspectionType)?.label || '质检类型'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showTypeFilter && 'rotate-180')} />
          </button>
          {showTypeFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20">
              {typeOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => { setInspectionType(option.value); setShowTypeFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    inspectionType === option.value && 'text-primary-400 bg-primary-900/20'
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
            onClick={() => setShowResultFilter(!showResultFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            {resultOptions.find(r => r.value === inspectionResult)?.label || '质检结果'}
            <ChevronDown className={cn('w-4 h-4 transition-transform', showResultFilter && 'rotate-180')} />
          </button>
          {showResultFilter && (
            <div className="absolute top-full left-0 mt-2 w-40 bg-dark-800 border border-dark-700 rounded-lg shadow-lg z-20">
              {resultOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => { setInspectionResult(option.value); setShowResultFilter(false) }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-dark-700 transition-colors',
                    inspectionResult === option.value && 'text-primary-400 bg-primary-900/20'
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
            onClick={() => setShowProductFilter(!showProductFilter)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-dark-800 text-dark-300 hover:bg-dark-700 border border-dark-700 rounded-lg transition-colors"
          >
            <Package className="w-4 h-4" />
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

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
          <input
            type="text"
            value={batchSearch}
            onChange={(e) => setBatchSearch(e.target.value)}
            placeholder="搜索批次号..."
            className="input-field pl-9 w-44"
          />
        </div>

        {(selectedProductId || batchSearch || inspectionType !== 'all' || inspectionResult !== 'all') && (
          <button
            onClick={() => {
              setSelectedProductId('')
              setBatchSearch('')
              setInspectionType('all')
              setInspectionResult('all')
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
            {Array.from({ length: 9 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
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
              <h3 className="text-base font-semibold text-dark-100 mb-4">合格率趋势（近30天）</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={passRateTrend}>
                    <defs>
                      <linearGradient id="passRateGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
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
                      itemStyle={{ color: '#10B981' }}
                      formatter={(value: number) => [formatPercentage(value), '合格率']}
                    />
                    <Line
                      type="monotone"
                      dataKey="pass_rate"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ fill: '#10B981', r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">各产品合格率对比</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={productPassRateData} layout="vertical">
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
                      formatter={(value: number) => [formatPercentage(value), '合格率']}
                    />
                    <Bar dataKey="pass_rate" radius={[0, 4, 4, 0]}>
                      {productPassRateData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.pass_rate >= 95 ? '#10B981' : entry.pass_rate >= 85 ? '#F59E0B' : '#EF4444'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">缺陷类型分布</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={defectTypeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {defectTypeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 件', '数量']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">严重程度分布</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={severityData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {severityData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 件', '数量']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4">不合格品处理方式分布</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={handlingMethodData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {handlingMethodData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 件', '数量']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">产品批次质量明细表</h3>
            <p className="text-sm text-dark-400 mb-4">点击表格行可展开查看详细质检记录和不合格品列表</p>
            {filteredTableData.map((record) => (
              <div key={record.id} className="border border-dark-700 rounded-lg mb-2 overflow-hidden">
                <div
                  className={cn(
                    'grid grid-cols-10 gap-4 px-4 py-3 cursor-pointer hover:bg-dark-700/50 transition-colors',
                    'items-center text-sm'
                  )}
                  onClick={() => handleRowClick(record)}
                >
                  <div className="col-span-1 flex items-center justify-center">
                    <ChevronRight
                      className={cn(
                        'w-4 h-4 text-dark-400 transition-transform duration-200',
                        expandedRowId === record.id && 'rotate-90'
                      )}
                    />
                  </div>
                  <div className="col-span-2 text-dark-200 truncate">{record.product_name}</div>
                  <div className="col-span-1 font-mono text-primary-400">{record.batch_no}</div>
                  <div className="col-span-1 text-right text-dark-200">{formatNumber(record.inspection_count)}</div>
                  <div className="col-span-1 text-right text-primary-400">{formatNumber(record.pass_count)}</div>
                  <div className="col-span-1 text-right text-danger-400">{formatNumber(record.fail_count)}</div>
                  <div className="col-span-1">
                    <PassRateProgress rate={record.pass_rate} />
                  </div>
                  <div className="col-span-1 text-right text-dark-200">{formatNumber(record.defect_count)}</div>
                </div>
                <div className="grid grid-cols-10 gap-4 px-4 py-2 bg-dark-800/30 border-t border-dark-700 text-sm">
                  <div className="col-span-1" />
                  <div className="col-span-6 text-dark-400 text-xs">
                    <span className="inline-flex items-center gap-4">
                      <span>返工数: <span className="text-warning-400 font-medium">{formatNumber(record.rework_count)}</span></span>
                      <span>报废数: <span className="text-danger-400 font-medium">{formatNumber(record.scrap_count)}</span></span>
                    </span>
                  </div>
                </div>
                {expandedRowId === record.id && <ExpandedRowDetail data={record} />}
              </div>
            ))}
            {filteredTableData.length === 0 && (
              <div className="text-center py-12 text-dark-500">暂无数据</div>
            )}
          </div>
        </div>
      )}

      {showDatePicker && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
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
