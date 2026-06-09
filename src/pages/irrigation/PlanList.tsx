import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Eye, Trash2, CheckCircle, XCircle, RefreshCw, Droplets, Filter, Clock } from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getIrrigationPlans,
  deleteIrrigationPlan,
  approveIrrigationPlan,
  generateIrrigationPlans,
  getPendingPlansCount
} from '../../services/api'
import { ROUTES } from '../../routes'
import type { IrrigationPlan, PaginationResult, PaginationParams, IrrigationPlanQueryParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  pending: { type: 'pending', text: '待审批' },
  approved: { type: 'success', text: '已批准' },
  rejected: { type: 'danger', text: '已拒绝' },
  executed: { type: 'info', text: '已执行' }
}

const filterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待审批' },
  { value: 'approved', label: '已批准' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'executed', label: '已执行' }
]

const approvalSchema = z.object({
  comments: z.string().max(500, '审批意见不能超过500个字符').optional()
})

type ApprovalFormData = z.infer<typeof approvalSchema>

function PlanSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-20 bg-dark-800/50 rounded-lg" />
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

export default function PlanList() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<IrrigationPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [pagination, setPagination] = useState<PaginationResult<IrrigationPlan>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<IrrigationPlan[]>([])
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingPlan, setDeletingPlan] = useState<IrrigationPlan | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [approvalModalOpen, setApprovalModalOpen] = useState(false)
  const [approvalType, setApprovalType] = useState<'approve' | 'reject'>('approve')
  const [approvingPlan, setApprovingPlan] = useState<IrrigationPlan | null>(null)
  const [isBatchApproval, setIsBatchApproval] = useState(false)
  const [approvalLoading, setApprovalLoading] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')

  const { register, handleSubmit, reset, formState: { errors } } = useForm<ApprovalFormData>({
    resolver: zodResolver(approvalSchema),
    defaultValues: {
      comments: ''
    }
  })

  const fetchPendingCount = useCallback(async () => {
    try {
      const response = await getPendingPlansCount()
      if (response.success && response.data) {
        setPendingCount(response.data.count)
      }
    } catch (error) {
      console.error('获取待审批数量失败:', error)
    }
  }, [])

  const fetchPlans = useCallback(async (params?: IrrigationPlanQueryParams) => {
    setLoading(true)
    try {
      const response = await getIrrigationPlans(params)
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
      console.error('获取灌溉方案列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPlans({ page: 1, pageSize: 10 })
    fetchPendingCount()
  }, [fetchPlans, fetchPendingCount])

  const handlePageChange = (params: PaginationParams) => {
    fetchPlans({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchPlans({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchPlans({
      page: 1,
      pageSize: 10,
      status: status || undefined
    })
  }

  const handleView = (record: IrrigationPlan) => {
    navigate(ROUTES.IRRIGATION_PLANS_DETAIL.replace(':id', record.id))
  }

  const handleDeleteClick = (record: IrrigationPlan) => {
    setDeletingPlan(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingPlan) return

    setDeleteLoading(true)
    try {
      const response = await deleteIrrigationPlan(deletingPlan.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingPlan(null)
        fetchPlans({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined
        })
        fetchPendingCount()
      }
    } catch (error) {
      console.error('删除灌溉方案失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingPlan(null)
  }

  const handleApproveClick = (record: IrrigationPlan) => {
    setApprovingPlan(record)
    setApprovalType('approve')
    setIsBatchApproval(false)
    reset()
    setApprovalModalOpen(true)
  }

  const handleRejectClick = (record: IrrigationPlan) => {
    setApprovingPlan(record)
    setApprovalType('reject')
    setIsBatchApproval(false)
    reset()
    setApprovalModalOpen(true)
  }

  const handleBatchApprove = () => {
    const pendingPlans = selectedRows.filter(p => p.status === 'pending')
    if (pendingPlans.length === 0) return

    setApprovingPlan(null)
    setApprovalType('approve')
    setIsBatchApproval(true)
    reset()
    setApprovalModalOpen(true)
  }

  const handleBatchReject = () => {
    const pendingPlans = selectedRows.filter(p => p.status === 'pending')
    if (pendingPlans.length === 0) return

    setApprovingPlan(null)
    setApprovalType('reject')
    setIsBatchApproval(true)
    reset()
    setApprovalModalOpen(true)
  }

  const handleApprovalSubmit = async (data: ApprovalFormData) => {
    setApprovalLoading(true)
    try {
      if (isBatchApproval) {
        const pendingPlans = selectedRows.filter(p => p.status === 'pending')
        const results = await Promise.all(
          pendingPlans.map(plan =>
            approveIrrigationPlan(plan.id, approvalType, data.comments)
          )
        )
        const allSuccess = results.every(r => r.success)
        if (allSuccess) {
          setApprovalModalOpen(false)
          setSelectedRowKeys([])
          setSelectedRows([])
          fetchPlans({
            page: pagination.page,
            pageSize: pagination.pageSize,
            status: statusFilter || undefined
          })
          fetchPendingCount()
        }
      } else if (approvingPlan) {
        const response = await approveIrrigationPlan(approvingPlan.id, approvalType, data.comments)
        if (response.success) {
          setApprovalModalOpen(false)
          setApprovingPlan(null)
          fetchPlans({
            page: pagination.page,
            pageSize: pagination.pageSize,
            status: statusFilter || undefined
          })
          fetchPendingCount()
        }
      }
    } catch (error) {
      console.error('审批失败:', error)
    } finally {
      setApprovalLoading(false)
    }
  }

  const handleApprovalCancel = () => {
    setApprovalModalOpen(false)
    setApprovingPlan(null)
    setIsBatchApproval(false)
    reset()
  }

  const handleGeneratePlans = async () => {
    setGenerating(true)
    try {
      const response = await generateIrrigationPlans()
      if (response.success) {
        fetchPlans({
          page: 1,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined
        })
        fetchPendingCount()
      }
    } catch (error) {
      console.error('生成今日方案失败:', error)
    } finally {
      setGenerating(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: IrrigationPlan[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const filteredSelectedPendingCount = useMemo(() => {
    return selectedRows.filter(p => p.status === 'pending').length
  }, [selectedRows])

  const columns: Column<IrrigationPlan>[] = [
    {
      key: 'date',
      title: '日期',
      dataIndex: 'date' as keyof IrrigationPlan,
      sortable: true,
      width: 120
    },
    {
      key: 'field_name',
      title: '地块名称',
      dataIndex: 'field_name' as keyof IrrigationPlan,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'irrigation_amount',
      title: '灌溉量',
      dataIndex: 'irrigation_amount' as keyof IrrigationPlan,
      sortable: true,
      width: 120,
      align: 'right',
      render: (value) => {
        const amount = value as number
        return <span>{amount} m³/亩</span>
      }
    },
    {
      key: 'fertilizers',
      title: '施肥信息',
      dataIndex: 'fertilizers' as keyof IrrigationPlan,
      width: 180,
      ellipsis: true,
      render: (value) => {
        return <span>{String(value || '-')}</span>
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof IrrigationPlan,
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
      key: 'approver_name',
      title: '审批人',
      dataIndex: 'approver_name' as keyof IrrigationPlan,
      width: 100,
      render: (value) => {
        return <span>{String(value || '-')}</span>
      }
    }
  ]

  const actions: Action<IrrigationPlan>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'approve',
      label: '审批',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: handleApproveClick,
      hidden: (record) => record.status !== 'pending'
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待审批方案</p>
            <p className="text-2xl font-bold text-dark-100">{pendingCount}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <Droplets className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日方案</p>
            <p className="text-2xl font-bold text-dark-100">
              {plans.filter(p => p.date === new Date().toISOString().split('T')[0]).length}
            </p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已执行方案</p>
            <p className="text-2xl font-bold text-dark-100">
              {plans.filter(p => p.status === 'executed').length}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">灌溉方案列表</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按状态筛选"
            >
              {filterOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          {selectedRowKeys.length > 0 && filteredSelectedPendingCount > 0 && (
            <>
              <button
                type="button"
                className="btn-success flex items-center gap-2"
                onClick={handleBatchApprove}
              >
                <CheckCircle className="w-4 h-4" />
                批量批准 ({filteredSelectedPendingCount})
              </button>
              <button
                type="button"
                className="btn-danger flex items-center gap-2"
                onClick={handleBatchReject}
              >
                <XCircle className="w-4 h-4" />
                批量拒绝 ({filteredSelectedPendingCount})
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-secondary flex items-center gap-2"
            onClick={handleGeneratePlans}
            disabled={generating}
          >
            <RefreshCw className={cn('w-4 h-4', generating && 'animate-spin')} />
            {generating ? '生成中...' : '生成今日方案'}
          </button>
          <button
            type="button"
            className="btn-primary flex items-center gap-2"
            onClick={() => navigate(ROUTES.IRRIGATION_PLANS_NEW)}
          >
            <Plus className="w-4 h-4" />
            新建方案
          </button>
        </div>
      </div>

      <DataTable<IrrigationPlan>
        columns={columns}
        data={plans}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={handleSelectionChange as (keys: string[], records: IrrigationPlan[]) => void}
        actions={actions}
        searchable
        searchPlaceholder="搜索地块名称、日期..."
        onSearch={handleSearch}
        emptyText="暂无灌溉方案数据"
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
            确定要删除 {deletingPlan?.date} 的 <span className="font-semibold text-primary-400">{deletingPlan?.field_name}</span> 灌溉方案吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={approvalModalOpen}
        title={
          isBatchApproval
            ? `批量${approvalType === 'approve' ? '批准' : '拒绝'} (${filteredSelectedPendingCount}项)`
            : `${approvalType === 'approve' ? '批准' : '拒绝'}灌溉方案`
        }
        onClose={handleApprovalCancel}
        onConfirm={handleSubmit(handleApprovalSubmit)}
        confirmText={approvalLoading ? '提交中...' : (approvalType === 'approve' ? '确认批准' : '确认拒绝')}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={handleSubmit(handleApprovalSubmit)} className="space-y-4">
          {!isBatchApproval && approvingPlan && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">日期</span>
                <span className="text-dark-200">{approvingPlan.date}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">地块</span>
                <span className="text-dark-200">{approvingPlan.field_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">灌溉量</span>
                <span className="text-dark-200">{approvingPlan.irrigation_amount} m³/亩</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">施肥信息</span>
                <span className="text-dark-200">{approvingPlan.fertilizers || '-'}</span>
              </div>
            </div>
          )}

          {isBatchApproval && (
            <div className="bg-dark-800/50 rounded-lg p-4">
              <p className="text-sm text-dark-400 mb-2">选中的待审批方案：</p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {selectedRows.filter(p => p.status === 'pending').map(plan => (
                  <div key={plan.id} className="flex items-center justify-between text-sm">
                    <span className="text-dark-300">{plan.date}</span>
                    <span className="text-dark-200">{plan.field_name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="comments" className="block text-sm font-medium text-dark-300 mb-1.5">
              审批意见 <span className="text-dark-500">(可选)</span>
            </label>
            <textarea
              id="comments"
              {...register('comments')}
              rows={4}
              placeholder="请输入审批意见..."
              className={cn(
                'input-field resize-none',
                errors.comments && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={errors.comments ? 'true' : 'false'}
            />
            {errors.comments && (
              <p className="mt-1 text-sm text-danger-400">{errors.comments.message}</p>
            )}
          </div>
        </form>
        {approvalLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
