import { useState, useEffect, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  CheckCircle,
  XCircle,
  RefreshCw,
  Clock,
  Filter,
  Calendar,
  User,
  ArrowRight,
  Undo2,
  AlertCircle,
  CheckCheck,
  X
} from 'lucide-react'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getShiftSwaps,
  getShiftSwap,
  createShiftSwap,
  approveShiftSwap,
  cancelShiftSwap,
  getShiftSwapStats
} from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import type { ShiftSwapRequest, PaginationResult, PaginationParams, ShiftSwapQueryParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const SHIFTS = [
  { value: 'morning', label: '早班', time: '06:00-12:00' },
  { value: 'afternoon', label: '中班', time: '12:00-18:00' },
  { value: 'evening', label: '晚班', time: '18:00-24:00' }
]

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  pending: { type: 'pending', text: '待审批' },
  approved: { type: 'success', text: '已批准' },
  rejected: { type: 'danger', text: '已拒绝' },
  cancelled: { type: 'info', text: '已撤回' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待审批' },
  { value: 'approved', label: '已批准' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'cancelled', label: '已撤回' }
]

const createSchema = z.object({
  target_date: z.string().nonempty('请选择调班日期'),
  original_shift: z.string().nonempty('请选择原班次'),
  target_shift: z.string().nonempty('请选择目标班次'),
  reason: z.string().max(500, '申请原因不能超过500个字符').optional()
}).refine((data) => data.target_shift !== data.original_shift, {
  message: '目标班次不能与原班次相同',
  path: ['target_shift']
})

const approvalSchema = z.object({
  comments: z.string().max(500, '审批意见不能超过500个字符').optional()
})

type CreateFormData = z.infer<typeof createSchema>
type ApprovalFormData = z.infer<typeof approvalSchema>

function getShiftLabel(value: string): string {
  const shift = SHIFTS.find(s => s.value === value)
  return shift ? `${shift.label}(${shift.time})` : value
}

function getWeekRange() {
  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
  monday.setHours(0, 0, 0, 0)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  sunday.setHours(23, 59, 59, 999)
  return {
    start: monday.toISOString().split('T')[0],
    end: sunday.toISOString().split('T')[0]
  }
}

interface StatsData {
  pending: number
  approved: number
  rejected: number
  this_week: number
}

export default function ShiftSwapList() {
  const { user } = useAuthStore()
  const [swaps, setSwaps] = useState<ShiftSwapRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<StatsData>({ pending: 0, approved: 0, rejected: 0, this_week: 0 })
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ start_date?: string; end_date?: string }>({})
  const [pagination, setPagination] = useState<PaginationResult<ShiftSwapRequest>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [searchKeyword, setSearchKeyword] = useState('')

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedSwap, setSelectedSwap] = useState<ShiftSwapRequest | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [approvalModalOpen, setApprovalModalOpen] = useState(false)
  const [approvalType, setApprovalType] = useState<'approve' | 'reject'>('approve')
  const [approvingSwap, setApprovingSwap] = useState<ShiftSwapRequest | null>(null)
  const [approvalLoading, setApprovalLoading] = useState(false)

  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancellingSwap, setCancellingSwap] = useState<ShiftSwapRequest | null>(null)
  const [cancelLoading, setCancelLoading] = useState(false)

  const { register: registerCreate, handleSubmit: handleSubmitCreate, reset: resetCreate, watch: watchCreate, formState: { errors: errorsCreate } } = useForm<CreateFormData>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      target_date: '',
      original_shift: '',
      target_shift: '',
      reason: ''
    }
  })

  const watchOriginalShift = watchCreate('original_shift')
  const watchTargetShift = watchCreate('target_shift')

  const { register: registerApproval, handleSubmit: handleSubmitApproval, reset: resetApproval, formState: { errors: errorsApproval } } = useForm<ApprovalFormData>({
    resolver: zodResolver(approvalSchema),
    defaultValues: {
      comments: ''
    }
  })

  const fetchStats = useCallback(async () => {
    try {
      const response = await getShiftSwapStats()
      if (response.success && response.data) {
        setStats(response.data)
      }
    } catch (error) {
      console.error('获取统计数据失败:', error)
    }
  }, [])

  const fetchSwaps = useCallback(async (params?: ShiftSwapQueryParams) => {
    setLoading(true)
    try {
      const response = await getShiftSwaps(params)
      if (response.success && response.data) {
        setSwaps(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取调班申请列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSwaps({ page: 1, pageSize: 10 })
    fetchStats()
  }, [fetchSwaps, fetchStats])

  const handlePageChange = (params: PaginationParams) => {
    fetchSwaps({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      ...dateRange,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchSwaps({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      ...dateRange,
      keyword: keyword || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
    fetchSwaps({
      page: 1,
      pageSize: 10,
      status: status || undefined,
      ...dateRange,
      keyword: searchKeyword || undefined
    })
  }

  const handleDateFilter = (type: 'start' | 'end', value: string) => {
    const newRange = { ...dateRange }
    if (type === 'start') {
      newRange.start_date = value || undefined
    } else {
      newRange.end_date = value || undefined
    }
    if (newRange.start_date && newRange.end_date && newRange.start_date > newRange.end_date) {
      newRange.start_date = newRange.end_date
    }
    setDateRange(newRange)
    fetchSwaps({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      ...newRange,
      keyword: searchKeyword || undefined
    })
  }

  const handleThisWeekFilter = () => {
    const week = getWeekRange()
    setDateRange({ start_date: week.start, end_date: week.end })
    fetchSwaps({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: week.start,
      end_date: week.end,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearDateFilter = () => {
    setDateRange({})
    fetchSwaps({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleView = async (record: ShiftSwapRequest) => {
    setDetailLoading(true)
    try {
      const response = await getShiftSwap(record.id)
      if (response.success && response.data) {
        setSelectedSwap(response.data)
        setDetailModalOpen(true)
      }
    } catch (error) {
      console.error('获取调班详情失败:', error)
    } finally {
      setDetailLoading(false)
    }
  }

  const handleApproveClick = (record: ShiftSwapRequest) => {
    setApprovingSwap(record)
    setApprovalType('approve')
    resetApproval()
    setApprovalModalOpen(true)
  }

  const handleRejectClick = (record: ShiftSwapRequest) => {
    setApprovingSwap(record)
    setApprovalType('reject')
    resetApproval()
    setApprovalModalOpen(true)
  }

  const handleApprovalSubmit = async (data: ApprovalFormData) => {
    if (!approvingSwap) return
    setApprovalLoading(true)
    try {
      const response = await approveShiftSwap(approvingSwap.id, approvalType, data.comments)
      if (response.success) {
        setApprovalModalOpen(false)
        setApprovingSwap(null)
        resetApproval()
        fetchSwaps({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          ...dateRange,
          keyword: searchKeyword || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('审批失败:', error)
    } finally {
      setApprovalLoading(false)
    }
  }

  const handleApprovalCancel = () => {
    setApprovalModalOpen(false)
    setApprovingSwap(null)
    resetApproval()
  }

  const handleCancelClick = (record: ShiftSwapRequest) => {
    setCancellingSwap(record)
    setCancelModalOpen(true)
  }

  const handleCancelConfirm = async () => {
    if (!cancellingSwap) return
    setCancelLoading(true)
    try {
      const response = await cancelShiftSwap(cancellingSwap.id)
      if (response.success) {
        setCancelModalOpen(false)
        setCancellingSwap(null)
        fetchSwaps({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          ...dateRange,
          keyword: searchKeyword || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('撤回失败:', error)
    } finally {
      setCancelLoading(false)
    }
  }

  const handleCancelCancel = () => {
    setCancelModalOpen(false)
    setCancellingSwap(null)
  }

  const handleCreateClick = () => {
    resetCreate()
    setCreateModalOpen(true)
  }

  const handleCreateSubmit = async (data: CreateFormData) => {
    setCreateLoading(true)
    try {
      const response = await createShiftSwap(data)
      if (response.success) {
        setCreateModalOpen(false)
        resetCreate()
        fetchSwaps({
          page: 1,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          ...dateRange,
          keyword: searchKeyword || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('创建调班申请失败:', error)
    } finally {
      setCreateLoading(false)
    }
  }

  const handleCreateCancel = () => {
    setCreateModalOpen(false)
    resetCreate()
  }

  const isRequester = (record: ShiftSwapRequest): boolean => {
    return user?.id === record.requester_id
  }

  const canCancel = (record: ShiftSwapRequest): boolean => {
    return isRequester(record) && record.status === 'pending'
  }

  const canApprove = (record: ShiftSwapRequest): boolean => {
    return record.status === 'pending' && !isRequester(record)
  }

  const columns: Column<ShiftSwapRequest>[] = [
    {
      key: 'id',
      title: '申请编号',
      dataIndex: 'id' as keyof ShiftSwapRequest,
      sortable: true,
      width: 140,
      render: (value) => {
        return <span className="font-mono text-sm text-dark-300">{String(value).slice(0, 8).toUpperCase()}</span>
      }
    },
    {
      key: 'requester_name',
      title: '申请人',
      dataIndex: 'requester_name' as keyof ShiftSwapRequest,
      sortable: true,
      width: 100
    },
    {
      key: 'target_date',
      title: '调班日期',
      dataIndex: 'target_date' as keyof ShiftSwapRequest,
      sortable: true,
      width: 120,
      render: (value) => {
        try {
          return format(new Date(String(value)), 'yyyy-MM-dd', { locale: zhCN })
        } catch {
          return String(value)
        }
      }
    },
    {
      key: 'original_shift',
      title: '原班次',
      dataIndex: 'original_shift' as keyof ShiftSwapRequest,
      width: 140,
      render: (value) => getShiftLabel(String(value))
    },
    {
      key: 'target_shift',
      title: '目标班次',
      dataIndex: 'target_shift' as keyof ShiftSwapRequest,
      width: 140,
      render: (value) => (
        <span className="text-primary-400">{getShiftLabel(String(value))}</span>
      )
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof ShiftSwapRequest,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = String(value)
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
      key: 'created_at',
      title: '申请时间',
      dataIndex: 'created_at' as keyof ShiftSwapRequest,
      sortable: true,
      width: 160,
      render: (value) => {
        try {
          return format(new Date(String(value)), 'yyyy-MM-dd HH:mm', { locale: zhCN })
        } catch {
          return String(value)
        }
      }
    }
  ]

  const actions: Action<ShiftSwapRequest>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'approve',
      label: '批准',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: handleApproveClick,
      hidden: (record) => !canApprove(record)
    },
    {
      key: 'reject',
      label: '拒绝',
      icon: <XCircle className="w-3.5 h-3.5" />,
      onClick: handleRejectClick,
      hidden: (record) => !canApprove(record),
      danger: true
    },
    {
      key: 'cancel',
      label: '撤回',
      icon: <Undo2 className="w-3.5 h-3.5" />,
      onClick: handleCancelClick,
      hidden: (record) => !canCancel(record)
    }
  ]

  const renderTimeline = (swap: ShiftSwapRequest) => {
    const timeline = [
      {
        key: 'apply',
        title: '提交申请',
        time: swap.created_at,
        description: `${swap.requester_name} 提交调班申请`,
        status: 'completed' as const,
        icon: <User className="w-4 h-4" />
      },
      {
        key: 'approve',
        title: '审批',
        time: swap.approved_at,
        description: swap.approver_name ? `${swap.approver_name} 进行审批` : '等待审批',
        status: swap.status === 'pending' ? 'current' as const : (swap.status === 'cancelled' ? 'cancelled' as const : 'completed' as const),
        icon: swap.status === 'approved' ? <CheckCircle className="w-4 h-4" /> : (swap.status === 'rejected' ? <XCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />)
      },
      {
        key: 'result',
        title: '结果',
        time: swap.approved_at,
        description: swap.status === 'approved' ? '调班申请已批准' : (swap.status === 'rejected' ? '调班申请已拒绝' : (swap.status === 'cancelled' ? '申请已撤回' : '待处理')),
        status: swap.status === 'pending' ? 'pending' as const : (swap.status === 'cancelled' ? 'cancelled' as const : 'completed' as const),
        icon: swap.status === 'approved' ? <CheckCheck className="w-4 h-4" /> : (swap.status === 'rejected' ? <XCircle className="w-4 h-4" /> : (swap.status === 'cancelled' ? <X className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />))
      }
    ]

    return (
      <div className="relative">
        {timeline.map((item, index) => (
          <div key={item.key} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center border-2 flex-shrink-0',
                item.status === 'completed' && 'bg-primary-500/20 border-primary-500 text-primary-400',
                item.status === 'current' && 'bg-warning-500/20 border-warning-500 text-warning-400',
                item.status === 'pending' && 'bg-dark-700 border-dark-600 text-dark-400',
                item.status === 'cancelled' && 'bg-dark-700 border-dark-600 text-dark-400'
              )}>
                {item.icon}
              </div>
              {index < timeline.length - 1 && (
                <div className={cn(
                  'w-0.5 flex-1 my-1',
                  item.status === 'completed' ? 'bg-primary-500' : 'bg-dark-700'
                )} />
              )}
            </div>
            <div className="flex-1 pb-6">
              <div className="flex items-center gap-2">
                <h4 className={cn(
                  'font-medium',
                  item.status === 'completed' ? 'text-primary-400' :
                  item.status === 'current' ? 'text-warning-400' :
                  item.status === 'cancelled' ? 'text-dark-400' : 'text-dark-400'
                )}>
                  {item.title}
                </h4>
                {item.time && (
                  <span className="text-xs text-dark-500">
                    {format(new Date(item.time), 'yyyy-MM-dd HH:mm', { locale: zhCN })}
                  </span>
                )}
              </div>
              <p className="text-sm text-dark-400 mt-1">{item.description}</p>
              {item.key === 'result' && swap.approval_comments && (
                <p className="text-sm text-dark-400 mt-2 bg-dark-800/50 rounded-lg p-3">
                  审批意见：{swap.approval_comments}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待审批</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已批准</p>
            <p className="text-2xl font-bold text-dark-100">{stats.approved}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-danger-500/20 flex items-center justify-center">
            <XCircle className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已拒绝</p>
            <p className="text-2xl font-bold text-dark-100">{stats.rejected}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-secondary-500/20 flex items-center justify-center">
            <Calendar className="w-6 h-6 text-secondary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">本周申请</p>
            <p className="text-2xl font-bold text-dark-100">{stats.this_week}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">调班申请</h1>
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
          <div className="flex items-center gap-1">
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="date"
                value={dateRange.start_date || ''}
                onChange={(e) => handleDateFilter('start', e.target.value)}
                className="input-field pl-9 w-auto"
                placeholder="开始日期"
              />
            </div>
            <ArrowRight className="w-4 h-4 text-dark-500" />
            <input
              type="date"
              value={dateRange.end_date || ''}
              onChange={(e) => handleDateFilter('end', e.target.value)}
              className="input-field w-auto"
              placeholder="结束日期"
            />
          </div>
          <button
            type="button"
            className="btn-secondary text-sm px-3 py-1.5"
            onClick={handleThisWeekFilter}
          >
            本周
          </button>
          {(dateRange.start_date || dateRange.end_date) && (
            <button
              type="button"
              className="btn-secondary text-sm px-3 py-1.5 text-danger-400 hover:text-danger-300"
              onClick={handleClearDateFilter}
            >
              清除日期
            </button>
          )}
          <button
            type="button"
            className="btn-primary flex items-center gap-2"
            onClick={handleCreateClick}
          >
            <Plus className="w-4 h-4" />
            新增申请
          </button>
        </div>
      </div>

      <DataTable<ShiftSwapRequest>
        columns={columns}
        data={swaps}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable
        searchPlaceholder="搜索申请编号、申请人..."
        onSearch={handleSearch}
        emptyText="暂无调班申请数据"
        stripe
        bordered
      />

      <Modal
        open={createModalOpen}
        title="新增调班申请"
        onClose={handleCreateCancel}
        onConfirm={handleSubmitCreate(handleCreateSubmit)}
        confirmText={createLoading ? '提交中...' : '提交申请'}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={handleSubmitCreate(handleCreateSubmit)} className="space-y-4">
          <div>
            <label htmlFor="target_date" className="block text-sm font-medium text-dark-300 mb-1.5">
              调班日期 <span className="text-danger-400">*</span>
            </label>
            <input
              type="date"
              id="target_date"
              {...registerCreate('target_date')}
              min={new Date().toISOString().split('T')[0]}
              className={cn(
                'input-field',
                errorsCreate.target_date && 'border-danger-500 focus:ring-danger-500'
              )}
            />
            {errorsCreate.target_date && (
              <p className="mt-1 text-sm text-danger-400">{errorsCreate.target_date.message as string}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="original_shift" className="block text-sm font-medium text-dark-300 mb-1.5">
                原班次 <span className="text-danger-400">*</span>
              </label>
              <select
                id="original_shift"
                {...registerCreate('original_shift')}
                className={cn(
                  'select-field',
                  errorsCreate.original_shift && 'border-danger-500 focus:ring-danger-500'
                )}
              >
                <option value="">请选择班次</option>
                {SHIFTS.map(shift => (
                  <option key={shift.value} value={shift.value}>
                    {shift.label}({shift.time})
                  </option>
                ))}
              </select>
              {errorsCreate.original_shift && (
                <p className="mt-1 text-sm text-danger-400">{errorsCreate.original_shift.message as string}</p>
              )}
            </div>
            <div>
              <label htmlFor="target_shift" className="block text-sm font-medium text-dark-300 mb-1.5">
                目标班次 <span className="text-danger-400">*</span>
              </label>
              <select
                id="target_shift"
                {...registerCreate('target_shift')}
                className={cn(
                  'select-field',
                  errorsCreate.target_shift && 'border-danger-500 focus:ring-danger-500'
                )}
              >
                <option value="">请选择班次</option>
                {SHIFTS.filter(s => s.value !== watchOriginalShift).map(shift => (
                  <option key={shift.value} value={shift.value}>
                    {shift.label}({shift.time})
                  </option>
                ))}
              </select>
              {errorsCreate.target_shift && (
                <p className="mt-1 text-sm text-danger-400">{errorsCreate.target_shift.message as string}</p>
              )}
            </div>
          </div>

          {watchOriginalShift && watchTargetShift && watchOriginalShift !== watchTargetShift && (
            <div className="bg-primary-500/10 border border-primary-500/30 rounded-lg p-3 flex items-start gap-2">
              <ArrowRight className="w-4 h-4 text-primary-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm">
                <p className="text-primary-300">
                  调班预览：<span className="text-dark-200">{getShiftLabel(watchOriginalShift)}</span>
                  {' → '}
                  <span className="text-primary-400">{getShiftLabel(watchTargetShift)}</span>
                </p>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="reason" className="block text-sm font-medium text-dark-300 mb-1.5">
              申请原因 <span className="text-dark-500">(可选)</span>
            </label>
            <textarea
              id="reason"
              {...registerCreate('reason')}
              rows={4}
              placeholder="请描述调班原因..."
              className={cn(
                'input-field resize-none',
                errorsCreate.reason && 'border-danger-500 focus:ring-danger-500'
              )}
            />
            {errorsCreate.reason && (
              <p className="mt-1 text-sm text-danger-400">{errorsCreate.reason.message}</p>
            )}
          </div>
        </form>
        {createLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="调班申请详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        showCancel={false}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            {selectedSwap && canApprove(selectedSwap) && (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setDetailModalOpen(false)
                    handleRejectClick(selectedSwap)
                  }}
                >
                  <XCircle className="w-4 h-4" />
                  拒绝
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setDetailModalOpen(false)
                    handleApproveClick(selectedSwap)
                  }}
                >
                  <CheckCircle className="w-4 h-4" />
                  批准
                </button>
              </>
            )}
            {selectedSwap && canCancel(selectedSwap) && (
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  setDetailModalOpen(false)
                  handleCancelClick(selectedSwap)
                }}
              >
                <Undo2 className="w-4 h-4" />
                撤回申请
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDetailModalOpen(false)}
            >
              关闭
            </button>
          </div>
        }
      >
        {detailLoading ? (
          <Loading text="加载中..." />
        ) : selectedSwap ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-dark-400">申请编号</p>
                <p className="font-mono text-dark-200">{selectedSwap.id.slice(0, 8).toUpperCase()}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">申请人</p>
                <p className="text-dark-200">{selectedSwap.requester_name}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">调班日期</p>
                <p className="text-dark-200">
                  {format(new Date(selectedSwap.target_date), 'yyyy-MM-dd EEEE', { locale: zhCN })}
                </p>
              </div>
              <div>
                <p className="text-sm text-dark-400">状态</p>
                <StatusBadge
                  type={statusMap[selectedSwap.status]?.type || 'info'}
                  text={statusMap[selectedSwap.status]?.text || selectedSwap.status}
                  dot
                />
              </div>
              <div>
                <p className="text-sm text-dark-400">原班次</p>
                <p className="text-dark-200">{getShiftLabel(selectedSwap.original_shift)}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">目标班次</p>
                <p className="text-primary-400">{getShiftLabel(selectedSwap.target_shift)}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">申请时间</p>
                <p className="text-dark-200">
                  {format(new Date(selectedSwap.created_at), 'yyyy-MM-dd HH:mm', { locale: zhCN })}
                </p>
              </div>
              {selectedSwap.approver_name && (
                <div>
                  <p className="text-sm text-dark-400">审批人</p>
                  <p className="text-dark-200">{selectedSwap.approver_name}</p>
                </div>
              )}
            </div>

            {selectedSwap.reason && (
              <div className="bg-dark-800/50 rounded-lg p-4">
                <p className="text-sm text-dark-400 mb-2">申请原因</p>
                <p className="text-dark-200">{selectedSwap.reason}</p>
              </div>
            )}

            <div>
              <h3 className="text-lg font-semibold text-dark-100 mb-4">审批流程</h3>
              {renderTimeline(selectedSwap)}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={approvalModalOpen}
        title={approvalType === 'approve' ? '批准调班申请' : '拒绝调班申请'}
        onClose={handleApprovalCancel}
        onConfirm={handleSubmitApproval(handleApprovalSubmit)}
        confirmText={approvalLoading ? '提交中...' : (approvalType === 'approve' ? '确认批准' : '确认拒绝')}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={handleSubmitApproval(handleApprovalSubmit)} className="space-y-4">
          {approvingSwap && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">申请人</span>
                <span className="text-dark-200">{approvingSwap.requester_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">调班日期</span>
                <span className="text-dark-200">
                  {format(new Date(approvingSwap.target_date), 'yyyy-MM-dd', { locale: zhCN })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">调班内容</span>
                <div className="flex items-center gap-2">
                  <span className="text-dark-200">{getShiftLabel(approvingSwap.original_shift)}</span>
                  <ArrowRight className="w-4 h-4 text-primary-400" />
                  <span className="text-primary-400">{getShiftLabel(approvingSwap.target_shift)}</span>
                </div>
              </div>
              {approvingSwap.reason && (
                <div>
                  <span className="text-sm text-dark-400">申请原因</span>
                  <p className="text-dark-200 mt-1">{approvingSwap.reason}</p>
                </div>
              )}
            </div>
          )}

          <div>
            <label htmlFor="approval-comments" className="block text-sm font-medium text-dark-300 mb-1.5">
              审批意见 <span className="text-dark-500">(可选)</span>
            </label>
            <textarea
              id="approval-comments"
              {...registerApproval('comments')}
              rows={4}
              placeholder="请输入审批意见..."
              className={cn(
                'input-field resize-none',
                errorsApproval.comments && 'border-danger-500 focus:ring-danger-500'
              )}
            />
            {errorsApproval.comments && (
              <p className="mt-1 text-sm text-danger-400">{errorsApproval.comments.message}</p>
            )}
          </div>
        </form>
        {approvalLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={cancelModalOpen}
        title="确认撤回"
        onClose={handleCancelCancel}
        onConfirm={handleCancelConfirm}
        confirmText={cancelLoading ? '撤回中...' : '确认撤回'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要撤回 <span className="font-semibold text-primary-400">{cancellingSwap?.requester_name}</span> 的调班申请吗？
          </p>
          {cancellingSwap && (
            <p className="text-sm text-dark-400">
              调班日期：{format(new Date(cancellingSwap.target_date), 'yyyy-MM-dd', { locale: zhCN })}
              <br />
              {getShiftLabel(cancellingSwap.original_shift)} → {getShiftLabel(cancellingSwap.target_shift)}
            </p>
          )}
          <p className="text-sm text-dark-400">
            撤回后申请将被取消，如需调班请重新提交。
          </p>
        </div>
        {cancelLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
