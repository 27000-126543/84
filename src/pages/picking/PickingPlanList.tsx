import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  Users,
  Sparkles,
  Filter,
  Calendar,
  Star,
  TrendingUp,
  Clock,
  AlertCircle
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getPickingPlans,
  getPickingPlan,
  deletePickingPlan,
  generatePickingPlans,
  assignPickerToPlan,
  getPickers,
  getPickerAssignments,
  updatePickingPlan,
  type PickingPlanQueryParams
} from '../../services/api'
import { ROUTES } from '../../routes'
import type { PickingPlan, PaginationResult, PaginationParams, Picker, PickerAssignment } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  draft: { type: 'info', text: '草稿' },
  approved: { type: 'success', text: '已审批' },
  in_progress: { type: 'active', text: '进行中' },
  completed: { type: 'success', text: '已完成' },
  cancelled: { type: 'inactive', text: '已取消' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'approved', label: '已审批' },
  { value: 'in_progress', label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' }
]

const assignPickerSchema = z.object({
  picker_id: z.string().min(1, '请选择采摘员'),
  picker_name: z.string().min(1, '采摘员姓名不能为空'),
  assigned_hours: z.number().min(0.5, '分配工时至少0.5小时').max(24, '分配工时不能超过24小时'),
  estimated_quantity: z.number().min(0, '预计采摘量不能为负数').optional()
})

type AssignPickerFormData = z.infer<typeof assignPickerSchema>

function UrgentStars({ level }: { level: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={cn(
            'w-4 h-4',
            i < level
              ? 'text-warning-400 fill-warning-400'
              : 'text-dark-600'
          )}
        />
      ))}
    </div>
  )
}

function PlanSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card p-4">
            <div className="h-4 w-20 bg-dark-700 rounded mb-2" />
            <div className="h-8 w-12 bg-dark-700 rounded" />
          </div>
        ))}
      </div>
      <div className="glass-card p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="flex gap-2">
            <div className="h-9 w-32 bg-dark-700 rounded" />
            <div className="h-9 w-28 bg-dark-700 rounded" />
          </div>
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

export default function PickingPlanList() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<PickingPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<PickingPlan>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<PickingPlan[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingPlan, setDeletingPlan] = useState<PickingPlan | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assigningPlan, setAssigningPlan] = useState<PickingPlan | null>(null)
  const [assignLoading, setAssignLoading] = useState(false)
  const [availablePickers, setAvailablePickers] = useState<Picker[]>([])
  const [planAssignments, setPlanAssignments] = useState<PickerAssignment[]>([])
  const [loadingPickers, setLoadingPickers] = useState(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailPlan, setDetailPlan] = useState<PickingPlan | null>(null)
  const [detailAssignments, setDetailAssignments] = useState<PickerAssignment[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [completeModalOpen, setCompleteModalOpen] = useState(false)
  const [completingPlan, setCompletingPlan] = useState<PickingPlan | null>(null)
  const [completeLoading, setCompleteLoading] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<AssignPickerFormData>({
    resolver: zodResolver(assignPickerSchema),
    defaultValues: {
      picker_id: '',
      picker_name: '',
      assigned_hours: 4,
      estimated_quantity: undefined
    }
  })

  const selectedPickerId = watch('picker_id')

  const stats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    return {
      today: plans.filter(p => p.scheduled_date === today).length,
      inProgress: plans.filter(p => p.status === 'in_progress').length,
      pending: plans.filter(p => p.status === 'draft').length,
      completed: plans.filter(p => p.status === 'completed').length
    }
  }, [plans])

  const fetchPlans = useCallback(async (params?: PickingPlanQueryParams) => {
    setLoading(true)
    try {
      const response = await getPickingPlans(params)
      if (response.success && response.data) {
        setPlans(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取采摘计划列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchPickers = useCallback(async () => {
    setLoadingPickers(true)
    try {
      const response = await getPickers({ status: 'available' })
      if (response.success && response.data) {
        setAvailablePickers(response.data)
      }
    } catch (error) {
      console.error('获取采摘员列表失败:', error)
    } finally {
      setLoadingPickers(false)
    }
  }, [])

  const fetchAssignments = useCallback(async (planId: string) => {
    try {
      const response = await getPickerAssignments(planId)
      if (response.success && response.data) {
        return response.data
      }
      return []
    } catch (error) {
      console.error('获取采摘员分配失败:', error)
      return []
    }
  }, [])

  useEffect(() => {
    fetchPlans({ page: 1, pageSize: 10 })
  }, [fetchPlans])

  useEffect(() => {
    if (selectedPickerId) {
      const picker = availablePickers.find(p => p.id === selectedPickerId)
      if (picker) {
        setValue('picker_name', picker.name)
        const assignedHours = watch('assigned_hours') || 4
        setValue('estimated_quantity', Math.round(assignedHours * picker.efficiency * 50))
      }
    }
  }, [selectedPickerId, availablePickers, setValue, watch])

  const handlePageChange = (params: PaginationParams) => {
    fetchPlans({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchPlans({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchPlans({
      page: 1,
      pageSize: 10,
      status: status || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleDateFilter = (type: 'startDate' | 'endDate', value: string) => {
    const newDateRange = { ...dateRange, [type]: value }
    setDateRange(newDateRange)
    fetchPlans({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: newDateRange.startDate || undefined,
      end_date: newDateRange.endDate || undefined
    })
  }

  const handleView = async (record: PickingPlan) => {
    setDetailPlan(record)
    setLoadingDetail(true)
    try {
      const assignments = await fetchAssignments(record.id)
      setDetailAssignments(assignments)
      setDetailModalOpen(true)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleEdit = (record: PickingPlan) => {
    console.log('编辑计划:', record)
  }

  const handleDeleteClick = (record: PickingPlan) => {
    setDeletingPlan(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingPlan) return

    setDeleteLoading(true)
    try {
      const response = await deletePickingPlan(deletingPlan.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingPlan(null)
        fetchPlans({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
      }
    } catch (error) {
      console.error('删除采摘计划失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleAssignClick = async (record: PickingPlan) => {
    setAssigningPlan(record)
    reset({
      picker_id: '',
      picker_name: '',
      assigned_hours: 4,
      estimated_quantity: undefined
    })
    setAssignModalOpen(true)
    await fetchPickers()
    const assignments = await fetchAssignments(record.id)
    setPlanAssignments(assignments)
  }

  const handleAssignSubmit = async (data: AssignPickerFormData) => {
    if (!assigningPlan) return

    setAssignLoading(true)
    try {
      const response = await assignPickerToPlan(assigningPlan.id, {
        picker_id: data.picker_id,
        picker_name: data.picker_name,
        assigned_hours: data.assigned_hours,
        estimated_quantity: data.estimated_quantity
      })
      if (response.success) {
        setAssignModalOpen(false)
        setAssigningPlan(null)
        fetchPlans({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
      }
    } catch (error) {
      console.error('分配采摘员失败:', error)
    } finally {
      setAssignLoading(false)
    }
  }

  const handleGeneratePlans = async () => {
    setGenerating(true)
    try {
      const response = await generatePickingPlans()
      if (response.success) {
        fetchPlans({
          page: 1,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
      }
    } catch (error) {
      console.error('生成采摘计划失败:', error)
    } finally {
      setGenerating(false)
    }
  }

  const handleCompleteClick = (record: PickingPlan) => {
    if (record.status !== 'in_progress') return
    setCompletingPlan(record)
    setCompleteModalOpen(true)
  }

  const handleCompleteConfirm = async () => {
    if (!completingPlan) return

    setCompleteLoading(true)
    try {
      const response = await updatePickingPlan(completingPlan.id, {
        status: 'completed',
        completed_at: new Date().toISOString(),
        actual_quantity: completingPlan.expected_quantity
      })
      if (response.success) {
        setCompleteModalOpen(false)
        setCompletingPlan(null)
        fetchPlans({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
      }
    } catch (error) {
      console.error('标记完成失败:', error)
    } finally {
      setCompleteLoading(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: PickingPlan[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const getAssignmentSummary = (planId: string) => {
    const assignments = planAssignments.filter(a => a.plan_id === planId && a.status !== 'cancelled')
    if (assignments.length === 0) return <span className="text-dark-500">-</span>
    return (
      <div className="flex flex-wrap gap-1">
        {assignments.slice(0, 2).map(a => (
          <span key={a.id} className="text-xs bg-primary-500/20 text-primary-400 px-2 py-0.5 rounded">
            {a.picker_name}
          </span>
        ))}
        {assignments.length > 2 && (
          <span className="text-xs text-dark-400">+{assignments.length - 2}</span>
        )}
      </div>
    )
  }

  const columns: Column<PickingPlan>[] = [
    {
      key: 'id',
      title: '计划编号',
      dataIndex: 'id' as keyof PickingPlan,
      sortable: true,
      width: 120,
      render: (value) => {
        const id = value as string
        return <span className="font-mono text-xs text-dark-400">{id.slice(0, 8)}</span>
      }
    },
    {
      key: 'field_name',
      title: '地块名称',
      dataIndex: 'field_name' as keyof PickingPlan,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'crop_name',
      title: '作物',
      dataIndex: 'crop_name' as keyof PickingPlan,
      sortable: true,
      width: 100,
      render: (value) => {
        return <span>{String(value || '-')}</span>
      }
    },
    {
      key: 'expected_quantity',
      title: '预计产量',
      dataIndex: 'expected_quantity' as keyof PickingPlan,
      sortable: true,
      width: 120,
      align: 'right',
      render: (value, record) => {
        const qty = value as number
        const unit = record.unit || 'kg'
        return <span>{qty.toLocaleString()} {unit}</span>
      }
    },
    {
      key: 'urgent_level',
      title: '紧急程度',
      dataIndex: 'urgent_level' as keyof PickingPlan,
      sortable: true,
      width: 140,
      align: 'center',
      render: (value) => {
        return <UrgentStars level={value as number} />
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof PickingPlan,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return (
          <StatusBadge
            type={config.type}
            text={config.text}
            dot
          />
        )
      }
    },
    {
      key: 'scheduled_date',
      title: '计划日期',
      dataIndex: 'scheduled_date' as keyof PickingPlan,
      sortable: true,
      width: 120
    },
    {
      key: 'assignments',
      title: '采摘员分配',
      width: 180,
      render: (_, record) => {
        return getAssignmentSummary(record.id)
      }
    }
  ]

  const actions: Action<PickingPlan>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit className="w-3.5 h-3.5" />,
      onClick: handleEdit,
      hidden: (record) => record.status === 'completed' || record.status === 'cancelled'
    },
    {
      key: 'assign',
      label: '分配采摘员',
      icon: <Users className="w-3.5 h-3.5" />,
      onClick: handleAssignClick,
      hidden: (record) => record.status === 'completed' || record.status === 'cancelled'
    },
    {
      key: 'complete',
      label: '标记完成',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: handleCompleteClick,
      hidden: (record) => record.status !== 'in_progress'
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  if (loading && plans.length === 0) {
    return <PlanSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <Calendar className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日计划</p>
            <p className="text-2xl font-bold text-dark-100">{stats.today}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <TrendingUp className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">进行中</p>
            <p className="text-2xl font-bold text-dark-100">{stats.inProgress}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-info-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-info-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待审批</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已完成</p>
            <p className="text-2xl font-bold text-dark-100">{stats.completed}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">采摘计划列表</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按状态筛选"
            >
              {statusFilterOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => handleDateFilter('startDate', e.target.value)}
              className="input-field w-auto text-sm"
              placeholder="开始日期"
              aria-label="开始日期"
            />
            <span className="text-dark-500">至</span>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => handleDateFilter('endDate', e.target.value)}
              className="input-field w-auto text-sm"
              placeholder="结束日期"
              aria-label="结束日期"
            />
          </div>
          <button
            type="button"
            className="btn-secondary flex items-center gap-2"
            onClick={handleGeneratePlans}
            disabled={generating}
          >
            <Sparkles className={cn('w-4 h-4', generating && 'animate-spin')} />
            {generating ? '生成中...' : '自动生成计划'}
          </button>
          <button
            type="button"
            className="btn-primary flex items-center gap-2"
            onClick={() => console.log('新建计划')}
          >
            <Plus className="w-4 h-4" />
            新建计划
          </button>
        </div>
      </div>

      <DataTable<PickingPlan>
        columns={columns}
        data={plans}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={handleSelectionChange as (keys: string[], records: PickingPlan[]) => void}
        actions={actions}
        searchable
        searchPlaceholder="搜索地块名称、作物、计划编号..."
        onSearch={handleSearch}
        emptyText="暂无采摘计划数据"
        onRowClick={handleView}
        stripe
        bordered
      />

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={() => { setDeleteModalOpen(false); setDeletingPlan(null) }}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除 <span className="font-semibold text-primary-400">{deletingPlan?.field_name}</span> 的采摘计划吗？
          </p>
          <p className="text-sm text-dark-400">
            计划日期：{deletingPlan?.scheduled_date}
          </p>
          <p className="text-sm text-danger-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={assignModalOpen}
        title="分配采摘员"
        onClose={() => { setAssignModalOpen(false); setAssigningPlan(null) }}
        onConfirm={handleSubmit(handleAssignSubmit)}
        confirmText={assignLoading ? '分配中...' : '确认分配'}
        cancelText="取消"
        width="lg"
      >
        <form onSubmit={handleSubmit(handleAssignSubmit)} className="space-y-4">
          {assigningPlan && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">地块</span>
                  <span className="text-dark-200">{assigningPlan.field_name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">作物</span>
                  <span className="text-dark-200">{assigningPlan.crop_name || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">计划日期</span>
                  <span className="text-dark-200">{assigningPlan.scheduled_date}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">预计产量</span>
                  <span className="text-dark-200">{assigningPlan.expected_quantity} {assigningPlan.unit}</span>
                </div>
              </div>
            </div>
          )}

          {planAssignments.length > 0 && (
            <div>
              <p className="text-sm text-dark-400 mb-2">已分配采摘员：</p>
              <div className="space-y-2">
                {planAssignments.filter(a => a.status !== 'cancelled').map(assignment => (
                  <div key={assignment.id} className="flex items-center justify-between bg-dark-800/30 rounded-lg p-3">
                    <div className="flex items-center gap-3">
                      <Users className="w-4 h-4 text-primary-400" />
                      <span className="text-dark-200">{assignment.picker_name}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-dark-400">
                      <span>{assignment.assigned_hours} 小时</span>
                      <span>预计 {assignment.estimated_quantity} kg</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="picker_id" className="block text-sm font-medium text-dark-300 mb-1.5">
              选择采摘员 <span className="text-danger-400">*</span>
            </label>
            {loadingPickers ? (
              <div className="h-10 flex items-center">
                <Loading size="sm" text="加载中..." />
              </div>
            ) : (
              <select
                id="picker_id"
                {...register('picker_id')}
                className={cn(
                  'select-field',
                  errors.picker_id && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={errors.picker_id ? 'true' : 'false'}
              >
                <option value="">请选择采摘员</option>
                {availablePickers.map(picker => (
                  <option key={picker.id} value={picker.id}>
                    {picker.name}（{picker.employee_no}）- {picker.skill_level}
                  </option>
                ))}
              </select>
            )}
            {errors.picker_id && (
              <p className="mt-1 text-sm text-danger-400">{errors.picker_id.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="assigned_hours" className="block text-sm font-medium text-dark-300 mb-1.5">
                分配工时（小时） <span className="text-danger-400">*</span>
              </label>
              <input
                id="assigned_hours"
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                {...register('assigned_hours', { valueAsNumber: true })}
                className={cn(
                  'input-field',
                  errors.assigned_hours && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={errors.assigned_hours ? 'true' : 'false'}
              />
              {errors.assigned_hours && (
                <p className="mt-1 text-sm text-danger-400">{errors.assigned_hours.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="estimated_quantity" className="block text-sm font-medium text-dark-300 mb-1.5">
                预计采摘量（kg）
              </label>
              <input
                id="estimated_quantity"
                type="number"
                min="0"
                {...register('estimated_quantity', { valueAsNumber: true })}
                className={cn(
                  'input-field',
                  errors.estimated_quantity && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={errors.estimated_quantity ? 'true' : 'false'}
              />
              {errors.estimated_quantity && (
                <p className="mt-1 text-sm text-danger-400">{errors.estimated_quantity.message}</p>
              )}
            </div>
          </div>

          {selectedPickerId && (
            <div className="bg-info-500/10 border border-info-500/30 rounded-lg p-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-info-400 mt-0.5 flex-shrink-0" />
                <div className="text-sm text-info-400">
                  系统根据采摘员效率自动计算预计采摘量，您可以手动调整。
                </div>
              </div>
            </div>
          )}
        </form>
        {assignLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="采摘计划详情"
        onClose={() => { setDetailModalOpen(false); setDetailPlan(null); setDetailAssignments([]) }}
        showConfirm={false}
        width="lg"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailPlan ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">计划编号</span>
                    <span className="font-mono text-dark-200">{detailPlan.id.slice(0, 12)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">地块名称</span>
                    <span className="text-dark-200">{detailPlan.field_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">作物</span>
                    <span className="text-dark-200">{detailPlan.crop_name || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">计划日期</span>
                    <span className="text-dark-200">{detailPlan.scheduled_date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">状态</span>
                    <StatusBadge
                      type={statusMap[detailPlan.status]?.type || 'info'}
                      text={statusMap[detailPlan.status]?.text || detailPlan.status}
                      dot
                    />
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">采摘信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">预计产量</span>
                    <span className="text-dark-200">{detailPlan.expected_quantity} {detailPlan.unit}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">实际产量</span>
                    <span className="text-dark-200">{detailPlan.actual_quantity ?? '-'} {detailPlan.unit}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">紧急程度</span>
                    <UrgentStars level={detailPlan.urgent_level} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">关联订单</span>
                    <span className="text-dark-200">{detailPlan.order_no || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailPlan.created_at}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">采摘员分配</h3>
              {detailAssignments.filter(a => a.status !== 'cancelled').length === 0 ? (
                <p className="text-dark-500 text-center py-4">暂无采摘员分配</p>
              ) : (
                <div className="space-y-2">
                  {detailAssignments.filter(a => a.status !== 'cancelled').map(assignment => (
                    <div key={assignment.id} className="flex items-center justify-between bg-dark-800/30 rounded-lg p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center">
                          <Users className="w-4 h-4 text-primary-400" />
                        </div>
                        <div>
                          <p className="text-dark-200">{assignment.picker_name}</p>
                          <p className="text-xs text-dark-500">{assignment.status}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 text-sm">
                        <div className="text-right">
                          <p className="text-dark-400">分配工时</p>
                          <p className="text-dark-200">{assignment.assigned_hours} 小时</p>
                        </div>
                        <div className="text-right">
                          <p className="text-dark-400">预计采摘</p>
                          <p className="text-dark-200">{assignment.estimated_quantity} kg</p>
                        </div>
                        <div className="text-right">
                          <p className="text-dark-400">实际采摘</p>
                          <p className="text-dark-200">{assignment.actual_quantity ?? '-'} kg</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={completeModalOpen}
        title="标记完成"
        onClose={() => { setCompleteModalOpen(false); setCompletingPlan(null) }}
        onConfirm={handleCompleteConfirm}
        confirmText={completeLoading ? '处理中...' : '确认完成'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要将 <span className="font-semibold text-primary-400">{completingPlan?.field_name}</span> 的采摘计划标记为完成吗？
          </p>
          <p className="text-sm text-dark-400">
            预计产量：{completingPlan?.expected_quantity} {completingPlan?.unit}
          </p>
          <div className="bg-warning-500/10 border border-warning-500/30 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-warning-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-warning-400">
                标记完成后，实际产量将默认设置为预计产量，您可以后续调整。
              </div>
            </div>
          </div>
        </div>
        {completeLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
