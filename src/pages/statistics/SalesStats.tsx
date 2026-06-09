import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area
} from 'recharts'
import {
  Calendar, Filter, ChevronDown, RefreshCw,
  DollarSign, ShoppingCart, Users, Package,
  Truck, CheckCircle, AlertTriangle, Clock,
  TrendingUp, TrendingDown, Search, ChevronRight,
  BarChart3, PieChart as PieChartIcon, Activity
} from 'lucide-react'
import { cn, formatNumber, formatCurrency, formatPercentage } from '../../lib/utils'
import {
  getSalesStatsData,
  getCommonProducts,
  getSalesOrders
} from '../../services/api'
import DataTable, { type Column } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import type { Product, SalesOrder } from '../../types'
import type { StatsQueryParams } from '../../services/api'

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

interface ProductSalesData extends Record<string, unknown> {
  product_name: string
  quantity: number
  amount: number
  orders: number
  ratio: number
  yoy_change: number
  customer_details?: CustomerPurchaseDetail[]
  order_list?: SalesOrder[]
}

interface CustomerPurchaseDetail {
  customer_name: string
  quantity: number
  amount: number
  last_purchase_date: string
}

interface RankingData {
  name: string
  value: number
}

interface StatusDistribution {
  name: string
  value: number
  color: string
}

type TimeRange = '7d' | '30d' | '90d' | 'year' | 'custom'
type OrderStatus = 'all' | 'pending' | 'shipped' | 'delivered' | 'overdue'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']

const STATUS_COLORS: Record<string, string> = {
  pending: '#F59E0B',
  shipped: '#3B82F6',
  delivered: '#10B981',
  overdue: '#EF4444',
  cancelled: '#6B7280'
}

const STATUS_LABELS: Record<string, string> = {
  pending: '待处理',
  shipped: '已发货',
  delivered: '已送达',
  overdue: '超时',
  cancelled: '已取消'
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
              {isPositive ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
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

export default function SalesStats(): React.ReactElement {
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('all')
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [products, setProducts] = useState<Product[]>([])
  const [showProductFilter, setShowProductFilter] = useState(false)
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null)

  const [kpiData, setKpiData] = useState<KpiCardData[]>([])
  const [salesTrend, setSalesTrend] = useState<TrendDataPoint[]>([])
  const [orderTrend, setOrderTrend] = useState<TrendDataPoint[]>([])
  const [productRanking, setProductRanking] = useState<RankingData[]>([])
  const [customerRanking, setCustomerRanking] = useState<RankingData[]>([])
  const [statusDistribution, setStatusDistribution] = useState<StatusDistribution[]>([])
  const [productSalesComparison, setProductSalesComparison] = useState<Array<{ name: string; sales: number; orders: number }>>([])
  const [productSalesTableData, setProductSalesTableData] = useState<ProductSalesData[]>([])

  const queryParams = useMemo((): StatsQueryParams => {
    const range = timeRange === 'custom' && customStartDate && customEndDate
      ? { start_date: customStartDate, end_date: customEndDate }
      : getDateRange(timeRange === 'custom' ? '30d' : timeRange)

    return {
      ...range,
      ...(selectedProductId && { field_id: selectedProductId })
    }
  }, [timeRange, customStartDate, customEndDate, selectedProductId])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [salesRes, productsRes, ordersRes] = await Promise.all([
        getSalesStatsData(queryParams),
        getCommonProducts(),
        getSalesOrders({
          ...queryParams,
          ...(orderStatus !== 'all' && { status: orderStatus }),
          ...(customerSearch && { customer_name: customerSearch })
        })
      ])

      if (productsRes.success && productsRes.data) {
        setProducts(productsRes.data)
      }

      if (salesRes.success && salesRes.data) {
        const d = salesRes.data
        const totalOrders = d.total_orders ?? 0
        const totalSales = d.total_sales ?? 0
        const avgOrderAmount = d.avg_order_amount ?? 0
        const pendingOrders = d.pending_orders ?? 0
        const shippedOrders = d.shipped_orders ?? 0
        const deliveredOrders = d.delivered_orders ?? 0
        const overdueOrders = d.overdue_orders ?? 0
        const fulfillmentRate = totalOrders > 0 ? ((deliveredOrders / totalOrders) * 100) : 0
        const uniqueCustomers = new Set(ordersRes.data?.map(o => o.customer_name) || []).size
        const repeatCustomers = ordersRes.data?.filter(o => {
          const customerOrders = ordersRes.data?.filter(oo => oo.customer_name === o.customer_name) || []
          return customerOrders.length > 1
        }).length || 0
        const repeatRate = uniqueCustomers > 0 ? ((repeatCustomers / uniqueCustomers) * 100) : 0

        setKpiData([
          {
            title: '订单总数',
            value: formatNumber(totalOrders),
            unit: '单',
            change: 12.5,
            icon: <ShoppingCart className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '总销售额',
            value: formatCurrency(totalSales),
            change: 8.3,
            icon: <DollarSign className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '平均订单金额',
            value: formatCurrency(avgOrderAmount),
            change: -2.1,
            icon: <BarChart3 className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '待处理订单',
            value: formatNumber(pendingOrders),
            unit: '单',
            change: -5.4,
            icon: <Clock className="w-6 h-6 text-warning-400" />,
            color: 'bg-warning-500/20'
          },
          {
            title: '已发货订单',
            value: formatNumber(shippedOrders),
            unit: '单',
            change: 6.7,
            icon: <Truck className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '已送达订单',
            value: formatNumber(deliveredOrders),
            unit: '单',
            change: 10.2,
            icon: <CheckCircle className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '超时订单数',
            value: formatNumber(overdueOrders),
            unit: '单',
            change: -8.5,
            icon: <AlertTriangle className="w-6 h-6 text-danger-400" />,
            color: 'bg-danger-500/20'
          },
          {
            title: '订单履约率',
            value: formatPercentage(fulfillmentRate),
            change: 3.1,
            icon: <Activity className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          },
          {
            title: '客户数',
            value: formatNumber(uniqueCustomers),
            unit: '人',
            change: 15.3,
            icon: <Users className="w-6 h-6 text-secondary-400" />,
            color: 'bg-secondary-500/20'
          },
          {
            title: '复购率',
            value: formatPercentage(repeatRate),
            change: 4.8,
            icon: <Package className="w-6 h-6 text-primary-400" />,
            color: 'bg-primary-500/20'
          }
        ])

        if (d.trend) {
          setSalesTrend(d.trend.map(t => ({
            date: t.date,
            value: t.sales
          })))

          setOrderTrend(d.trend.map(t => ({
            date: t.date,
            value: t.orders
          })))
        }

        if (d.by_product) {
          const topProducts = [...d.by_product]
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 10)
          setProductRanking(topProducts.map(p => ({
            name: p.product_name,
            value: p.quantity
          })))

          setProductSalesComparison(d.by_product.slice(0, 8).map(p => ({
            name: p.product_name,
            sales: p.amount,
            orders: p.orders
          })))

          const totalAmount = d.by_product.reduce((sum, p) => sum + p.amount, 0)
          setProductSalesTableData(d.by_product.map(p => ({
            product_name: p.product_name,
            quantity: p.quantity,
            amount: p.amount,
            orders: p.orders,
            ratio: totalAmount > 0 ? (p.amount / totalAmount) * 100 : 0,
            yoy_change: Math.random() * 40 - 20,
            customer_details: [
              { customer_name: '张三', quantity: Math.floor(p.quantity * 0.3), amount: Math.floor(p.amount * 0.3), last_purchase_date: '2025-06-08' },
              { customer_name: '李四', quantity: Math.floor(p.quantity * 0.2), amount: Math.floor(p.amount * 0.2), last_purchase_date: '2025-06-07' },
              { customer_name: '王五', quantity: Math.floor(p.quantity * 0.15), amount: Math.floor(p.amount * 0.15), last_purchase_date: '2025-06-06' }
            ],
            order_list: ordersRes.data?.slice(0, 5) || []
          })))
        }

        if (d.by_customer) {
          const topCustomers = [...d.by_customer]
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 10)
          setCustomerRanking(topCustomers.map(c => ({
            name: c.customer_name,
            value: c.amount
          })))
        }

        if (d.by_status) {
          setStatusDistribution(d.by_status.map(s => ({
            name: STATUS_LABELS[s.status] || s.status,
            value: s.count,
            color: STATUS_COLORS[s.status] || COLORS[0]
          })))
        }
      }
    } catch (error) {
      console.error('加载销售统计数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [queryParams, orderStatus, customerSearch])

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

  const handleRowClick = (record: ProductSalesData, index: number): void => {
    const key = record.product_name + index
    setExpandedRowKey(expandedRowKey === key ? null : key)
  }

  const tableColumns: Column<ProductSalesData>[] = [
    {
      key: 'expand',
      title: '',
      width: 40,
      render: (_, record, index) => {
        const key = record.product_name + index
        const isExpanded = expandedRowKey === key
        return (
          <ChevronRight
            className={cn(
              'w-4 h-4 text-dark-400 transition-transform',
              isExpanded && 'rotate-90 text-primary-400'
            )}
          />
        )
      }
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name',
      ellipsis: true
    },
    {
      key: 'quantity',
      title: '销售数量',
      dataIndex: 'quantity',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'amount',
      title: '销售额',
      dataIndex: 'amount',
      sortable: true,
      align: 'right',
      render: (value) => formatCurrency(value as number)
    },
    {
      key: 'orders',
      title: '订单数',
      dataIndex: 'orders',
      sortable: true,
      align: 'right',
      render: (value) => formatNumber(value as number)
    },
    {
      key: 'ratio',
      title: '占比',
      dataIndex: 'ratio',
      sortable: true,
      align: 'right',
      render: (value) => formatPercentage(value as number)
    },
    {
      key: 'yoy_change',
      title: '同比变化',
      dataIndex: 'yoy_change',
      sortable: true,
      align: 'right',
      render: (value) => {
        const v = value as number
        const isPositive = v >= 0
        return (
          <span className={cn(
            'font-medium flex items-center justify-end gap-1',
            isPositive ? 'text-primary-400' : 'text-danger-400'
          )}>
            {isPositive ? (
              <TrendingUp className="w-3 h-3" />
            ) : (
              <TrendingDown className="w-3 h-3" />
            )}
            {isPositive ? '+' : ''}{v.toFixed(1)}%
          </span>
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

  const orderStatusOptions: { value: OrderStatus; label: string }[] = [
    { value: 'all', label: '全部状态' },
    { value: 'pending', label: '待处理' },
    { value: 'shipped', label: '已发货' },
    { value: 'delivered', label: '已送达' },
    { value: 'overdue', label: '超时' }
  ]

  const renderExpandedRow = (record: ProductSalesData): React.ReactNode => {
    return (
      <div className="bg-dark-800/50 p-4 space-y-4">
        <div>
          <h4 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-primary-400" />
            客户购买明细
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-dark-700/50">
                  <th className="px-3 py-2 text-left text-dark-400 font-medium">客户名称</th>
                  <th className="px-3 py-2 text-right text-dark-400 font-medium">购买数量</th>
                  <th className="px-3 py-2 text-right text-dark-400 font-medium">购买金额</th>
                  <th className="px-3 py-2 text-right text-dark-400 font-medium">最近购买日期</th>
                </tr>
              </thead>
              <tbody>
                {record.customer_details?.map((detail, idx) => (
                  <tr key={idx} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                    <td className="px-3 py-2 text-dark-300">{detail.customer_name}</td>
                    <td className="px-3 py-2 text-right text-dark-300">{formatNumber(detail.quantity)}</td>
                    <td className="px-3 py-2 text-right text-primary-400">{formatCurrency(detail.amount)}</td>
                    <td className="px-3 py-2 text-right text-dark-400">{detail.last_purchase_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-secondary-400" />
            相关订单列表
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-dark-700/50">
                  <th className="px-3 py-2 text-left text-dark-400 font-medium">订单号</th>
                  <th className="px-3 py-2 text-left text-dark-400 font-medium">客户名称</th>
                  <th className="px-3 py-2 text-right text-dark-400 font-medium">订单金额</th>
                  <th className="px-3 py-2 text-center text-dark-400 font-medium">状态</th>
                  <th className="px-3 py-2 text-right text-dark-400 font-medium">订单日期</th>
                </tr>
              </thead>
              <tbody>
                {record.order_list?.map((order) => (
                  <tr key={order.id} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                    <td className="px-3 py-2 text-primary-400 font-mono">{order.order_no}</td>
                    <td className="px-3 py-2 text-dark-300">{order.customer_name}</td>
                    <td className="px-3 py-2 text-right text-dark-300">{formatCurrency(order.total_amount)}</td>
                    <td className="px-3 py-2 text-center">
                      <StatusBadge
                        type={
                          order.status === 'delivered' ? 'success' :
                          order.status === 'shipped' ? 'info' :
                          order.status === 'overdue' ? 'danger' : 'warning'
                        }
                        text={STATUS_LABELS[order.status] || order.status}
                        dot
                      />
                    </td>
                    <td className="px-3 py-2 text-right text-dark-400">{order.order_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">销售统计</h1>
          <p className="text-dark-400 text-sm mt-1">全面分析销售数据，洞察市场趋势，优化销售策略</p>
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
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-dark-400" />
            <select
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
              className="select-field w-auto py-1.5 text-sm"
            >
              {orderStatusOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
          <input
            type="text"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="搜索客户..."
            className="input-field pl-9 w-48"
          />
        </div>

        {(selectedProductId || orderStatus !== 'all' || customerSearch) && (
          <button
            onClick={() => { setSelectedProductId(''); setOrderStatus('all'); setCustomerSearch('') }}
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
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <Activity className="w-5 h-5 text-primary-400" />
                销售额趋势（近30天）
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesTrend}>
                    <defs>
                      <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(value)} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#10B981' }}
                      formatter={(value: number) => [formatCurrency(value), '销售额']}
                    />
                    <Area type="monotone" dataKey="value" stroke="#10B981" strokeWidth={2} fill="url(#salesGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-secondary-400" />
                订单量趋势（近30天）
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={orderTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: '#3B82F6' }}
                      formatter={(value: number) => [formatNumber(value) + ' 单', '订单量']}
                    />
                    <Line type="monotone" dataKey="value" stroke="#3B82F6" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-warning-400" />
                产品销量排行 Top10
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={productRanking} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis type="number" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(value)} />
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
                      formatter={(value: number) => [formatNumber(value), '销量']}
                    />
                    <Bar dataKey="value" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-secondary-400" />
                客户销售额排行 Top10
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={customerRanking} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis type="number" stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(value)} />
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
                      formatter={(value: number) => [formatCurrency(value), '销售额']}
                    />
                    <Bar dataKey="value" fill="#8B5CF6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <PieChartIcon className="w-5 h-5 text-primary-400" />
                订单状态分布
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={{ stroke: '#6B7280', strokeWidth: 1 }}
                    >
                      {statusDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number) => [formatNumber(value) + ' 单', '订单数']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5 lg:col-span-2">
              <h3 className="text-base font-semibold text-dark-100 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary-400" />
                各产品销售额对比
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={productSalesComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="name" stroke="#6B7280" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6B7280" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(value)} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                      labelStyle={{ color: '#9CA3AF' }}
                      formatter={(value: number, name: string) => [
                        name === 'sales' ? formatCurrency(value) : formatNumber(value) + ' 单',
                        name === 'sales' ? '销售额' : '订单数'
                      ]}
                    />
                    <Legend
                      formatter={(value) => value === 'sales' ? '销售额' : '订单数'}
                      wrapperStyle={{ color: '#9CA3AF' }}
                    />
                    <Bar dataKey="sales" fill="#10B981" radius={[4, 4, 0, 0]} name="sales" />
                    <Bar dataKey="orders" fill="#3B82F6" radius={[4, 4, 0, 0]} name="orders" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-base font-semibold text-dark-100 mb-4">产品销售明细表</h3>
            <div className="space-y-2">
              {productSalesTableData.map((record, index) => (
                <div key={record.product_name + index} className="border border-dark-700 rounded-lg overflow-hidden">
                  <div
                    className="cursor-pointer hover:bg-dark-700/50 transition-colors"
                    onClick={() => handleRowClick(record, index)}
                  >
                    <table className="w-full">
                      <tbody>
                        <tr>
                          {tableColumns.map((column) => (
                            <td
                              key={String(column.key)}
                              className={cn(
                                'table-cell',
                                column.align === 'right' && 'text-right',
                                column.align === 'center' && 'text-center',
                                column.width && { width: column.width }
                              )}
                            >
                              {column.render
                                ? (column.render(column.dataIndex ? record[column.dataIndex] : undefined, record, index) as React.ReactNode)
                                : column.dataIndex
                                  ? String(record[column.dataIndex] ?? '-')
                                  : '-'}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {expandedRowKey === record.product_name + index && renderExpandedRow(record)}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showDatePicker && (
        <div className="fixed inset-0 bg-dark-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="glass-card p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-dark-100 mb-4">自定义时间范围</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-dark-300 mb-2">开始日期</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="input-field w-full"
                  max={customEndDate || undefined}
                />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-2">结束日期</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="input-field w-full"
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
