import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Edit2, Trash2, Tractor, Power, Clock, Wrench, Ban, AlertTriangle, Search, Filter, X } from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { getMachineryList, deleteMachinery } from '../../services/api'
import { useMachineryStatusEvent, useMachineryTelemetryEvent } from '../../services/websocket'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'
import type { Machinery, PaginationResult, PaginationParams, MachineryTelemetry } from '../../types'
import type { Column, Action } from '../../components/DataTable'

interface MachineryListParams extends PaginationParams {
  type?: string
  status?: string
  keyword?: string
}

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  running: { type: 'active', text: '运行中' },
  idle: { type: 'info', text: '待机' },
  maintenance: { type: 'warning', text: '维保中' },
  offline: { type: 'inactive', text: '离线' }
}

const typeOptions = [
  { value: 'tractor', label: '拖拉机' },
  { value: 'harvester', label: '收割机' },
  { value: 'planter', label: '播种机' },
  { value: 'sprayer', label: '喷雾机' },
  { value: 'irrigation', label: '灌溉设备' },
  { value: 'transport', label: '运输车' },
  { value: 'other', label: '其他' }
]

const statusOptions = [
  { value: 'running', label: '运行中' },
  { value: 'idle', label: '待机' },
  { value: 'maintenance', label: '维保中' },
  { value: 'offline', label: '离线' }
]

interface StatsCardProps {
  title: string
  value: number
  icon: React.ReactNode
  gradient: string
  count?: number
}

function StatsCard({ title, value, icon, gradient }: StatsCardProps) {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', gradient)}>
        <div className="text-white">{icon}</div>
      </div>
      <div>
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <p className="text-2xl font-bold text-dark-100">{value}</p>
      </div>
    </div>
  )
}

function MachinerySkeleton() {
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

export default function MachineryList() {
  const navigate = useNavigate()
  const [machinery, setMachinery] = useState<Machinery[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<Machinery>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingMachinery, setDeletingMachinery] = useState<Machinery | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const fetchMachinery = useCallback(async (params?: MachineryListParams) => {
    setLoading(true)
    try {
      const response = await getMachineryList(params)
      if (response.success && response.data) {
        setMachinery(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取农机列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMachinery({ page: 1, pageSize: 10 })
  }, [fetchMachinery])

  useMachineryStatusEvent(
    useCallback((updatedMachinery: Machinery) => {
      setMachinery((prev) =>
        prev.map((m) => (m.id === updatedMachinery.id ? { ...m, ...updatedMachinery } : m))
      )
    }, [])
  )

  useMachineryTelemetryEvent(
    useCallback((telemetry: MachineryTelemetry) => {
      setMachinery((prev) =>
        prev.map((m) =>
          m.id === telemetry.machinery_id
            ? {
                ...m,
                running_hours: telemetry.is_running ? m.running_hours + 0.01 : m.running_hours,
                status: telemetry.is_running ? 'running' : m.status
              }
            : m
        )
      )
    }, [])
  )

  const stats = useMemo(() => {
    return {
      running: machinery.filter((m) => m.status === 'running').length,
      idle: machinery.filter((m) => m.status === 'idle').length,
      maintenance: machinery.filter((m) => m.status === 'maintenance').length,
      offline: machinery.filter((m) => m.status === 'offline').length
    }
  }, [machinery])

  const handlePageChange = (params: PaginationParams) => {
    fetchMachinery({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      type: typeFilter || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchMachinery({
      page: 1,
      pageSize: 10,
      type: typeFilter || undefined,
      status: statusFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value)
    fetchMachinery({
      page: 1,
      pageSize: 10,
      type: value || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchMachinery({
      page: 1,
      pageSize: 10,
      type: typeFilter || undefined,
      status: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setTypeFilter('')
    setStatusFilter('')
    setSearchKeyword('')
    fetchMachinery({ page: 1, pageSize: 10 })
  }

  const handleView = (record: Machinery) => {
    navigate(ROUTES.MACHINERY_DETAIL.replace(':id', record.id))
  }

  const handleEdit = (record: Machinery) => {
    navigate(ROUTES.MACHINERY_DETAIL.replace(':id', record.id) + '/edit')
  }

  const handleDeleteClick = (record: Machinery) => {
    setDeletingMachinery(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingMachinery) return

    setDeleteLoading(true)
    try {
      const response = await deleteMachinery(deletingMachinery.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingMachinery(null)
        fetchMachinery({
          page: pagination.page,
          pageSize: pagination.pageSize,
          type: typeFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('删除农机失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingMachinery(null)
  }

  const calculateNextMaintenance = (item: Machinery) => {
    const nextHours = item.next_maintenance_hours ?? item.last_maintenance_hours + item.maintenance_interval
    const remaining = nextHours - item.running_hours
    return {
      remaining,
      nextHours,
      isWarning: remaining <= 50,
      isCritical: remaining <= 20
    }
  }

  const columns: Column<Machinery>[] = [
    {
      key: 'code',
      title: '编号',
      dataIndex: 'code' as keyof Machinery,
      sortable: true,
      width: 120
    },
    {
      key: 'name',
      title: '名称',
      dataIndex: 'name' as keyof Machinery,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'type',
      title: '类型',
      dataIndex: 'type' as keyof Machinery,
      sortable: true,
      width: 100,
      render: (value) => {
        const type = value as string
        const option = typeOptions.find((o) => o.value === type)
        return <span>{option?.label || type}</span>
      }
    },
    {
      key: 'model',
      title: '型号',
      dataIndex: 'model' as keyof Machinery,
      sortable: true,
      width: 120,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof Machinery,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    },
    {
      key: 'running_hours',
      title: '运行时长',
      dataIndex: 'running_hours' as keyof Machinery,
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => {
        const hours = value as number
        return <span>{hours.toFixed(1)} 小时</span>
      }
    },
    {
      key: 'next_maintenance',
      title: '下次维保',
      sortable: true,
      width: 130,
      align: 'right',
      render: (_, record) => {
        const { remaining, isWarning, isCritical } = calculateNextMaintenance(record)
        return (
          <div
            className={cn(
              'font-medium',
              isCritical && 'text-danger-400',
              isWarning && !isCritical && 'text-warning-400',
              !isWarning && !isCritical && 'text-dark-200'
            )}
          >
            <div className="flex items-center justify-end gap-1">
              {isCritical && <AlertTriangle className="w-3.5 h-3.5" />}
              <span>{remaining.toFixed(0)} 小时</span>
            </div>
            {isCritical && (
              <span className="text-xs text-danger-400/70">需立即维保</span>
            )}
          </div>
        )
      }
    },
    {
      key: 'operator_name',
      title: '操作员',
      dataIndex: 'operator_name' as keyof Machinery,
      sortable: true,
      width: 100,
      render: (value) => <span>{String(value || '-')}</span>
    }
  ]

  const actions: Action<Machinery>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: handleEdit
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = typeFilter || statusFilter || searchKeyword

  if (loading && machinery.length === 0) {
    return <MachinerySkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">农机列表</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={() => navigate(ROUTES.MACHINERY + '/new')}
        >
          <Plus className="w-4 h-4" />
          新增农机
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="运行中"
          value={stats.running}
          icon={<Power className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
        />
        <StatsCard
          title="待机"
          value={stats.idle}
          icon={<Clock className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
        />
        <StatsCard
          title="维保中"
          value={stats.maintenance}
          icon={<Wrench className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
        />
        <StatsCard
          title="离线"
          value={stats.offline}
          icon={<Ban className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-dark-500 to-dark-700"
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索编号、名称、操作员..."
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
                  {(typeFilter ? 1 : 0) + (statusFilter ? 1 : 0)}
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
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 台农机
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">农机类型</label>
              <select
                value={typeFilter}
                onChange={(e) => handleTypeFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部类型</option>
                {typeOptions.map((option) => (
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
                onChange={(e) => handleStatusFilterChange(e.target.value)}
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
          </div>
        )}
      </div>

      <DataTable<Machinery>
        columns={columns}
        data={machinery}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无农机数据"
        onRowClick={handleView}
        stripe
        bordered
      />

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除农机 <span className="font-semibold text-primary-400">{deletingMachinery?.name}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
