import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Users,
  UserCheck,
  Briefcase,
  Clock,
  Search,
  Filter,
  X,
  Star,
  StarHalf,
  Calendar,
  Save,
  AlertCircle,
  Loader2,
  Phone,
  Hash,
  User,
  Zap,
  Timer
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getPickers,
  getPicker,
  createPicker,
  updatePicker,
  deletePicker,
  type PickerListParams
} from '../../services/api'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'
import type { Picker, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const skillLevelOptions = [
  { value: 'beginner', label: '初级', stars: 1 },
  { value: 'intermediate', label: '中级', stars: 2 },
  { value: 'advanced', label: '高级', stars: 3 },
  { value: 'expert', label: '专家', stars: 4 }
] as const

const statusOptions = [
  { value: 'available', label: '空闲', type: 'success' as const },
  { value: 'working', label: '工作中', type: 'active' as const },
  { value: 'leave', label: '休假', type: 'warning' as const },
  { value: 'unavailable', label: '不可用', type: 'inactive' as const }
] as const

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  available: { type: 'success', text: '空闲' },
  working: { type: 'active', text: '工作中' },
  leave: { type: 'warning', text: '休假' },
  unavailable: { type: 'inactive', text: '不可用' }
}

const pickerSchema = z.object({
  employee_no: z.string().min(1, '请输入工号'),
  name: z.string().min(1, '请输入姓名'),
  skill_level: z.enum(skillLevelOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择技能等级'
  }),
  daily_work_hours_limit: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(1, '日工时上限必须大于0')
    .max(24, '日工时上限不能超过24小时'),
  efficiency: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0.1, '效率系数必须大于0')
    .max(3, '效率系数不能超过3'),
  phone: z.string().optional(),
  status: z.enum(statusOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择状态'
  })
})

type PickerFormData = z.infer<typeof pickerSchema>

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

function SkillStars({ level }: { level: string }) {
  const option = skillLevelOptions.find((o) => o.value === level)
  const stars = option?.stars || 0

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 4 }).map((_, i) => (
        <span key={i} className={cn(i < stars ? 'text-warning-400' : 'text-dark-600')}>
          {i < stars ? (
            <Star className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Star className="w-3.5 h-3.5" />
          )}
        </span>
      ))}
      <span className="ml-1 text-xs text-dark-400">{option?.label || level}</span>
    </div>
  )
}

function EfficiencyDisplay({ value }: { value: number }) {
  const isHigh = value > 1.0
  return (
    <span
      className={cn(
        'font-medium',
        isHigh ? 'text-primary-400 bg-primary-500/10 px-2 py-0.5 rounded' : 'text-dark-300'
      )}
    >
      x{value.toFixed(1)}
    </span>
  )
}

function WorkHoursDisplay({ picker }: { picker: Picker }) {
  const assignedHours = useMemo(() => {
    return Math.random() * picker.daily_work_hours_limit
  }, [picker])

  const remainingHours = Math.max(0, picker.daily_work_hours_limit - assignedHours)
  const percentage = (assignedHours / picker.daily_work_hours_limit) * 100

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-dark-400">
          已分配 <span className="text-dark-200 font-medium">{assignedHours.toFixed(1)}h</span>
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

function PickerSkeleton() {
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

export default function PickerList() {
  const [pickers, setPickers] = useState<Picker[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<Picker>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingPicker, setDeletingPicker] = useState<Picker | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingPicker, setEditingPicker] = useState<Picker | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingPicker, setViewingPicker] = useState<Picker | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [statusFilter, setStatusFilter] = useState<string>('')
  const [skillFilter, setSkillFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<PickerFormData>({
    resolver: zodResolver(pickerSchema),
    defaultValues: {
      employee_no: '',
      name: '',
      skill_level: 'beginner',
      daily_work_hours_limit: 8,
      efficiency: 1.0,
      phone: '',
      status: 'available'
    }
  })

  const fetchPickers = useCallback(async (params?: PickerListParams) => {
    setLoading(true)
    try {
      const response = await getPickers(params)
      if (response.success && response.data) {
        setPickers(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取采摘员列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPickers({ page: 1, pageSize: 10 })
  }, [fetchPickers])

  const stats = useMemo(() => {
    return {
      total: pickers.length,
      available: pickers.filter((p) => p.status === 'available').length,
      working: pickers.filter((p) => p.status === 'working').length,
      totalHours: pickers.reduce((sum, p) => sum + p.daily_work_hours_limit, 0)
    }
  }, [pickers])

  const handlePageChange = (params: PaginationParams) => {
    fetchPickers({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      skill_level: skillFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchPickers({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      skill_level: skillFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchPickers({
      page: 1,
      pageSize: 10,
      status: value || undefined,
      skill_level: skillFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSkillFilterChange = (value: string) => {
    setSkillFilter(value)
    fetchPickers({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      skill_level: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setStatusFilter('')
    setSkillFilter('')
    setSearchKeyword('')
    fetchPickers({ page: 1, pageSize: 10 })
  }

  const handleView = async (record: Picker) => {
    setDetailLoading(true)
    setFormError(null)
    try {
      const response = await getPicker(record.id)
      if (response.success && response.data) {
        setViewingPicker(response.data)
        setDetailModalOpen(true)
      } else {
        setFormError(response.error || '获取采摘员详情失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取采摘员详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleEdit = async (record: Picker) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const response = await getPicker(record.id)
      if (response.success && response.data) {
        const data = response.data
        setEditingPicker(data)
        reset({
          employee_no: data.employee_no,
          name: data.name,
          skill_level: data.skill_level as (typeof skillLevelOptions)[number]['value'],
          daily_work_hours_limit: data.daily_work_hours_limit,
          efficiency: data.efficiency,
          phone: data.phone || '',
          status: data.status as (typeof statusOptions)[number]['value']
        })
        setFormModalOpen(true)
      } else {
        setFormError(response.error || '获取采摘员数据失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取采摘员数据失败')
    } finally {
      setFormLoading(false)
    }
  }

  const handleAdd = () => {
    setEditingPicker(null)
    reset({
      employee_no: '',
      name: '',
      skill_level: 'beginner',
      daily_work_hours_limit: 8,
      efficiency: 1.0,
      phone: '',
      status: 'available'
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleDeleteClick = (record: Picker) => {
    setDeletingPicker(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingPicker) return

    setDeleteLoading(true)
    try {
      const response = await deletePicker(deletingPicker.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingPicker(null)
        fetchPickers({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          skill_level: skillFilter || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('删除采摘员失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingPicker(null)
  }

  const handleViewSchedule = (record: Picker) => {
    console.log('查看排班:', record.id)
  }

  const onSubmit = async (data: PickerFormData) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const submitData = {
        employee_no: data.employee_no,
        name: data.name,
        skill_level: data.skill_level,
        daily_work_hours_limit: data.daily_work_hours_limit,
        efficiency: data.efficiency,
        status: data.status,
        phone: data.phone || undefined
      }

      let response
      if (editingPicker) {
        response = await updatePicker(editingPicker.id, submitData)
      } else {
        response = await createPicker(submitData as Omit<Picker, 'id' | 'created_at'>)
      }

      if (response.success && response.data) {
        setFormModalOpen(false)
        setEditingPicker(null)
        fetchPickers({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          skill_level: skillFilter || undefined,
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

  const columns: Column<Picker>[] = [
    {
      key: 'employee_no',
      title: '工号',
      dataIndex: 'employee_no' as keyof Picker,
      sortable: true,
      width: 100
    },
    {
      key: 'name',
      title: '姓名',
      dataIndex: 'name' as keyof Picker,
      sortable: true,
      width: 100
    },
    {
      key: 'skill_level',
      title: '技能等级',
      dataIndex: 'skill_level' as keyof Picker,
      sortable: true,
      width: 140,
      render: (value) => <SkillStars level={value as string} />
    },
    {
      key: 'daily_work_hours_limit',
      title: '日工时上限',
      dataIndex: 'daily_work_hours_limit' as keyof Picker,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => (
        <span className="font-medium text-dark-200">{value as number} 小时</span>
      )
    },
    {
      key: 'today_hours',
      title: '今日工时',
      width: 160,
      render: (_, record) => <WorkHoursDisplay picker={record} />
    },
    {
      key: 'efficiency',
      title: '效率系数',
      dataIndex: 'efficiency' as keyof Picker,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => <EfficiencyDisplay value={value as number} />
    },
    {
      key: 'phone',
      title: '联系电话',
      dataIndex: 'phone' as keyof Picker,
      sortable: true,
      width: 120,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof Picker,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    }
  ]

  const actions: Action<Picker>[] = [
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
      key: 'schedule',
      label: '排班',
      icon: <Calendar className="w-3.5 h-3.5" />,
      onClick: handleViewSchedule
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = statusFilter || skillFilter || searchKeyword

  if (loading && pickers.length === 0) {
    return <PickerSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">采摘员管理</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={handleAdd}
        >
          <Plus className="w-4 h-4" />
          新增采摘员
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="采摘员总数"
          value={stats.total}
          icon={<Users className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
          unit="人"
        />
        <StatsCard
          title="空闲"
          value={stats.available}
          icon={<UserCheck className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-green-500 to-green-700"
          unit="人"
        />
        <StatsCard
          title="工作中"
          value={stats.working}
          icon={<Briefcase className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="人"
        />
        <StatsCard
          title="日总工时上限"
          value={stats.totalHours}
          icon={<Clock className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
          unit="小时"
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
                placeholder="搜索工号、姓名、电话..."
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
                  {(statusFilter ? 1 : 0) + (skillFilter ? 1 : 0)}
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
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 名采摘员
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
              <label className="block text-sm font-medium text-dark-300 mb-2">技能等级</label>
              <select
                value={skillFilter}
                onChange={(e) => handleSkillFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部等级</option>
                {skillLevelOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <DataTable<Picker>
        columns={columns}
        data={pickers}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无采摘员数据"
        stripe
        bordered
      />

      <Modal
        open={formModalOpen}
        title={editingPicker ? '编辑采摘员' : '新增采摘员'}
        onClose={() => setFormModalOpen(false)}
        onConfirm={handleSubmit(onSubmit)}
        confirmText={formLoading ? '保存中...' : '保存'}
        cancelText="取消"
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
        {formLoading && !editingPicker ? (
          <Loading size="md" text="加载中..." />
        ) : (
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
                  工号 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入工号"
                  className={cn(
                    'input-field pl-10',
                    errors.employee_no && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('employee_no')}
                />
                {errors.employee_no && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.employee_no.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <User className="w-4 h-4 text-primary-400" />
                  姓名 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入姓名"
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
                  <Star className="w-4 h-4 text-primary-400" />
                  技能等级 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.skill_level && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('skill_level')}
                >
                  {skillLevelOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.skill_level && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.skill_level.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Timer className="w-4 h-4 text-primary-400" />
                  日工时上限（小时） <span className="text-danger-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="24"
                  placeholder="请输入日工时上限"
                  className={cn(
                    'input-field pl-10',
                    errors.daily_work_hours_limit && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('daily_work_hours_limit', { valueAsNumber: true })}
                />
                {errors.daily_work_hours_limit && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.daily_work_hours_limit.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-primary-400" />
                  效率系数 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="3"
                  placeholder="请输入效率系数"
                  className={cn(
                    'input-field pl-10',
                    errors.efficiency && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('efficiency', { valueAsNumber: true })}
                />
                {errors.efficiency && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.efficiency.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-primary-400" />
                  联系电话
                </label>
                <input
                  type="tel"
                  placeholder="请输入联系电话"
                  className={cn(
                    'input-field pl-10',
                    errors.phone && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('phone')}
                />
                {errors.phone && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-primary-400" />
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
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="采摘员详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="lg"
      >
        {detailLoading ? (
          <Loading size="md" text="加载中..." />
        ) : viewingPicker ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <User className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-dark-100">{viewingPicker.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge
                    type={statusMap[viewingPicker.status]?.type || 'info'}
                    text={statusMap[viewingPicker.status]?.text || viewingPicker.status}
                    dot
                  />
                  <SkillStars level={viewingPicker.skill_level} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">工号</p>
                <p className="text-dark-100 font-medium">{viewingPicker.employee_no}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">联系电话</p>
                <p className="text-dark-100 font-medium">{viewingPicker.phone || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">日工时上限</p>
                <p className="text-dark-100 font-medium">{viewingPicker.daily_work_hours_limit} 小时</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">效率系数</p>
                <EfficiencyDisplay value={viewingPicker.efficiency} />
              </div>
            </div>

            <div className="glass-card p-4">
              <p className="text-sm text-dark-400 mb-3">今日工时分配</p>
              <WorkHoursDisplay picker={viewingPicker} />
            </div>

            <div className="text-sm text-dark-400">
              创建时间：{new Date(viewingPicker.created_at).toLocaleString('zh-CN')}
            </div>
          </div>
        ) : null}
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
            确定要删除采摘员 <span className="font-semibold text-primary-400">{deletingPicker?.name}</span> 吗？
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
