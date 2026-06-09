import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  AlertTriangle,
  Search,
  Filter,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  Bell,
  AlertOctagon,
  AlertCircle,
  CheckCheck,
  X,
  RefreshCw,
  Package,
  History,
  MessageSquare,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import DataTable, { type Column, type Action } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import type { InventoryAlert, PaginationParams } from '../../types'
import {
  getInventoryAlerts,
  getInventoryAlertsStats,
  resolveInventoryAlert,
} from '../../services/api'

type AlertType = 'low_stock' | 'expiry' | 'quality' | 'other'
type AlertLevel = 'critical' | 'warning'
type AlertStatus = 'pending' | 'processing' | 'resolved' | 'ignored'

interface AlertStats {
  pending: number
  critical: number
  warning: number
  resolved: number
}

interface ProcessHistory {
  id: string
  action: string
  operator_name: string
  created_at: string
  notes?: string
}

const TYPE_OPTIONS: Record<AlertType, string> = {
  low_stock: '低库存',
  expiry: '即将过期',
  quality: '质量问题',
  other: '其他',
}

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待处理' },
  { value: 'processing', label: '处理中' },
  { value: 'resolved', label: '已解决' },
  { value: 'ignored', label: '已忽略' },
]

const LEVEL_OPTIONS = [
  { value: '', label: '全部级别' },
  { value: 'critical', label: '紧急' },
  { value: 'warning', label: '警告' },
]

function getStatusType(status: string): 'pending' | 'active' | 'success' | 'inactive' {
  switch (status) {
    case 'pending': return 'pending'
    case 'processing': return 'active'
    case 'resolved': return 'success'
    case 'ignored': return 'inactive'
    default: return 'pending'
  }
}

function getStatusText(status: string): string {
  switch (status) {
    case 'pending': return '待处理'
    case 'processing': return '处理中'
    case 'resolved': return '已解决'
    case 'ignored': return '已忽略'
    default: return status
  }
}

function LevelBadge({ level }: { level: string }) {
  const isCritical = level === 'critical'
  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border',
      isCritical
        ? 'bg-danger-500/20 text-danger-400 border-danger-500/30'
        : 'bg-warning-500/20 text-warning-400 border-warning-500/30'
    )}>
      {isCritical ? (
        <AlertOctagon className="w-3 h-3 mr-1" />
      ) : (
        <AlertCircle className="w-3 h-3 mr-1" />
      )}
      {isCritical ? '紧急' : '警告'}
    </span>
  )
}

interface StatCardProps {
  title: string
  count: number
  color: string
  icon: React.ReactNode
  onClick?: () => void
  active?: boolean
}

function StatCard({ title, count, color, icon, onClick, active }: StatCardProps) {
  return (
    <div
      className={cn(
        'glass-card p-4 cursor-pointer transition-all hover:-translate-y-1',
        onClick && 'hover:ring-2 hover:ring-primary-500/30',
        active && 'ring-2 ring-primary-500/50'
      )}
      onClick={onClick}
    >
      <div className="flex items-center gap-3">
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', color)}>
          <div className="text-white">{icon}</div>
        </div>
        <div>
          <p className="text-sm text-dark-400">{title}</p>
          <p className="text-2xl font-bold text-dark-100">{count}</p>
        </div>
      </div>
    </div>
  )
}

export default function AlertList() {
  const [alerts, setAlerts] = useState<InventoryAlert[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [stats, setStats] = useState<AlertStats>({
    pending: 0,
    critical: 0,
    warning: 0,
    resolved: 0,
  })
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [levelFilter, setLevelFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 })
  const [sortBy, setSortBy] = useState<string>('created_at')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<InventoryAlert[]>([])

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [resolveModalOpen, setResolveModalOpen] = useState(false)
  const [ignoreModalOpen, setIgnoreModalOpen] = useState(false)
  const [selectedAlert, setSelectedAlert] = useState<InventoryAlert | null>(null)
  const [resolveNotes, setResolveNotes] = useState('')
  const [ignoreNotes, setIgnoreNotes] = useState('')
  const [submitLoading, setSubmitLoading] = useState(false)
  const [batchMode, setBatchMode] = useState<'resolve' | 'ignore' | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const [alertsRes, statsRes] = await Promise.all([
        getInventoryAlerts({
          page: pagination.page,
          pageSize: pagination.pageSize,
          sortBy,
          sortOrder,
          ...(statusFilter && { status: statusFilter }),
          ...(levelFilter && { level: levelFilter }),
        }),
        getInventoryAlertsStats(),
      ])

      if (alertsRes.success && alertsRes.data) {
        setAlerts(alertsRes.data)
        setPagination(prev => ({
          ...prev,
          total: alertsRes.total || alertsRes.data.length,
        }))
      }

      if (statsRes.success && statsRes.data) {
        setStats({
          pending: statsRes.data.pending || 0,
          critical: statsRes.data.critical || 0,
          warning: statsRes.data.warning || 0,
          resolved: 0,
        })
      }
    } catch (error) {
      console.error('获取库存预警数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [pagination.page, pagination.pageSize, sortBy, sortOrder, statusFilter, levelFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    fetchData().finally(() => setRefreshing(false))
  }, [fetchData])

  const handlePageChange = (params: PaginationParams) => {
    if (params.page) setPagination(prev => ({ ...prev, page: params.page! }))
    if (params.pageSize) setPagination(prev => ({ ...prev, pageSize: params.pageSize! }))
    if (params.sortBy) setSortBy(params.sortBy)
    if (params.sortOrder) setSortOrder(params.sortOrder)
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
  }

  const handleSelectionChange = (keys: string[], records: InventoryAlert[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const handleViewDetail = (alert: InventoryAlert) => {
    setSelectedAlert(alert)
    setDetailModalOpen(true)
  }

  const handleResolveClick = (alert: InventoryAlert) => {
    setSelectedAlert(alert)
    setResolveNotes('')
    setBatchMode(null)
    setResolveModalOpen(true)
  }

  const handleIgnoreClick = (alert: InventoryAlert) => {
    setSelectedAlert(alert)
    setIgnoreNotes('')
    setBatchMode(null)
    setIgnoreModalOpen(true)
  }

  const handleBatchResolve = () => {
    setResolveNotes('')
    setBatchMode('resolve')
    setResolveModalOpen(true)
  }

  const handleBatchIgnore = () => {
    setIgnoreNotes('')
    setBatchMode('ignore')
    setIgnoreModalOpen(true)
  }

  const handleResolve = async () => {
    setSubmitLoading(true)
    try {
      if (batchMode === 'resolve') {
        await Promise.all(
          selectedRowKeys.map(id => resolveInventoryAlert(id))
        )
      } else if (selectedAlert) {
        await resolveInventoryAlert(selectedAlert.id)
      }
      setResolveModalOpen(false)
      setSelectedAlert(null)
      setResolveNotes('')
      setBatchMode(null)
      setSelectedRowKeys([])
      setSelectedRows([])
      fetchData()
    } catch (error) {
      console.error('处理预警失败:', error)
    } finally {
      setSubmitLoading(false)
    }
  }

  const handleIgnore = async () => {
    setSubmitLoading(true)
    try {
      setIgnoreModalOpen(false)
      setSelectedAlert(null)
      setIgnoreNotes('')
      setBatchMode(null)
      setSelectedRowKeys([])
      setSelectedRows([])
      fetchData()
    } catch (error) {
      console.error('忽略预警失败:', error)
    } finally {
      setSubmitLoading(false)
    }
  }

  const mockProcessHistory: ProcessHistory[] = useMemo(() => {
    if (!selectedAlert) return []
    return [
      {
        id: '1',
        action: '创建预警',
        operator_name: '系统',
        created_at: selectedAlert.created_at,
        notes: selectedAlert.message,
      },
      {
        id: '2',
        action: '标记为处理中',
        operator_name: '张三',
        created_at: new Date(Date.now() - 3600000).toISOString(),
        notes: '已联系采购部门补充库存',
      },
    ]
  }, [selectedAlert])

  const filteredAlerts = useMemo(() => {
    let result = [...alerts]

    if (searchKeyword) {
      const keyword = searchKeyword.toLowerCase()
      result = result.filter(a =>
        a.id.toLowerCase().includes(keyword) ||
        a.item_name.toLowerCase().includes(keyword) ||
        a.type.toLowerCase().includes(keyword) ||
        (a.message && a.message.toLowerCase().includes(keyword))
      )
    }

    return result
  }, [alerts, searchKeyword])

  const tableColumns: Column<InventoryAlert>[] = [
    {
      key: 'id',
      title: '预警编号',
      dataIndex: 'id',
      sortable: true,
      width: 120,
      ellipsis: true,
      render: (value) => (
        <span className="font-mono text-sm text-dark-300">{value as string}</span>
      ),
    },
    {
      key: 'item_name',
      title: '物料名称',
      dataIndex: 'item_name',
      sortable: true,
      width: 150,
    },
    {
      key: 'type',
      title: '预警类型',
      dataIndex: 'type',
      sortable: true,
      width: 100,
      render: (value) => (
        <span>{TYPE_OPTIONS[value as AlertType] || value as string}</span>
      ),
    },
    {
      key: 'level',
      title: '预警级别',
      dataIndex: 'level',
      sortable: true,
      width: 100,
      render: (value) => <LevelBadge level={value as string} />,
    },
    {
      key: 'current_quantity',
      title: '当前库存',
      dataIndex: 'current_quantity',
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => (
        <span className="font-mono">{value as number}</span>
      ),
    },
    {
      key: 'threshold',
      title: '阈值',
      dataIndex: 'threshold',
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => (
        <span className="font-mono text-dark-400">{value as number}</span>
      ),
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status',
      sortable: true,
      width: 100,
      render: (value) => (
        <StatusBadge type={getStatusType(value as string)} text={getStatusText(value as string)} />
      ),
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at',
      sortable: true,
      width: 160,
      render: (value) => new Date(value as string).toLocaleString('zh-CN'),
    },
  ]

  const tableActions: Action<InventoryAlert>[] = [
    {
      key: 'view',
      label: '查看详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleViewDetail,
    },
    {
      key: 'resolve',
      label: '标记已解决',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: handleResolveClick,
      hidden: (record) => record.status === 'resolved' || record.status === 'ignored',
    },
    {
      key: 'ignore',
      label: '忽略',
      icon: <XCircle className="w-3.5 h-3.5" />,
      onClick: handleIgnoreClick,
      danger: true,
      hidden: (record) => record.status === 'resolved' || record.status === 'ignored',
    },
  ]

  const activeStatFilter = useMemo(() => {
    if (statusFilter === 'pending') return 'pending'
    if (statusFilter === 'resolved') return 'resolved'
    if (levelFilter === 'critical') return 'critical'
    if (levelFilter === 'warning') return 'warning'
    return null
  }, [statusFilter, levelFilter])

  return (
    <div className="h-full flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">库存预警列表</h1>
          <p className="text-sm text-dark-400 mt-1">查看和管理库存预警信息，及时处理库存异常</p>
        </div>
        <div className="flex items-center gap-2">
          {selectedRowKeys.length > 0 && (
            <>
              <button
                onClick={handleBatchResolve}
                className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors font-medium"
              >
                <CheckCheck className="w-4 h-4" />
                批量标记已解决 ({selectedRowKeys.length})
              </button>
              <button
                onClick={handleBatchIgnore}
                className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-dark-200 rounded-lg transition-colors font-medium"
              >
                <XCircle className="w-4 h-4" />
                批量忽略 ({selectedRowKeys.length})
              </button>
            </>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 rounded-lg bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-white transition-all duration-200 disabled:opacity-50"
            title="刷新数据"
          >
            <RefreshCw className={cn('w-5 h-5', refreshing && 'animate-spin')} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="待处理预警"
          count={stats.pending}
          color="bg-gradient-to-br from-warning-500 to-warning-700"
          icon={<Clock className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? '' : 'pending')}
          active={activeStatFilter === 'pending'}
        />
        <StatCard
          title="紧急预警"
          count={stats.critical}
          color="bg-gradient-to-br from-danger-500 to-danger-700"
          icon={<AlertOctagon className="w-5 h-5" />}
          onClick={() => setLevelFilter(levelFilter === 'critical' ? '' : 'critical')}
          active={activeStatFilter === 'critical'}
        />
        <StatCard
          title="警告预警"
          count={stats.warning}
          color="bg-gradient-to-br from-secondary-500 to-secondary-700"
          icon={<AlertCircle className="w-5 h-5" />}
          onClick={() => setLevelFilter(levelFilter === 'warning' ? '' : 'warning')}
          active={activeStatFilter === 'warning'}
        />
        <StatCard
          title="已解决预警"
          count={stats.resolved}
          color="bg-gradient-to-br from-success-500 to-success-700"
          icon={<CheckCircle className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'resolved' ? '' : 'resolved')}
          active={activeStatFilter === 'resolved'}
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索预警编号、物料名称..."
                className="input-field pl-9 w-64"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-dark-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field w-auto"
              >
                {STATUS_OPTIONS.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="input-field w-auto"
              >
                {LEVEL_OPTIONS.map(l => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <DataTable<InventoryAlert>
        columns={tableColumns}
        data={filteredAlerts}
        loading={loading}
        searchable={false}
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={(keys, records) => handleSelectionChange(keys, records as InventoryAlert[])}
        actions={tableActions}
        pagination={{
          list: filteredAlerts,
          total: pagination.total,
          page: pagination.page,
          pageSize: pagination.pageSize,
        }}
        onPageChange={handlePageChange}
        rowKey="id"
        emptyText="暂无库存预警"
      />

      <Modal
        open={detailModalOpen}
        title="预警详情"
        onClose={() => {
          setDetailModalOpen(false)
          setSelectedAlert(null)
        }}
        showConfirm={false}
        width="lg"
      >
        {selectedAlert && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-dark-400">预警编号</p>
                <p className="font-mono text-dark-100">{selectedAlert.id}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">状态</p>
                <StatusBadge
                  type={getStatusType(selectedAlert.status)}
                  text={getStatusText(selectedAlert.status)}
                />
              </div>
              <div>
                <p className="text-sm text-dark-400">物料名称</p>
                <p className="font-medium text-dark-100 flex items-center gap-2">
                  <Package className="w-4 h-4 text-dark-400" />
                  {selectedAlert.item_name}
                </p>
              </div>
              <div>
                <p className="text-sm text-dark-400">预警类型</p>
                <p className="text-dark-100">{TYPE_OPTIONS[selectedAlert.type as AlertType] || selectedAlert.type}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">预警级别</p>
                <LevelBadge level={selectedAlert.level} />
              </div>
              <div>
                <p className="text-sm text-dark-400">创建时间</p>
                <p className="text-dark-100">{new Date(selectedAlert.created_at).toLocaleString('zh-CN')}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">当前库存</p>
                <p className="text-dark-100 font-mono text-lg font-bold">{selectedAlert.current_quantity}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">预警阈值</p>
                <p className="text-dark-400 font-mono">{selectedAlert.threshold}</p>
              </div>
              {selectedAlert.resolved_at && (
                <div>
                  <p className="text-sm text-dark-400">解决时间</p>
                  <p className="text-dark-100">{new Date(selectedAlert.resolved_at).toLocaleString('zh-CN')}</p>
                </div>
              )}
            </div>

            {selectedAlert.message && (
              <div>
                <p className="text-sm text-dark-400 mb-1">预警信息</p>
                <div className="p-3 bg-dark-800 rounded-lg text-dark-200">
                  {selectedAlert.message}
                </div>
              </div>
            )}

            <div>
              <p className="text-sm text-dark-400 mb-2 flex items-center gap-2">
                <History className="w-4 h-4" />
                处理历史
              </p>
              <div className="space-y-3">
                {mockProcessHistory.map((item, index) => (
                  <div key={item.id} className="flex gap-3">
                    <div className="relative">
                      <div className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center',
                        index === 0 ? 'bg-primary-500/20 text-primary-400' : 'bg-dark-700 text-dark-400'
                      )}>
                        <Bell className="w-4 h-4" />
                      </div>
                      {index < mockProcessHistory.length - 1 && (
                        <div className="absolute top-8 left-1/2 -translate-x-1/2 w-px h-full bg-dark-700" />
                      )}
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-dark-100">{item.action}</p>
                        <p className="text-xs text-dark-500">
                          {new Date(item.created_at).toLocaleString('zh-CN')}
                        </p>
                      </div>
                      <p className="text-sm text-dark-400">操作人：{item.operator_name}</p>
                      {item.notes && (
                        <p className="text-sm text-dark-300 mt-1 bg-dark-800 p-2 rounded">
                          <MessageSquare className="w-3 h-3 inline mr-1" />
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-dark-700">
              {selectedAlert.status === 'pending' && (
                <>
                  <button
                    onClick={() => {
                      setDetailModalOpen(false)
                      handleResolveClick(selectedAlert)
                    }}
                    className="btn-primary"
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    标记已解决
                  </button>
                  <button
                    onClick={() => {
                      setDetailModalOpen(false)
                      handleIgnoreClick(selectedAlert)
                    }}
                    className="btn-secondary text-danger-400 border-danger-500/30 hover:bg-danger-500/20"
                  >
                    <XCircle className="w-4 h-4 mr-2" />
                    忽略预警
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={resolveModalOpen}
        title={batchMode === 'resolve' ? '批量标记已解决' : '标记已解决'}
        onClose={() => {
          setResolveModalOpen(false)
          setSelectedAlert(null)
          setResolveNotes('')
          setBatchMode(null)
        }}
        onConfirm={handleResolve}
        confirmText={submitLoading ? '处理中...' : '确认标记'}
        showCancel={!submitLoading}
      >
        <div className="space-y-4">
          <p className="text-dark-200">
            {batchMode === 'resolve'
              ? `确定要将选中的 ${selectedRowKeys.length} 条预警标记为已解决吗？`
              : `确定要将预警 "${selectedAlert?.item_name}" 标记为已解决吗？`
            }
          </p>
          <div>
            <label className="block text-sm font-medium text-dark-200 mb-1">处理备注</label>
            <textarea
              value={resolveNotes}
              onChange={(e) => setResolveNotes(e.target.value)}
              rows={3}
              placeholder="请输入处理备注（可选）..."
              className="input-field resize-none"
              disabled={submitLoading}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={ignoreModalOpen}
        title={batchMode === 'ignore' ? '批量忽略预警' : '忽略预警'}
        onClose={() => {
          setIgnoreModalOpen(false)
          setSelectedAlert(null)
          setIgnoreNotes('')
          setBatchMode(null)
        }}
        onConfirm={handleIgnore}
        confirmText={submitLoading ? '处理中...' : '确认忽略'}
        showCancel={!submitLoading}
      >
        <div className="space-y-4">
          <div className="p-4 bg-warning-500/10 border border-warning-500/30 rounded-lg">
            <p className="text-warning-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              警告：忽略后将不再提示该预警
            </p>
          </div>
          <p className="text-dark-200">
            {batchMode === 'ignore'
              ? `确定要忽略选中的 ${selectedRowKeys.length} 条预警吗？`
              : `确定要忽略预警 "${selectedAlert?.item_name}" 吗？`
            }
          </p>
          <div>
            <label className="block text-sm font-medium text-dark-200 mb-1">忽略原因</label>
            <textarea
              value={ignoreNotes}
              onChange={(e) => setIgnoreNotes(e.target.value)}
              rows={3}
              placeholder="请输入忽略原因（可选）..."
              className="input-field resize-none"
              disabled={submitLoading}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
