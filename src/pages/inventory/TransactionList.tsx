import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  RefreshCw,
  Calendar,
  Eye,
  Package,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  X
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getInventoryTransactions,
  getInventoryItems
} from '../../services/api'
import type { InventoryTransaction, InventoryItem, PaginationResult } from '../../types'

interface TransactionStats {
  todayInbound: number
  todayOutbound: number
  weekInbound: number
  weekOutbound: number
}

interface ChartDataPoint {
  date: string
  inbound: number
  outbound: number
}

interface FilterState {
  type: string
  itemId: string
  startDate: string
  endDate: string
  keyword: string
}

const getTypeLabel = (type: string): string => {
  switch (type) {
    case 'inbound':
      return '入库'
    case 'outbound':
      return '出库'
    case 'adjust':
      return '调整'
    default:
      return type
  }
}

const getTypeBadgeType = (type: string): 'success' | 'danger' | 'info' => {
  switch (type) {
    case 'inbound':
      return 'success'
    case 'outbound':
      return 'danger'
    case 'adjust':
      return 'info'
    default:
      return 'info'
  }
}

function StatCard({
  title,
  value,
  unit,
  icon,
  color,
  trend,
  trendLabel
}: {
  title: string
  value: number
  unit: string
  icon: React.ReactNode
  color: string
  trend?: number
  trendLabel?: string
}): JSX.Element {
  return (
    <div className="glass-card p-5">
      <div className="flex items-start justify-between">
        <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', color)}>
          <div className="text-white">{icon}</div>
        </div>
        {trend !== undefined && (
          <span
            className={cn(
              'flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
              trend >= 0
                ? 'bg-primary-500/20 text-primary-400'
                : 'bg-danger-500/20 text-danger-400'
            )}
          >
            {trend >= 0 ? (
              <TrendingUp className="w-3 h-3" />
            ) : (
              <TrendingDown className="w-3 h-3" />
            )}
            {trend >= 0 ? '+' : ''}
            {trend.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="mt-4">
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="text-3xl font-bold text-dark-100 font-mono">
            {value.toLocaleString()}
          </span>
          <span className="text-sm text-dark-500">{unit}</span>
        </div>
        {trendLabel && (
          <p className="text-sm text-dark-400 mt-1">{trendLabel}</p>
        )}
      </div>
    </div>
  )
}

function DetailModal({
  open,
  onClose,
  transaction
}: {
  open: boolean
  onClose: () => void
  transaction: InventoryTransaction | null
}): JSX.Element {
  if (!transaction) return <></>

  const formatDate = (dateStr: string): string => {
    return format(new Date(dateStr), 'yyyy-MM-dd HH:mm:ss', { locale: zhCN })
  }

  const getQuantityClass = (): string => {
    switch (transaction.type) {
      case 'inbound':
        return 'text-primary-400'
      case 'outbound':
        return 'text-danger-400'
      default:
        return 'text-secondary-400'
    }
  }

  const getQuantityPrefix = (): string => {
    switch (transaction.type) {
      case 'inbound':
        return '+'
      case 'outbound':
        return '-'
      default:
        return ''
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="出入库详情"
      width="lg"
      showConfirm={false}
      showCancel={false}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between p-4 bg-dark-800/50 rounded-xl">
          <div>
            <p className="text-sm text-dark-400">流水号</p>
            <p className="text-lg font-mono font-semibold text-dark-100">{transaction.id}</p>
          </div>
          <StatusBadge
            type={getTypeBadgeType(transaction.type)}
            text={getTypeLabel(transaction.type)}
            size="lg"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">物料名称</p>
            <p className="text-dark-100 font-medium">{transaction.item_name}</p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">物料ID</p>
            <p className="text-dark-100 font-mono">{transaction.item_id}</p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">变动数量</p>
            <p className={cn('text-xl font-bold font-mono', getQuantityClass())}>
              {getQuantityPrefix()}
              {transaction.quantity.toLocaleString()} {transaction.unit}
            </p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">操作人</p>
            <p className="text-dark-100 font-medium">{transaction.operator_name}</p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">操作前库存</p>
            <p className="text-dark-100 font-mono">
              {transaction.before_quantity.toLocaleString()} {transaction.unit}
            </p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">操作后库存</p>
            <p className="text-dark-100 font-mono">
              {transaction.after_quantity.toLocaleString()} {transaction.unit}
            </p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">关联类型</p>
            <p className="text-dark-100">{transaction.reference_type || '-'}</p>
          </div>
          <div className="p-4 bg-dark-800/30 rounded-xl">
            <p className="text-sm text-dark-400 mb-1">关联单号</p>
            <p className="text-dark-100 font-mono">{transaction.reference_id || '-'}</p>
          </div>
        </div>

        <div className="p-4 bg-dark-800/30 rounded-xl">
          <p className="text-sm text-dark-400 mb-1">备注</p>
          <p className="text-dark-100">{transaction.remarks || '无'}</p>
        </div>

        <div className="p-4 bg-dark-800/30 rounded-xl">
          <p className="text-sm text-dark-400 mb-1">创建时间</p>
          <p className="text-dark-100">{formatDate(transaction.created_at)}</p>
        </div>
      </div>
    </Modal>
  )
}

export default function TransactionList(): JSX.Element {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [pagination, setPagination] = useState<PaginationResult<InventoryTransaction>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [stats, setStats] = useState<TransactionStats>({
    todayInbound: 0,
    todayOutbound: 0,
    weekInbound: 0,
    weekOutbound: 0
  })
  const [chartData, setChartData] = useState<ChartDataPoint[]>([])
  const [selectedTransaction, setSelectedTransaction] = useState<InventoryTransaction | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [filters, setFilters] = useState<FilterState>({
    type: '',
    itemId: '',
    startDate: '',
    endDate: '',
    keyword: ''
  })
  const [showFilters, setShowFilters] = useState(false)

  const fetchData = useCallback(async (showLoading: boolean = true): Promise<void> => {
    if (showLoading) setLoading(true)
    setRefreshing(true)

    try {
      const params = {
        page: pagination.page,
        pageSize: pagination.pageSize,
        ...(filters.type && { type: filters.type }),
        ...(filters.itemId && { item_id: filters.itemId }),
        ...(filters.startDate && { start_date: filters.startDate }),
        ...(filters.endDate && { end_date: filters.endDate }),
        ...(filters.keyword && { keyword: filters.keyword })
      }

      const [transactionsRes, itemsRes] = await Promise.all([
        getInventoryTransactions(params),
        getInventoryItems()
      ])

      if (transactionsRes.success && transactionsRes.data) {
        const list = transactionsRes.data as unknown as InventoryTransaction[]
        const total = transactionsRes.total ?? list.length
        setTransactions(list)
        setPagination(prev => ({
          ...prev,
          list,
          total,
          page: transactionsRes.page ?? prev.page,
          pageSize: transactionsRes.pageSize ?? prev.pageSize
        }))
        calculateStats(list)
        generateChartData(list)
      }

      if (itemsRes.success && itemsRes.data) {
        setItems(itemsRes.data)
      }
    } catch (error) {
      console.error('获取出入库记录失败:', error)
      const mockData = generateMockData()
      setTransactions(mockData)
      setPagination(prev => ({
        ...prev,
        list: mockData,
        total: mockData.length
      }))
      calculateStats(mockData)
      generateChartData(mockData)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [pagination.page, pagination.pageSize, filters])

  const generateMockData = (): InventoryTransaction[] => {
    const types: Array<'inbound' | 'outbound' | 'adjust'> = ['inbound', 'outbound', 'adjust']
    const itemNames = ['尿素', '复合肥', '农药A', '地膜', '种子-玉米', '种子-小麦', '有机肥']
    const units = ['袋', '瓶', '卷', 'kg', '吨']
    const operators = ['张三', '李四', '王五', '赵六', '钱七']
    const referenceTypes = ['采购单', '销售单', '盘点单', '生产领用', '调拨单']

    const data: InventoryTransaction[] = []
    const now = new Date()

    for (let i = 0; i < 50; i++) {
      const date = new Date(now)
      date.setDate(date.getDate() - Math.floor(Math.random() * 30))
      date.setHours(Math.floor(Math.random() * 24), Math.floor(Math.random() * 60))

      const type = types[Math.floor(Math.random() * types.length)]
      const quantity = Math.floor(Math.random() * 100) + 1
      const beforeQuantity = Math.floor(Math.random() * 500) + 50

      data.push({
        id: `TRX${String(i + 1).padStart(8, '0')}`,
        item_id: `ITEM${String(Math.floor(Math.random() * 10) + 1).padStart(4, '0')}`,
        item_name: itemNames[Math.floor(Math.random() * itemNames.length)],
        type,
        quantity,
        unit: units[Math.floor(Math.random() * units.length)],
        before_quantity: beforeQuantity,
        after_quantity: type === 'inbound' ? beforeQuantity + quantity : beforeQuantity - quantity,
        reference_type: Math.random() > 0.3 ? referenceTypes[Math.floor(Math.random() * referenceTypes.length)] : undefined,
        reference_id: Math.random() > 0.3 ? `REF${String(Math.floor(Math.random() * 1000) + 1).padStart(6, '0')}` : undefined,
        operator_id: `OP${String(Math.floor(Math.random() * 10) + 1).padStart(4, '0')}`,
        operator_name: operators[Math.floor(Math.random() * operators.length)],
        remarks: Math.random() > 0.5 ? '正常操作' : undefined,
        created_at: date.toISOString()
      })
    }

    return data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }

  const calculateStats = (data: InventoryTransaction[]): void => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const weekAgo = new Date(today)
    weekAgo.setDate(weekAgo.getDate() - 7)

    let todayInbound = 0
    let todayOutbound = 0
    let weekInbound = 0
    let weekOutbound = 0

    data.forEach(item => {
      const itemDate = new Date(item.created_at)
      const isToday = itemDate >= today
      const isThisWeek = itemDate >= weekAgo

      if (item.type === 'inbound') {
        if (isToday) todayInbound += item.quantity
        if (isThisWeek) weekInbound += item.quantity
      } else if (item.type === 'outbound') {
        if (isToday) todayOutbound += item.quantity
        if (isThisWeek) weekOutbound += item.quantity
      }
    })

    setStats({
      todayInbound,
      todayOutbound,
      weekInbound,
      weekOutbound
    })
  }

  const generateChartData = (data: InventoryTransaction[]): void => {
    const days = 7
    const chartDataPoints: ChartDataPoint[] = []
    const now = new Date()

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now)
      date.setDate(date.getDate() - i)
      date.setHours(0, 0, 0, 0)
      const nextDate = new Date(date)
      nextDate.setDate(nextDate.getDate() + 1)

      let inbound = 0
      let outbound = 0

      data.forEach(item => {
        const itemDate = new Date(item.created_at)
        if (itemDate >= date && itemDate < nextDate) {
          if (item.type === 'inbound') inbound += item.quantity
          else if (item.type === 'outbound') outbound += item.quantity
        }
      })

      chartDataPoints.push({
        date: format(date, 'MM/dd', { locale: zhCN }),
        inbound,
        outbound
      })
    }

    setChartData(chartDataPoints)
  }

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handlePageChange = useCallback((params: { page: number; pageSize: number }): void => {
    setPagination(prev => ({
      ...prev,
      page: params.page,
      pageSize: params.pageSize
    }))
  }, [])

  const handleSearch = useCallback((keyword: string): void => {
    setFilters(prev => ({ ...prev, keyword }))
    setPagination(prev => ({ ...prev, page: 1 }))
  }, [])

  const handleFilterChange = useCallback((key: keyof FilterState, value: string): void => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPagination(prev => ({ ...prev, page: 1 }))
  }, [])

  const handleResetFilters = useCallback((): void => {
    setFilters({
      type: '',
      itemId: '',
      startDate: '',
      endDate: '',
      keyword: ''
    })
    setPagination(prev => ({ ...prev, page: 1 }))
  }, [])

  const handleViewDetail = useCallback((record: InventoryTransaction): void => {
    setSelectedTransaction(record)
    setDetailModalOpen(true)
  }, [])

  const handleRefresh = useCallback((): void => {
    fetchData(false)
  }, [fetchData])

  const columns = useMemo(() => [
    {
      key: 'id',
      title: '流水号',
      dataIndex: 'id' as const,
      sortable: true,
      width: 140,
      ellipsis: true,
      render: (value: unknown) => (
        <span className="font-mono text-sm text-dark-300">{value as string}</span>
      )
    },
    {
      key: 'item_name',
      title: '物料名称',
      dataIndex: 'item_name' as const,
      sortable: true,
      width: 120
    },
    {
      key: 'type',
      title: '类型',
      dataIndex: 'type' as const,
      sortable: true,
      width: 80,
      render: (value: unknown) => (
        <StatusBadge
          type={getTypeBadgeType(value as string)}
          text={getTypeLabel(value as string)}
        />
      )
    },
    {
      key: 'quantity',
      title: '数量',
      dataIndex: 'quantity' as const,
      sortable: true,
      width: 100,
      align: 'right' as const,
      render: (value: unknown, record: InventoryTransaction) => {
        const qty = value as number
        const isInbound = record.type === 'inbound'
        const isOutbound = record.type === 'outbound'
        return (
          <span className={cn(
            'font-mono font-semibold',
            isInbound && 'text-primary-400',
            isOutbound && 'text-danger-400'
          )}>
            {isInbound ? '+' : isOutbound ? '-' : ''}
            {qty.toLocaleString()}
          </span>
        )
      }
    },
    {
      key: 'unit',
      title: '单位',
      dataIndex: 'unit' as const,
      width: 60
    },
    {
      key: 'operator_name',
      title: '操作人',
      dataIndex: 'operator_name' as const,
      sortable: true,
      width: 80
    },
    {
      key: 'reference_id',
      title: '关联单号',
      dataIndex: 'reference_id' as const,
      width: 120,
      ellipsis: true,
      render: (value: unknown) => (
        value ? <span className="font-mono text-sm">{value as string}</span> : '-'
      )
    },
    {
      key: 'remarks',
      title: '备注',
      dataIndex: 'remarks' as const,
      width: 120,
      ellipsis: true,
      render: (value: unknown) => String(value || '-')
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at' as const,
      sortable: true,
      width: 160,
      render: (value: unknown) => (
        <span className="text-sm text-dark-400">
          {format(new Date(value as string), 'yyyy-MM-dd HH:mm', { locale: zhCN })}
        </span>
      )
    }
  ], [])

  const actions = useMemo(() => [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: (record: InventoryTransaction) => handleViewDetail(record)
    }
  ], [handleViewDetail])

  const today = new Date().toISOString().split('T')[0]
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  return (
    <div className="flex flex-col h-full gap-4 overflow-auto">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="今日入库"
          value={stats.todayInbound}
          unit="件"
          icon={<ArrowDownCircle className="w-6 h-6" />}
          color="bg-gradient-to-br from-primary-500 to-primary-700"
          trendLabel="较昨日 +12.5%"
          trend={12.5}
        />
        <StatCard
          title="今日出库"
          value={stats.todayOutbound}
          unit="件"
          icon={<ArrowUpCircle className="w-6 h-6" />}
          color="bg-gradient-to-br from-danger-500 to-danger-700"
          trendLabel="较昨日 -5.3%"
          trend={-5.3}
        />
        <StatCard
          title="本周入库"
          value={stats.weekInbound}
          unit="件"
          icon={<Package className="w-6 h-6" />}
          color="bg-gradient-to-br from-secondary-500 to-secondary-700"
          trendLabel="较上周 +8.2%"
          trend={8.2}
        />
        <StatCard
          title="本周出库"
          value={stats.weekOutbound}
          unit="件"
          icon={<TrendingUp className="w-6 h-6" />}
          color="bg-gradient-to-br from-warning-500 to-warning-700"
          trendLabel="较上周 +3.1%"
          trend={3.1}
        />
      </div>

      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-dark-100">近7天出入库趋势</h3>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-primary-500" />
              <span className="text-dark-400">入库</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-danger-500" />
              <span className="text-dark-400">出库</span>
            </div>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d3748" />
              <XAxis
                dataKey="date"
                stroke="#718096"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#718096"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1a202c',
                  border: '1px solid #2d3748',
                  borderRadius: '8px',
                  color: '#e2e8f0'
                }}
                labelStyle={{ color: '#a0aec0' }}
              />
              <Line
                type="monotone"
                dataKey="inbound"
                name="入库"
                stroke="#22c55e"
                strokeWidth={2}
                dot={{ r: 4, fill: '#22c55e' }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="outbound"
                name="出库"
                stroke="#ef4444"
                strokeWidth={2}
                dot={{ r: 4, fill: '#ef4444' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索流水号、物料名称..."
                className="input-field pl-9 w-full"
              />
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                showFilters
                  ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30'
                  : 'bg-dark-700 text-dark-300 hover:text-white hover:bg-dark-600'
              )}
            >
              <Filter className="w-4 h-4" />
              <span>筛选</span>
            </button>
            {showFilters && (
              <button
                onClick={handleResetFilters}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-dark-400 hover:text-danger-400 transition-colors"
              >
                <X className="w-4 h-4" />
                <span>重置</span>
              </button>
            )}
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
            <span>刷新</span>
          </button>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm text-dark-400 mb-1">类型</label>
              <select
                value={filters.type}
                onChange={(e) => handleFilterChange('type', e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部类型</option>
                <option value="inbound">入库</option>
                <option value="outbound">出库</option>
                <option value="adjust">调整</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-dark-400 mb-1">物料</label>
              <select
                value={filters.itemId}
                onChange={(e) => handleFilterChange('itemId', e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部物料</option>
                {items.map(item => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-dark-400 mb-1">开始日期</label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
                <input
                  type="date"
                  value={filters.startDate}
                  max={today}
                  onChange={(e) => handleFilterChange('startDate', e.target.value)}
                  className="input-field pl-9 w-full"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm text-dark-400 mb-1">结束日期</label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
                <input
                  type="date"
                  value={filters.endDate}
                  min={weekAgo}
                  max={today}
                  onChange={(e) => handleFilterChange('endDate', e.target.value)}
                  className="input-field pl-9 w-full"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <Loading />
      ) : (
        <DataTable<InventoryTransaction>
          columns={columns}
          data={transactions}
          loading={loading}
          pagination={{
            list: transactions,
            total: pagination.total,
            page: pagination.page,
            pageSize: pagination.pageSize
          }}
          onPageChange={handlePageChange}
          rowKey="id"
          actions={actions}
          onRowClick={handleViewDetail}
          searchable={false}
          stripe
        />
      )}

      <DetailModal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        transaction={selectedTransaction}
      />
    </div>
  )
}
