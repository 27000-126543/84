import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Eye,
  Download,
  Search,
  Filter,
  X,
  FileText,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  XCircle,
  Calendar,
  RefreshCw,
  Loader2,
  Copy,
  Check,
  Hash,
  User,
  Layers,
  Activity,
  Globe,
  Clock
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getSystemLogs,
  exportSystemLogs,
  getSystemOverview,
  type LogQueryParams
} from '../../services/api'
import { cn } from '../../lib/utils'
import type { SystemLog, PaginationResult, PaginationParams, DateRangeParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const moduleOptions = [
  { value: 'auth', label: '认证', color: 'text-purple-400' },
  { value: 'fields', label: '地块', color: 'text-green-400' },
  { value: 'irrigation', label: '灌溉', color: 'text-blue-400' },
  { value: 'machinery', label: '农机', color: 'text-orange-400' },
  { value: 'inventory', label: '库存', color: 'text-yellow-400' },
  { value: 'picking', label: '采摘', color: 'text-pink-400' },
  { value: 'production', label: '生产', color: 'text-cyan-400' },
  { value: 'quality', label: '质量', color: 'text-red-400' },
  { value: 'sales', label: '销售', color: 'text-indigo-400' },
  { value: 'statistics', label: '统计', color: 'text-teal-400' },
  { value: 'system', label: '系统', color: 'text-gray-400' }
] as const

const statusOptions = [
  { value: 'success', label: '成功', type: 'success' as const },
  { value: 'failed', label: '失败', type: 'danger' as const },
  { value: 'warning', label: '警告', type: 'warning' as const }
] as const

const actionOptions = [
  { value: 'login', label: '登录' },
  { value: 'logout', label: '登出' },
  { value: 'create', label: '创建' },
  { value: 'update', label: '更新' },
  { value: 'delete', label: '删除' },
  { value: 'query', label: '查询' },
  { value: 'export', label: '导出' },
  { value: 'import', label: '导入' },
  { value: 'approve', label: '审批' },
  { value: 'reject', label: '拒绝' }
] as const

const statusMap: Record<string, { type: 'success' | 'danger' | 'warning' | 'info'; text: string }> = {
  success: { type: 'success', text: '成功' },
  failed: { type: 'danger', text: '失败' },
  warning: { type: 'warning', text: '警告' }
}

const moduleMap: Record<string, { label: string; color: string }> = {
  auth: { label: '认证', color: 'text-purple-400' },
  fields: { label: '地块', color: 'text-green-400' },
  irrigation: { label: '灌溉', color: 'text-blue-400' },
  machinery: { label: '农机', color: 'text-orange-400' },
  inventory: { label: '库存', color: 'text-yellow-400' },
  picking: { label: '采摘', color: 'text-pink-400' },
  production: { label: '生产', color: 'text-cyan-400' },
  quality: { label: '质量', color: 'text-red-400' },
  sales: { label: '销售', color: 'text-indigo-400' },
  statistics: { label: '统计', color: 'text-teal-400' },
  system: { label: '系统', color: 'text-gray-400' }
}

interface StatsCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  gradient: string
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: string
}

function StatsCard({ title, value, icon, gradient, trend, trendValue }: StatsCardProps) {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', gradient)}>
        <div className="text-white">{icon}</div>
      </div>
      <div className="flex-1">
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <div className="flex items-center gap-2">
          <p className="text-2xl font-bold text-dark-100">{value}</p>
          {trend && trendValue && (
            <span className={cn(
              'text-xs px-1.5 py-0.5 rounded',
              trend === 'up' ? 'text-danger-400 bg-danger-500/20' :
              trend === 'down' ? 'text-success-400 bg-success-500/20' :
              'text-dark-400 bg-dark-500/20'
            )}>
              {trendValue}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function JsonDisplay({ data, title }: { data: string | undefined; title: string }) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const formattedJson = useMemo(() => {
    if (!data) return null
    try {
      const parsed = JSON.parse(data)
      return JSON.stringify(parsed, null, 2)
    } catch {
      return data
    }
  }, [data])

  const handleCopy = async () => {
    if (formattedJson) {
      await navigator.clipboard.writeText(formattedJson)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  if (!data) {
    return (
      <div className="glass-card p-4">
        <p className="text-sm font-medium text-dark-300 mb-2">{title}</p>
        <p className="text-dark-500 text-sm">无数据</p>
      </div>
    )
  }

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium text-dark-300">{title}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
          >
            {expanded ? '收起' : '展开'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 transition-colors"
            title="复制"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-success-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      <pre className={cn(
        'text-xs font-mono bg-dark-900 rounded-lg p-3 overflow-auto text-dark-300 border border-dark-700',
        expanded ? 'max-h-96' : 'max-h-32'
      )}>
        <code>{formattedJson}</code>
      </pre>
    </div>
  )
}

function ModuleBadge({ module }: { module: string | undefined }) {
  if (!module) return <span className="text-dark-500">-</span>
  const config = moduleMap[module] || { label: module, color: 'text-dark-400' }
  return (
    <span className={cn('font-medium text-sm', config.color)}>
      {config.label}
    </span>
  )
}

function TruncatedText({ text, maxLength = 20 }: { text: string | undefined; maxLength?: number }) {
  if (!text) return <span className="text-dark-500">-</span>
  if (text.length <= maxLength) return <span className="text-dark-200">{text}</span>
  return (
    <span className="text-dark-200" title={text}>
      {text.slice(0, maxLength)}...
    </span>
  )
}

function LogSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card p-4 flex items-center gap-4 animate-pulse">
            <div className="w-12 h-12 rounded-xl bg-dark-700" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-24 bg-dark-700 rounded" />
              <div className="h-6 w-16 bg-dark-700 rounded" />
            </div>
          </div>
        ))}
      </div>
      <div className="glass-card p-4 animate-pulse">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-9 w-28 bg-dark-700 rounded" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-12 bg-dark-700/50 rounded" />
          ))}
        </div>
      </div>
    </div>
  )
}

interface SystemOverview {
  total_logs_today: number
  error_logs_today: number
  warning_logs_today: number
  info_logs_today: number
}

export default function LogList() {
  const [logs, setLogs] = useState<SystemLog[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<SystemLog>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })

  const [overview, setOverview] = useState<SystemOverview>({
    total_logs_today: 0,
    error_logs_today: 0,
    warning_logs_today: 0,
    info_logs_today: 0
  })
  const [overviewLoading, setOverviewLoading] = useState(true)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingLog, setViewingLog] = useState<SystemLog | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv')
  const [exportError, setExportError] = useState<string | null>(null)

  const [moduleFilter, setModuleFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [actionFilter, setActionFilter] = useState<string>('')
  const [startDate, setStartDate] = useState<string>('')
  const [endDate, setEndDate] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const fetchOverview = useCallback(async () => {
    setOverviewLoading(true)
    try {
      const response = await getSystemOverview()
      if (response.success && response.data) {
        const data = response.data as unknown as SystemOverview
        setOverview({
          total_logs_today: data.total_logs_today || 0,
          error_logs_today: data.error_logs_today || 0,
          warning_logs_today: data.warning_logs_today || 0,
          info_logs_today: data.info_logs_today || 0
        })
      }
    } catch (error) {
      console.error('获取系统概览失败:', error)
    } finally {
      setOverviewLoading(false)
    }
  }, [])

  const fetchLogs = useCallback(async (params?: LogQueryParams) => {
    setLoading(true)
    setFormError(null)
    try {
      const response = await getSystemLogs(params)
      if (response.success && response.data) {
        setLogs(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      } else {
        setFormError(response.error || '获取日志列表失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取日志列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLogs({ page: 1, pageSize: 10 })
    fetchOverview()
  }, [fetchLogs, fetchOverview])

  const stats = useMemo(() => {
    return {
      today: overview.total_logs_today,
      error: overview.error_logs_today,
      warning: overview.warning_logs_today,
      info: overview.info_logs_today
    }
  }, [overview])

  const handlePageChange = (params: PaginationParams) => {
    fetchLogs({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      module: moduleFilter || undefined,
      status: statusFilter || undefined,
      action: actionFilter || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchLogs({
      page: 1,
      pageSize: 10,
      module: moduleFilter || undefined,
      status: statusFilter || undefined,
      action: actionFilter || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      keyword: keyword || undefined
    })
  }

  const handleFilterChange = () => {
    fetchLogs({
      page: 1,
      pageSize: 10,
      module: moduleFilter || undefined,
      status: statusFilter || undefined,
      action: actionFilter || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setModuleFilter('')
    setStatusFilter('')
    setActionFilter('')
    setStartDate('')
    setEndDate('')
    setSearchKeyword('')
    fetchLogs({ page: 1, pageSize: 10 })
  }

  const handleView = async (record: SystemLog) => {
    setDetailLoading(true)
    setFormError(null)
    try {
      setViewingLog(record)
      setDetailModalOpen(true)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取日志详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleExport = async () => {
    setExportLoading(true)
    setExportError(null)
    try {
      const params: LogQueryParams & { format?: string } = {
        module: moduleFilter || undefined,
        status: statusFilter || undefined,
        action: actionFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        keyword: searchKeyword || undefined,
        format: exportFormat
      }
      const response = await exportSystemLogs(params)
      if (response.success && response.data) {
        const downloadUrl = response.data.download_url
        const link = document.createElement('a')
        link.href = downloadUrl
        link.download = response.data.filename
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setExportModalOpen(false)
      } else {
        setExportError(response.error || '导出失败')
      }
    } catch (error) {
      setExportError(error instanceof Error ? error.message : '导出失败')
    } finally {
      setExportLoading(false)
    }
  }

  const handleRefresh = () => {
    fetchLogs({
      page: pagination.page,
      pageSize: pagination.pageSize,
      module: moduleFilter || undefined,
      status: statusFilter || undefined,
      action: actionFilter || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      keyword: searchKeyword || undefined
    })
    fetchOverview()
  }

  const columns: Column<SystemLog>[] = [
    {
      key: 'id',
      title: '日志ID',
      dataIndex: 'id' as keyof SystemLog,
      sortable: true,
      width: 100,
      render: (value) => (
        <span className="font-mono text-xs text-dark-400">
          <Hash className="w-3 h-3 inline mr-1" />
          {String(value || '-').slice(0, 8)}
        </span>
      )
    },
    {
      key: 'user_name',
      title: '操作人',
      dataIndex: 'user_name' as keyof SystemLog,
      sortable: true,
      width: 100,
      render: (value) => (
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary-500/20 flex items-center justify-center">
            <User className="w-3 h-3 text-primary-400" />
          </div>
          <span className="text-dark-200">{String(value || '系统')}</span>
        </div>
      )
    },
    {
      key: 'module',
      title: '模块',
      dataIndex: 'module' as keyof SystemLog,
      sortable: true,
      width: 90,
      align: 'center',
      render: (value) => (
        <div className="flex items-center justify-center gap-1">
          <Layers className="w-3 h-3 text-dark-500" />
          <ModuleBadge module={value as string} />
        </div>
      )
    },
    {
      key: 'action',
      title: '操作',
      dataIndex: 'action' as keyof SystemLog,
      sortable: true,
      width: 90,
      align: 'center',
      render: (value) => (
        <div className="flex items-center justify-center gap-1">
          <Activity className="w-3 h-3 text-dark-500" />
          <span className="text-dark-200 text-sm">{String(value || '-')}</span>
        </div>
      )
    },
    {
      key: 'ip_address',
      title: 'IP地址',
      dataIndex: 'ip_address' as keyof SystemLog,
      sortable: true,
      width: 120,
      render: (value) => (
        <div className="flex items-center gap-1">
          <Globe className="w-3 h-3 text-dark-500" />
          <span className="font-mono text-xs text-dark-300">{String(value || '-')}</span>
        </div>
      )
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof SystemLog,
      sortable: true,
      width: 90,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    },
    {
      key: 'request_params',
      title: '请求参数',
      dataIndex: 'request_params' as keyof SystemLog,
      width: 120,
      ellipsis: true,
      render: (value) => <TruncatedText text={value as string} maxLength={15} />
    },
    {
      key: 'response_data',
      title: '响应数据',
      dataIndex: 'response_data' as keyof SystemLog,
      width: 120,
      ellipsis: true,
      render: (value) => <TruncatedText text={value as string} maxLength={15} />
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at' as keyof SystemLog,
      sortable: true,
      width: 160,
      render: (value) => (
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-dark-500" />
          <span className="text-dark-300 text-xs">
            {new Date(String(value)).toLocaleString('zh-CN')}
          </span>
        </div>
      )
    }
  ]

  const actions: Action<SystemLog>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    }
  ]

  const hasActiveFilters = moduleFilter || statusFilter || actionFilter || startDate || endDate || searchKeyword

  if ((loading && logs.length === 0) || overviewLoading) {
    return <LogSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">系统日志</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="btn-secondary flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            导出日志
          </button>
        </div>
      </div>

      {formError && (
        <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="今日日志"
          value={stats.today}
          icon={<FileText className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
        />
        <StatsCard
          title="错误日志"
          value={stats.error}
          icon={<XCircle className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-danger-500 to-danger-700"
        />
        <StatsCard
          title="警告日志"
          value={stats.warning}
          icon={<AlertTriangle className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
        />
        <StatsCard
          title="信息日志"
          value={stats.info}
          icon={<Info className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative max-w-sm flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索操作人、IP、操作描述..."
                className="input-field pl-9 w-full"
                aria-label="搜索"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'btn-secondary flex items-center gap-2',
                showFilters && 'ring-2 ring-primary-500/30'
              )}
            >
              <Filter className="w-4 h-4" />
              筛选
              {hasActiveFilters && (
                <span className="w-5 h-5 rounded-full bg-primary-600 text-white text-xs flex items-center justify-center">
                  {[moduleFilter, statusFilter, actionFilter, startDate, endDate].filter(Boolean).length}
                </span>
              )}
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 transition-colors"
                title="清除筛选"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-sm text-dark-400">
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 条日志
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">模块</label>
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部模块</option>
                {moduleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">状态</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部状态</option>
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">操作类型</label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部操作</option>
                {actionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">开始日期</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-field w-full"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">结束日期</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="input-field w-full"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-2 flex items-end">
              <button
                type="button"
                onClick={handleFilterChange}
                className="btn-primary flex items-center gap-2 w-full sm:w-auto"
              >
                <Filter className="w-4 h-4" />
                应用筛选
              </button>
            </div>
          </div>
        )}
      </div>

      <DataTable<SystemLog>
        columns={columns}
        data={logs}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无日志数据"
        stripe
        bordered
      />

      <Modal
        open={detailModalOpen}
        title="日志详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="xl"
      >
        {detailLoading ? (
          <Loading size="md" text="加载中..." />
        ) : viewingLog ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">日志ID</p>
                <p className="font-mono text-dark-100">{viewingLog.id}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">操作人</p>
                <p className="text-dark-100 font-medium">{viewingLog.user_name || '系统'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">模块</p>
                <ModuleBadge module={viewingLog.module} />
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">操作</p>
                <p className="text-dark-100 font-medium">{viewingLog.action}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">IP地址</p>
                <p className="font-mono text-dark-100">{viewingLog.ip_address || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">状态</p>
                <StatusBadge
                  type={statusMap[viewingLog.status]?.type || 'info'}
                  text={statusMap[viewingLog.status]?.text || viewingLog.status}
                  dot
                />
              </div>
            </div>

            {viewingLog.description && (
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-2">操作描述</p>
                <p className="text-dark-200">{viewingLog.description}</p>
              </div>
            )}

            {viewingLog.user_agent && (
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-2">用户代理</p>
                <p className="text-dark-300 text-sm font-mono break-all">{viewingLog.user_agent}</p>
              </div>
            )}

            {viewingLog.error_message && (
              <div className="glass-card p-4 border-l-4 border-danger-500">
                <p className="text-sm text-dark-400 mb-2">错误信息</p>
                <p className="text-danger-400 font-mono text-sm">{viewingLog.error_message}</p>
              </div>
            )}

            <JsonDisplay data={viewingLog.request_params} title="请求参数" />
            <JsonDisplay data={viewingLog.response_data} title="响应数据" />

            <div className="text-sm text-dark-400 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              创建时间：{new Date(viewingLog.created_at).toLocaleString('zh-CN')}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={exportModalOpen}
        title="导出日志"
        onClose={() => setExportModalOpen(false)}
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setExportModalOpen(false)}
              disabled={exportLoading}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={exportLoading}
              className="btn-primary flex items-center gap-2"
            >
              {exportLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  导出中...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  确认导出
                </>
              )}
            </button>
          </div>
        }
        width="lg"
      >
        <div className="space-y-4">
          {exportError && (
            <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{exportError}</span>
            </div>
          )}

          <div className="glass-card p-4">
            <p className="text-sm font-medium text-dark-300 mb-3">导出筛选条件</p>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-dark-400">模块</span>
                <span className="text-dark-200">{moduleFilter ? moduleMap[moduleFilter]?.label || moduleFilter : '全部'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-dark-400">状态</span>
                <span className="text-dark-200">{statusFilter ? statusMap[statusFilter]?.text || statusFilter : '全部'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-dark-400">操作类型</span>
                <span className="text-dark-200">{actionFilter || '全部'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-dark-400">日期范围</span>
                <span className="text-dark-200">
                  {startDate || endDate ? `${startDate || '不限'} ~ ${endDate || '不限'}` : '全部'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-dark-400">关键词</span>
                <span className="text-dark-200">{searchKeyword || '无'}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">导出格式</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setExportFormat('csv')}
                className={cn(
                  'p-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2',
                  exportFormat === 'csv'
                    ? 'border-primary-500 bg-primary-500/10 text-primary-400'
                    : 'border-dark-700 hover:border-dark-600 text-dark-300'
                )}
              >
                <FileText className="w-5 h-5" />
                <span className="font-medium">CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setExportFormat('json')}
                className={cn(
                  'p-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2',
                  exportFormat === 'json'
                    ? 'border-primary-500 bg-primary-500/10 text-primary-400'
                    : 'border-dark-700 hover:border-dark-600 text-dark-300'
                )}
              >
                <FileText className="w-5 h-5" />
                <span className="font-medium">JSON</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-dark-500">
            导出将包含当前筛选条件下的所有日志记录。预计导出数量：
            <span className="text-dark-300 font-medium"> {pagination.total} 条</span>
          </p>
        </div>
      </Modal>
    </div>
  )
}
