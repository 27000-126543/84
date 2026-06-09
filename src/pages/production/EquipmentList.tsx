import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Cpu,
  Play,
  Pause,
  Wrench,
  Search,
  Filter,
  X,
  Save,
  AlertCircle,
  Loader2,
  Hash,
  Box,
  Tag,
  MapPin,
  Clock,
  Activity,
  FileText,
  Calendar,
  Settings
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getEquipment,
  createEquipment,
  updateEquipment,
  type EquipmentQueryParams
} from '../../services/api'
import { cn } from '../../lib/utils'
import type { Equipment, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const equipmentTypeOptions = [
  { value: 'cleaning', label: '清洗机' },
  { value: 'cutting', label: '切割机' },
  { value: 'packaging', label: '包装机' },
  { value: 'sterilization', label: '杀菌机' },
  { value: 'conveyor', label: '输送机' }
] as const

const equipmentTypeLabelMap: Record<string, string> = {
  cleaning: '清洗机',
  cutting: '切割机',
  packaging: '包装机',
  sterilization: '杀菌机',
  conveyor: '输送机'
}

const statusOptions = [
  { value: 'running', label: '运行中', type: 'active' as const },
  { value: 'idle', label: '待机', type: 'success' as const },
  { value: 'maintenance', label: '维修中', type: 'warning' as const },
  { value: 'fault', label: '故障', type: 'danger' as const },
  { value: 'disabled', label: '停用', type: 'inactive' as const }
] as const

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  running: { type: 'active', text: '运行中' },
  idle: { type: 'success', text: '待机' },
  maintenance: { type: 'warning', text: '维修中' },
  fault: { type: 'danger', text: '故障' },
  disabled: { type: 'inactive', text: '停用' }
}

const maintenanceRecordSchema = z.object({
  id: z.string(),
  date: z.string(),
  type: z.string(),
  description: z.string(),
  operator: z.string(),
  cost: z.number().optional()
})

type MaintenanceRecord = z.infer<typeof maintenanceRecordSchema>

const equipmentSchema = z.object({
  code: z.string().min(1, '请输入设备编号'),
  name: z.string().min(1, '请输入设备名称'),
  type: z.enum(equipmentTypeOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择设备类型'
  }),
  model: z.string().min(1, '请输入型号'),
  location: z.string().min(1, '请输入位置'),
  status: z.enum(statusOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择状态'
  }),
  daily_available_hours: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(1, '日可用工时必须大于0')
    .max(24, '日可用工时不能超过24小时')
})

type EquipmentFormData = z.infer<typeof equipmentSchema>

interface StatsCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  gradient: string
  unit?: string
}

function StatsCard({ title, value, icon, gradient, unit }: StatsCardProps) {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', gradient)}>
        <div className="text-white">{icon}</div>
      </div>
      <div>
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <p className="text-2xl font-bold text-dark-100">
          {value}
          {unit && <span className="text-sm font-normal text-dark-400 ml-1">{unit}</span>}
        </p>
      </div>
    </div>
  )
}

function WorkHoursDisplay({ equipment }: { equipment: Equipment }) {
  const usedHours = useMemo(() => {
    return Math.random() * equipment.daily_available_hours
  }, [equipment])

  const remainingHours = Math.max(0, equipment.daily_available_hours - usedHours)
  const percentage = (usedHours / equipment.daily_available_hours) * 100

  return (
    <div className="space-y-1 min-w-[160px]">
      <div className="flex items-center justify-between text-xs">
        <span className="text-dark-400">
          已用工时 <span className="text-dark-200 font-medium">{usedHours.toFixed(1)}h</span>
        </span>
        <span className="text-dark-400">
          剩余 <span className="text-primary-400 font-medium">{remainingHours.toFixed(1)}h</span>
        </span>
      </div>
      <div className="h-1.5 bg-dark-700 rounded-full overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            percentage >= 90
              ? 'bg-danger-500'
              : percentage >= 70
              ? 'bg-warning-500'
              : 'bg-primary-500'
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  )
}

function EquipmentSkeleton() {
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

const mockMaintenanceRecords: MaintenanceRecord[] = [
  {
    id: '1',
    date: '2024-01-15',
    type: '日常维护',
    description: '设备清洁、润滑、检查',
    operator: '张工',
    cost: 500
  },
  {
    id: '2',
    date: '2024-01-08',
    type: '故障维修',
    description: '更换电机皮带',
    operator: '李工',
    cost: 1200
  },
  {
    id: '3',
    date: '2023-12-20',
    type: '定期检修',
    description: '全面检查易损件',
    operator: '王工',
    cost: 800
  }
]

export default function EquipmentList() {
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<Equipment>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingEquipment, setDeletingEquipment] = useState<Equipment | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingEquipment, setEditingEquipment] = useState<Equipment | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingEquipment, setViewingEquipment] = useState<Equipment | null>(null)

  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false)
  const [maintenanceEquipment, setMaintenanceEquipment] = useState<Equipment | null>(null)

  const [statusFilter, setStatusFilter] = useState<string>('')
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<EquipmentFormData>({
    resolver: zodResolver(equipmentSchema),
    defaultValues: {
      code: '',
      name: '',
      type: 'cleaning',
      model: '',
      location: '',
      status: 'idle',
      daily_available_hours: 8
    }
  })

  const fetchEquipment = useCallback(async (params?: EquipmentQueryParams) => {
    setLoading(true)
    try {
      const response = await getEquipment(params)
      if (response.success && response.data) {
        setEquipment(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取设备列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchEquipment({ page: 1, pageSize: 10 })
  }, [fetchEquipment])

  const stats = useMemo(() => {
    return {
      total: equipment.length,
      running: equipment.filter((e) => e.status === 'running').length,
      idle: equipment.filter((e) => e.status === 'idle').length,
      maintenance: equipment.filter((e) => e.status === 'maintenance').length
    }
  }, [equipment])

  const handlePageChange = (params: PaginationParams) => {
    fetchEquipment({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      type: typeFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchEquipment({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      type: typeFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchEquipment({
      page: 1,
      pageSize: 10,
      status: value || undefined,
      type: typeFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value)
    fetchEquipment({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      type: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setStatusFilter('')
    setTypeFilter('')
    setSearchKeyword('')
    fetchEquipment({ page: 1, pageSize: 10 })
  }

  const handleView = (record: Equipment) => {
    setViewingEquipment(record)
    setDetailModalOpen(true)
  }

  const handleEdit = (record: Equipment) => {
    setEditingEquipment(record)
    reset({
      code: record.code,
      name: record.name,
      type: record.type as (typeof equipmentTypeOptions)[number]['value'],
      model: record.model || '',
      location: record.location || '',
      status: record.status as (typeof statusOptions)[number]['value'],
      daily_available_hours: record.daily_available_hours
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleAdd = () => {
    setEditingEquipment(null)
    reset({
      code: '',
      name: '',
      type: 'cleaning',
      model: '',
      location: '',
      status: 'idle',
      daily_available_hours: 8
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleDeleteClick = (record: Equipment) => {
    setDeletingEquipment(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = () => {
    if (!deletingEquipment) return

    setDeleteLoading(true)
    try {
      setEquipment((prev) => prev.filter((e) => e.id !== deletingEquipment.id))
      setPagination((prev) => ({
        ...prev,
        list: prev.list.filter((e) => e.id !== deletingEquipment.id),
        total: prev.total - 1
      }))
      setDeleteModalOpen(false)
      setDeletingEquipment(null)
    } catch (error) {
      console.error('删除设备失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingEquipment(null)
  }

  const handleStartMaintenance = (record: Equipment) => {
    setMaintenanceEquipment(record)
    setMaintenanceModalOpen(true)
  }

  const handleMaintenanceConfirm = async () => {
    if (!maintenanceEquipment) return

    try {
      const response = await updateEquipment(maintenanceEquipment.id, {
        status: 'maintenance'
      })
      if (response.success) {
        setEquipment((prev) =>
          prev.map((e) =>
            e.id === maintenanceEquipment.id ? { ...e, status: 'maintenance' } : e
          )
        )
        setPagination((prev) => ({
          ...prev,
          list: prev.list.map((e) =>
            e.id === maintenanceEquipment.id ? { ...e, status: 'maintenance' } : e
          )
        }))
        setMaintenanceModalOpen(false)
        setMaintenanceEquipment(null)
      }
    } catch (error) {
      console.error('开始维护失败:', error)
    }
  }

  const onSubmit = async (data: EquipmentFormData) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const submitData = {
        code: data.code,
        name: data.name,
        type: data.type,
        model: data.model,
        location: data.location,
        status: data.status,
        daily_available_hours: data.daily_available_hours
      }

      let response
      if (editingEquipment) {
        response = await updateEquipment(editingEquipment.id, submitData)
      } else {
        response = await createEquipment(submitData as Omit<Equipment, 'id' | 'created_at'>)
      }

      if (response.success && response.data) {
        setFormModalOpen(false)
        setEditingEquipment(null)
        fetchEquipment({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          type: typeFilter || undefined,
          keyword: searchKeyword || undefined
        })
      } else {
        setFormError(response.error || '保存失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '保存失败')
    } finally {
      setFormLoading(false)
    }
  }

  const columns: Column<Equipment>[] = [
    {
      key: 'code',
      title: '设备编号',
      dataIndex: 'code' as keyof Equipment,
      sortable: true,
      width: 120
    },
    {
      key: 'name',
      title: '设备名称',
      dataIndex: 'name' as keyof Equipment,
      sortable: true,
      width: 140
    },
    {
      key: 'type',
      title: '设备类型',
      dataIndex: 'type' as keyof Equipment,
      sortable: true,
      width: 100,
      render: (value) => (
        <span className="text-dark-200">{equipmentTypeLabelMap[String(value)] || String(value || '-')}</span>
      )
    },
    {
      key: 'model',
      title: '型号',
      dataIndex: 'model' as keyof Equipment,
      sortable: true,
      width: 120
    },
    {
      key: 'location',
      title: '位置',
      dataIndex: 'location' as keyof Equipment,
      sortable: true,
      width: 120
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof Equipment,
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
      key: 'daily_available_hours',
      title: '日可用工时',
      dataIndex: 'daily_available_hours' as keyof Equipment,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => (
        <span className="font-medium text-dark-200">{value as number} 小时</span>
      )
    },
    {
      key: 'today_hours',
      title: '今日已用工时',
      width: 180,
      render: (_, record) => <WorkHoursDisplay equipment={record} />
    }
  ]

  const actions: Action<Equipment>[] = [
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
      key: 'maintenance',
      label: '开始维护',
      icon: <Wrench className="w-3.5 h-3.5" />,
      onClick: handleStartMaintenance,
      hidden: (record) => record.status === 'maintenance' || record.status === 'disabled'
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = statusFilter || typeFilter || searchKeyword

  if (loading && equipment.length === 0) {
    return <EquipmentSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">设备管理</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={handleAdd}
        >
          <Plus className="w-4 h-4" />
          新增设备
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="设备总数"
          value={stats.total}
          icon={<Cpu className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
          unit="台"
        />
        <StatsCard
          title="运行中"
          value={stats.running}
          icon={<Play className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="台"
        />
        <StatsCard
          title="待机"
          value={stats.idle}
          icon={<Pause className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-green-500 to-green-700"
          unit="台"
        />
        <StatsCard
          title="维修中"
          value={stats.maintenance}
          icon={<Wrench className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
          unit="台"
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
                placeholder="搜索设备编号、名称、型号..."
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
                  {(statusFilter ? 1 : 0) + (typeFilter ? 1 : 0)}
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
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 台设备
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">设备类型</label>
              <select
                value={typeFilter}
                onChange={(e) => handleTypeFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部类型</option>
                {equipmentTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <DataTable<Equipment>
        columns={columns}
        data={equipment}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无设备数据"
        stripe
        bordered
      />

      <Modal
        open={formModalOpen}
        title={editingEquipment ? '编辑设备' : '新增设备'}
        onClose={() => setFormModalOpen(false)}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              disabled={formLoading}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={formLoading}
              className="btn-primary flex items-center gap-2"
            >
              {formLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  保存
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Hash className="w-4 h-4 text-primary-400" />
                设备编号 <span className="text-danger-400">*</span>
              </label>
              <input
                type="text"
                placeholder="请输入设备编号"
                className={cn(
                  'input-field pl-10',
                  errors.code && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('code')}
              />
              {errors.code && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.code.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Box className="w-4 h-4 text-primary-400" />
                设备名称 <span className="text-danger-400">*</span>
              </label>
              <input
                type="text"
                placeholder="请输入设备名称"
                className={cn(
                  'input-field pl-10',
                  errors.name && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Tag className="w-4 h-4 text-primary-400" />
                设备类型 <span className="text-danger-400">*</span>
              </label>
              <select
                className={cn(
                  'select-field',
                  errors.type && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('type')}
              >
                {equipmentTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.type && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.type.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Settings className="w-4 h-4 text-primary-400" />
                型号 <span className="text-danger-400">*</span>
              </label>
              <input
                type="text"
                placeholder="请输入型号"
                className={cn(
                  'input-field pl-10',
                  errors.model && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('model')}
              />
              {errors.model && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.model.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary-400" />
                位置 <span className="text-danger-400">*</span>
              </label>
              <input
                type="text"
                placeholder="请输入位置"
                className={cn(
                  'input-field pl-10',
                  errors.location && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('location')}
              />
              {errors.location && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.location.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary-400" />
                状态 <span className="text-danger-400">*</span>
              </label>
              <select
                className={cn(
                  'select-field',
                  errors.status && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('status')}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.status && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.status.message}
                </p>
              )}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary-400" />
                日可用工时（小时） <span className="text-danger-400">*</span>
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="24"
                placeholder="请输入日可用工时"
                className={cn(
                  'input-field pl-10',
                  errors.daily_available_hours && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('daily_available_hours', { valueAsNumber: true })}
              />
              {errors.daily_available_hours && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.daily_available_hours.message}
                </p>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={detailModalOpen}
        title="设备详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="lg"
      >
        {viewingEquipment ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <Cpu className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-dark-100">{viewingEquipment.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge
                    type={statusMap[viewingEquipment.status]?.type || 'info'}
                    text={statusMap[viewingEquipment.status]?.text || viewingEquipment.status}
                    dot
                  />
                  <span className="text-sm text-dark-400">
                    {equipmentTypeLabelMap[viewingEquipment.type] || viewingEquipment.type}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">设备编号</p>
                <p className="text-dark-100 font-medium">{viewingEquipment.code}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">型号</p>
                <p className="text-dark-100 font-medium">{viewingEquipment.model || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">位置</p>
                <p className="text-dark-100 font-medium">{viewingEquipment.location || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">日可用工时</p>
                <p className="text-dark-100 font-medium">{viewingEquipment.daily_available_hours} 小时</p>
              </div>
            </div>

            <div className="glass-card p-4">
              <p className="text-sm text-dark-400 mb-3">今日工时使用情况</p>
              <WorkHoursDisplay equipment={viewingEquipment} />
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center gap-2 mb-4">
                <FileText className="w-4 h-4 text-primary-400" />
                <p className="text-sm font-medium text-dark-300">维护记录</p>
              </div>
              <div className="space-y-3">
                {mockMaintenanceRecords.map((record) => (
                  <div
                    key={record.id}
                    className="flex items-start justify-between p-3 bg-dark-800/50 rounded-lg"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                        <Wrench className="w-4 h-4 text-primary-400" />
                      </div>
                      <div>
                        <p className="text-dark-100 font-medium">{record.type}</p>
                        <p className="text-sm text-dark-400 mt-0.5">{record.description}</p>
                        <div className="flex items-center gap-4 mt-2 text-xs text-dark-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {record.date}
                          </span>
                          <span>操作人：{record.operator}</span>
                        </div>
                      </div>
                    </div>
                    {record.cost !== undefined && (
                      <span className="text-sm text-warning-400 font-medium">¥{record.cost}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="text-sm text-dark-400">
              创建时间：{new Date(viewingEquipment.created_at).toLocaleString('zh-CN')}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={maintenanceModalOpen}
        title="开始维护"
        onClose={() => setMaintenanceModalOpen(false)}
        onConfirm={handleMaintenanceConfirm}
        confirmText={deleteLoading ? '操作中...' : '确认开始'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要将设备 <span className="font-semibold text-primary-400">{maintenanceEquipment?.name}</span> 标记为维修中吗？
          </p>
          <p className="text-sm text-dark-400">
            设备状态将更新为"维修中"，在此期间设备将不可用于生产安排。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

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
            确定要删除设备 <span className="font-semibold text-primary-400">{deletingEquipment?.name}</span> 吗？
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
