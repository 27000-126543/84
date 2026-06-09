import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  Trash2,
  CheckCircle,
  Play,
  Clock,
  Filter,
  Calendar,
  Star,
  TrendingUp,
  LayoutGrid,
  BarChart3,
  Sparkles,
  AlertCircle,
  XCircle,
  Package,
  Factory
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getProductionSchedules,
  getProductionSchedule,
  createProductionSchedule,
  updateProductionSchedule,
  deleteProductionSchedule,
  generateProductionSchedules,
  approveProductionSchedule,
  startProduction,
  completeProduction,
  getProducts,
  getEquipment,
  type ProductionScheduleQueryParams
} from '../../services/api'
import type { ProductionSchedule, PaginationResult, PaginationParams, Product, Equipment } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  pending: { type: 'pending', text: '待审批' },
  approved: { type: 'info', text: '已审批' },
  in_progress: { type: 'active', text: '进行中' },
  completed: { type: 'success', text: '已完成' },
  cancelled: { type: 'inactive', text: '已取消' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待审批' },
  { value: 'approved', label: '已审批' },
  { value: 'in_progress', label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' }
]

const approveSchema = z.object({
  action: z.enum(['approve', 'reject'], { required_error: '请选择审批操作' }),
  comments: z.string().max(500, '审批意见不能超过500字').optional()
})

const generateSchema = z.object({
  start_date: z.string().min(1, '请选择开始日期'),
  end_date: z.string().min(1, '请选择结束日期')
}).refine(data => new Date(data.end_date) >= new Date(data.start_date), {
  message: '结束日期不能早于开始日期',
  path: ['end_date']
})

type ApproveFormData = z.infer<typeof approveSchema>
type GenerateFormData = z.infer<typeof generateSchema>

function PriorityStars({ priority }: { priority: number }) {
  const normalizedPriority = Math.min(Math.max(priority, 1), 10)
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 10 }, (_, i) => (
        <Star
          key={i}
          className={cn(
            'w-3 h-3',
            i < normalizedPriority
              ? 'text-warning-400 fill-warning-400'
              : 'text-dark-600'
          )}
        />
      ))}
    </div>
  )
}

function getPriorityColor(priority: number): string {
  const normalized = Math.min(Math.max(priority, 1), 10)
  if (normalized >= 8) return 'bg-danger-500'
  if (normalized >= 6) return 'bg-warning-500'
  if (normalized >= 4) return 'bg-primary-500'
  if (normalized >= 2) return 'bg-info-500'
  return 'bg-success-500'
}

function parseJSON<T>(value: string | undefined, defaultValue: T): T {
  if (!value) return defaultValue
  try {
    return JSON.parse(value) as T
  } catch {
    return defaultValue
  }
}

function ScheduleSkeleton() {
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

interface GanttChartProps {
  schedules: ProductionSchedule[]
  onTaskClick: (schedule: ProductionSchedule) => void
}

function GanttChart({ schedules, onTaskClick }: GanttChartProps) {
  const [hoveredTask, setHoveredTask] = useState<string | null>(null)

  const { dateRange, timeSlots } = useMemo(() => {
    if (schedules.length === 0) {
      const today = new Date()
      const end = new Date(today)
      end.setDate(end.getDate() + 7)
      return {
        dateRange: { start: today, end: end },
        timeSlots: Array.from({ length: 8 }, (_, i) => {
          const d = new Date(today)
          d.setDate(d.getDate() + i)
          return d
        })
      }
    }

    const allDates = schedules.flatMap(s => {
      const dates: Date[] = []
      if (s.planned_start_date) dates.push(new Date(s.planned_start_date))
      if (s.planned_end_date) dates.push(new Date(s.planned_end_date))
      return dates
    })

    if (allDates.length === 0) {
      const today = new Date()
      const end = new Date(today)
      end.setDate(end.getDate() + 7)
      return {
        dateRange: { start: today, end: end },
        timeSlots: Array.from({ length: 8 }, (_, i) => {
          const d = new Date(today)
          d.setDate(d.getDate() + i)
          return d
        })
      }
    }

    const minDate = new Date(Math.min(...allDates.map(d => d.getTime())))
    const maxDate = new Date(Math.max(...allDates.map(d => d.getTime())))
    minDate.setDate(minDate.getDate() - 1)
    maxDate.setDate(maxDate.getDate() + 1)

    const slots: Date[] = []
    const current = new Date(minDate)
    while (current <= maxDate) {
      slots.push(new Date(current))
      current.setDate(current.getDate() + 1)
    }

    return {
      dateRange: { start: minDate, end: maxDate },
      timeSlots: slots
    }
  }, [schedules])

  const totalDays = Math.ceil(
    (dateRange.end.getTime() - dateRange.start.getTime()) / (1000 * 60 * 60 * 24)
  ) + 1

  const getTaskPosition = (schedule: ProductionSchedule) => {
    const start = schedule.planned_start_date
      ? new Date(schedule.planned_start_date)
      : dateRange.start
    const end = schedule.planned_end_date
      ? new Date(schedule.planned_end_date)
      : dateRange.end

    const startOffset = Math.max(0,
      (start.getTime() - dateRange.start.getTime()) / (1000 * 60 * 60 * 24)
    )
    const duration = Math.max(0.5,
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    )

    return {
      left: `${(startOffset / totalDays) * 100}%`,
      width: `${(duration / totalDays) * 100}%`
    }
  }

  const groupedSchedules = useMemo(() => {
    const groups = new Map<string, ProductionSchedule[]>()
    schedules.forEach(schedule => {
      const key = schedule.product_id
      if (!groups.has(key)) {
        groups.set(key, [])
      }
      groups.get(key)!.push(schedule)
    })
    return Array.from(groups.entries())
  }, [schedules])

  if (schedules.length === 0) {
    return (
      <div className="glass-card p-8 text-center">
        <div className="text-dark-500">暂无排产数据</div>
      </div>
    )
  }

  return (
    <div className="glass-card overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[800px]">
          <div className="flex border-b border-dark-700 bg-dark-800/50">
            <div className="w-48 min-w-48 p-3 border-r border-dark-700 flex-shrink-0">
              <span className="text-sm font-medium text-dark-300">产品 / 批次</span>
            </div>
            <div className="flex-1 flex">
              {timeSlots.map((date, i) => (
                <div
                  key={i}
                  className="flex-1 min-w-[60px] p-3 text-center border-r border-dark-700 last:border-r-0"
                >
                  <div className="text-xs text-dark-400">
                    {date.getMonth() + 1}/{date.getDate()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            {groupedSchedules.map(([productId, productSchedules], groupIndex) => (
              <div key={productId}>
                {productSchedules.map((schedule, scheduleIndex) => {
                  const position = getTaskPosition(schedule)
                  const priorityColor = getPriorityColor(schedule.priority)

                  return (
                    <div
                      key={schedule.id}
                      className={cn(
                        'flex items-stretch border-b border-dark-700/50',
                        groupIndex % 2 === 0 ? 'bg-dark-800/30' : 'bg-transparent'
                      )}
                    >
                      <div className="w-48 min-w-48 p-3 border-r border-dark-700 flex-shrink-0">
                        <div className="text-sm text-dark-200 font-medium truncate" title={schedule.product_name}>
                          {schedule.product_name}
                        </div>
                        <div className="text-xs text-dark-500 font-mono truncate" title={schedule.batch_no}>
                          {schedule.batch_no}
                        </div>
                        {schedule.cleaning_switch_time > 0 && scheduleIndex > 0 && (
                          <div className="text-xs text-warning-400 mt-1">
                            清洗: {schedule.cleaning_switch_time}分钟
                          </div>
                        )}
                      </div>
                      <div className="flex-1 relative h-16 py-2">
                        {scheduleIndex === 0 && (
                          <div className="absolute inset-0 flex">
                            {timeSlots.map((_, i) => (
                              <div
                                key={i}
                                className="flex-1 border-r border-dark-700/30 last:border-r-0"
                              />
                            ))}
                          </div>
                        )}

                        <div
                          className={cn(
                            'absolute top-2 bottom-2 rounded-lg cursor-pointer transition-all duration-200',
                            'border border-dark-600 overflow-hidden',
                            hoveredTask === schedule.id ? 'z-10 scale-y-110 shadow-lg' : 'z-0'
                          )}
                          style={{
                            left: position.left,
                            width: position.width,
                            minWidth: '40px'
                          }}
                          onClick={() => onTaskClick(schedule)}
                          onMouseEnter={() => setHoveredTask(schedule.id)}
                          onMouseLeave={() => setHoveredTask(null)}
                        >
                          <div className={cn('h-full w-full', priorityColor, 'opacity-80 hover:opacity-100')}>
                            <div className="h-full w-full px-2 flex items-center overflow-hidden">
                              <span className="text-xs text-white font-medium truncate whitespace-nowrap">
                                {schedule.quantity} {schedule.unit}
                              </span>
                            </div>
                          </div>

                          {hoveredTask === schedule.id && (
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50">
                              <div className="bg-dark-800 border border-dark-600 rounded-lg p-3 shadow-xl min-w-[200px]">
                                <div className="text-sm font-medium text-dark-100 mb-2">
                                  {schedule.product_name}
                                </div>
                                <div className="space-y-1 text-xs">
                                  <div className="flex justify-between gap-4">
                                    <span className="text-dark-400">批次号</span>
                                    <span className="text-dark-200 font-mono">{schedule.batch_no}</span>
                                  </div>
                                  <div className="flex justify-between gap-4">
                                    <span className="text-dark-400">计划数量</span>
                                    <span className="text-dark-200">{schedule.quantity} {schedule.unit}</span>
                                  </div>
                                  <div className="flex justify-between gap-4">
                                    <span className="text-dark-400">优先级</span>
                                    <div className="flex items-center gap-1">
                                      <PriorityStars priority={schedule.priority} />
                                    </div>
                                  </div>
                                  <div className="flex justify-between gap-4">
                                    <span className="text-dark-400">状态</span>
                                    <StatusBadge
                                      type={statusMap[schedule.status]?.type || 'info'}
                                      text={statusMap[schedule.status]?.text || schedule.status}
                                      dot
                                      size="sm"
                                    />
                                  </div>
                                </div>
                                <div className="mt-2 text-xs text-dark-400 text-center">
                                  点击查看详情
                                </div>
                              </div>
                              <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1">
                                <div className="border-8 border-transparent border-t-dark-800" />
                              </div>
                            </div>
                          )}
                        </div>

                        {schedule.cleaning_switch_time > 0 && (
                          <div
                            className="absolute top-0 bottom-0 w-1 bg-warning-500/50"
                            style={{ left: position.left }}
                            title={`清洗切换: ${schedule.cleaning_switch_time}分钟`}
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-dark-700 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-xs text-dark-400">
          <span>优先级颜色:</span>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-danger-500" />
              <span>8-10</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-warning-500" />
              <span>6-7</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-primary-500" />
              <span>4-5</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-info-500" />
              <span>2-3</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-success-500" />
              <span>1</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-dark-400">
          <div className="w-1 h-4 bg-warning-500/50" />
          <span>清洗切换时间</span>
        </div>
      </div>
    </div>
  )
}

export default function ScheduleList() {
  const [viewMode, setViewMode] = useState<'table' | 'gantt'>('table')
  const [schedules, setSchedules] = useState<ProductionSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [productFilter, setProductFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<ProductionSchedule>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<ProductionSchedule[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')

  const [products, setProducts] = useState<Product[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [loadingOptions, setLoadingOptions] = useState(false)

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingSchedule, setDeletingSchedule] = useState<ProductionSchedule | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [approveModalOpen, setApproveModalOpen] = useState(false)
  const [approvingSchedule, setApprovingSchedule] = useState<ProductionSchedule | null>(null)
  const [approveLoading, setApproveLoading] = useState(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailSchedule, setDetailSchedule] = useState<ProductionSchedule | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [generateModalOpen, setGenerateModalOpen] = useState(false)
  const [generateLoading, setGenerateLoading] = useState(false)

  const [startModalOpen, setStartModalOpen] = useState(false)
  const [startingSchedule, setStartingSchedule] = useState<ProductionSchedule | null>(null)
  const [startLoading, setStartLoading] = useState(false)

  const [completeModalOpen, setCompleteModalOpen] = useState(false)
  const [completingSchedule, setCompletingSchedule] = useState<ProductionSchedule | null>(null)
  const [completeLoading, setCompleteLoading] = useState(false)

  const { register: approveRegister, handleSubmit: handleApproveFormSubmit, reset: resetApprove, formState: { errors: approveErrors } } = useForm<ApproveFormData>({
    resolver: zodResolver(approveSchema),
    defaultValues: {
      action: 'approve',
      comments: ''
    }
  })

  const { register: generateRegister, handleSubmit: handleGenerateFormSubmit, reset: resetGenerate, formState: { errors: generateErrors } } = useForm<GenerateFormData>({
    resolver: zodResolver(generateSchema),
    defaultValues: {
      start_date: '',
      end_date: ''
    }
  })

  const stats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    return {
      pending: schedules.filter(s => s.status === 'pending').length,
      inProgress: schedules.filter(s => s.status === 'in_progress').length,
      today: schedules.filter(s => s.planned_start_date?.split('T')[0] === today).length,
      completed: schedules.filter(s => s.status === 'completed').length
    }
  }, [schedules])

  const productOptions = useMemo(() => {
    return [
      { value: '', label: '全部产品' },
      ...products.map(p => ({ value: p.id, label: p.name }))
    ]
  }, [products])

  const fetchSchedules = useCallback(async (params?: ProductionScheduleQueryParams) => {
    setLoading(true)
    try {
      const response = await getProductionSchedules(params)
      if (response.success && response.data) {
        setSchedules(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取排产计划列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchOptions = useCallback(async () => {
    setLoadingOptions(true)
    try {
      const [productsRes, equipmentRes] = await Promise.all([
        getProducts(),
        getEquipment()
      ])
      if (productsRes.success && productsRes.data) {
        setProducts(productsRes.data)
      }
      if (equipmentRes.success && equipmentRes.data) {
        setEquipment(equipmentRes.data)
      }
    } catch (error) {
      console.error('获取选项数据失败:', error)
    } finally {
      setLoadingOptions(false)
    }
  }, [])

  useEffect(() => {
    fetchSchedules({ page: 1, pageSize: 10 })
    fetchOptions()
  }, [fetchSchedules, fetchOptions])

  const handlePageChange = (params: PaginationParams) => {
    fetchSchedules({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      product_id: productFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchSchedules({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      product_id: productFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: keyword || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchSchedules({
      page: 1,
      pageSize: 10,
      status: status || undefined,
      product_id: productFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleProductFilter = (productId: string) => {
    setProductFilter(productId)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchSchedules({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      product_id: productId || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleDateFilter = (type: 'startDate' | 'endDate', value: string) => {
    const newDateRange = { ...dateRange, [type]: value }
    setDateRange(newDateRange)
    fetchSchedules({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      product_id: productFilter || undefined,
      start_date: newDateRange.startDate || undefined,
      end_date: newDateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleView = async (record: ProductionSchedule) => {
    setDetailSchedule(record)
    setLoadingDetail(true)
    try {
      const response = await getProductionSchedule(record.id)
      if (response.success && response.data) {
        setDetailSchedule(response.data)
      }
      setDetailModalOpen(true)
    } catch (error) {
      console.error('获取排产详情失败:', error)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleApproveClick = (record: ProductionSchedule) => {
    setApprovingSchedule(record)
    resetApprove({
      action: 'approve',
      comments: ''
    })
    setApproveModalOpen(true)
  }

  const handleApproveSubmit = async (data: ApproveFormData) => {
    if (!approvingSchedule) return

    setApproveLoading(true)
    try {
      const response = await approveProductionSchedule(approvingSchedule.id, {
        action: data.action,
        comments: data.comments
      })
      if (response.success) {
        setApproveModalOpen(false)
        setApprovingSchedule(null)
        fetchSchedules({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          product_id: productFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('审批失败:', error)
    } finally {
      setApproveLoading(false)
    }
  }

  const handleStartClick = (record: ProductionSchedule) => {
    setStartingSchedule(record)
    setStartModalOpen(true)
  }

  const handleStartConfirm = async () => {
    if (!startingSchedule) return

    setStartLoading(true)
    try {
      const response = await startProduction(startingSchedule.id)
      if (response.success) {
        setStartModalOpen(false)
        setStartingSchedule(null)
        fetchSchedules({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          product_id: productFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('开始生产失败:', error)
    } finally {
      setStartLoading(false)
    }
  }

  const handleCompleteClick = (record: ProductionSchedule) => {
    setCompletingSchedule(record)
    setCompleteModalOpen(true)
  }

  const handleCompleteConfirm = async () => {
    if (!completingSchedule) return

    setCompleteLoading(true)
    try {
      const response = await completeProduction(completingSchedule.id)
      if (response.success) {
        setCompleteModalOpen(false)
        setCompletingSchedule(null)
        fetchSchedules({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          product_id: productFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('完成生产失败:', error)
    } finally {
      setCompleteLoading(false)
    }
  }

  const handleDeleteClick = (record: ProductionSchedule) => {
    setDeletingSchedule(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingSchedule) return

    setDeleteLoading(true)
    try {
      const response = await deleteProductionSchedule(deletingSchedule.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingSchedule(null)
        fetchSchedules({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          product_id: productFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('删除排产计划失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleGenerateClick = () => {
    const today = new Date()
    const nextWeek = new Date(today)
    nextWeek.setDate(nextWeek.getDate() + 7)
    resetGenerate({
      start_date: today.toISOString().split('T')[0],
      end_date: nextWeek.toISOString().split('T')[0]
    })
    setGenerateModalOpen(true)
  }

  const handleGenerateSubmit = async (data: GenerateFormData) => {
    setGenerateLoading(true)
    try {
      const response = await generateProductionSchedules({
        start_date: data.start_date,
        end_date: data.end_date
      })
      if (response.success) {
        setGenerateModalOpen(false)
        fetchSchedules({
          page: 1,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          product_id: productFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('自动排产失败:', error)
    } finally {
      setGenerateLoading(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: ProductionSchedule[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const columns: Column<ProductionSchedule>[] = [
    {
      key: 'id',
      title: '排产编号',
      dataIndex: 'id' as keyof ProductionSchedule,
      sortable: true,
      width: 120,
      render: (value) => {
        const id = value as string
        return <span className="font-mono text-xs text-dark-400">{id.slice(0, 8)}</span>
      }
    },
    {
      key: 'order_no',
      title: '订单编号',
      dataIndex: 'order_no' as keyof ProductionSchedule,
      sortable: true,
      width: 120,
      render: (value) => {
        return <span className="font-mono text-xs">{String(value || '-')}</span>
      }
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name' as keyof ProductionSchedule,
      sortable: true,
      width: 150,
      ellipsis: true
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no' as keyof ProductionSchedule,
      sortable: true,
      width: 130,
      render: (value) => {
        return <span className="font-mono text-xs">{String(value || '-')}</span>
      }
    },
    {
      key: 'quantity',
      title: '计划数量',
      dataIndex: 'quantity' as keyof ProductionSchedule,
      sortable: true,
      width: 120,
      align: 'right',
      render: (value, record) => {
        const qty = value as number
        const unit = record.unit || '件'
        return <span>{qty.toLocaleString()} {unit}</span>
      }
    },
    {
      key: 'priority',
      title: '优先级',
      dataIndex: 'priority' as keyof ProductionSchedule,
      sortable: true,
      width: 160,
      align: 'center',
      render: (value) => {
        return <PriorityStars priority={value as number} />
      }
    },
    {
      key: 'cleaning_switch_time',
      title: '清洗切换时间',
      dataIndex: 'cleaning_switch_time' as keyof ProductionSchedule,
      sortable: true,
      width: 120,
      align: 'center',
      render: (value) => {
        const time = value as number
        return <span>{time} 分钟</span>
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof ProductionSchedule,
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
      key: 'planned_start_date',
      title: '计划开始',
      dataIndex: 'planned_start_date' as keyof ProductionSchedule,
      sortable: true,
      width: 160,
      render: (value) => {
        if (!value) return '-'
        const date = new Date(value as string)
        return <span className="text-sm">{date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
      }
    },
    {
      key: 'planned_end_date',
      title: '计划结束',
      dataIndex: 'planned_end_date' as keyof ProductionSchedule,
      sortable: true,
      width: 160,
      render: (value) => {
        if (!value) return '-'
        const date = new Date(value as string)
        return <span className="text-sm">{date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
      }
    }
  ]

  const actions: Action<ProductionSchedule>[] = [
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
      key: 'start',
      label: '开始生产',
      icon: <Play className="w-3.5 h-3.5" />,
      onClick: handleStartClick,
      hidden: (record) => record.status !== 'approved'
    },
    {
      key: 'complete',
      label: '完成生产',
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

  if (loading && schedules.length === 0) {
    return <ScheduleSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待审批排产</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <TrendingUp className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">进行中</p>
            <p className="text-2xl font-bold text-dark-100">{stats.inProgress}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-info-500/20 flex items-center justify-center">
            <Calendar className="w-6 h-6 text-info-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日排产</p>
            <p className="text-2xl font-bold text-dark-100">{stats.today}</p>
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
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-dark-100">加工排产计划</h1>
          <div className="flex items-center bg-dark-800 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors',
                viewMode === 'table'
                  ? 'bg-primary-600 text-white'
                  : 'text-dark-400 hover:text-dark-200'
              )}
            >
              <LayoutGrid className="w-4 h-4" />
              表格
            </button>
            <button
              type="button"
              onClick={() => setViewMode('gantt')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors',
                viewMode === 'gantt'
                  ? 'bg-primary-600 text-white'
                  : 'text-dark-400 hover:text-dark-200'
              )}
            >
              <BarChart3 className="w-4 h-4" />
              甘特图
            </button>
          </div>
        </div>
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
          <div className="relative">
            <Package className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={productFilter}
              onChange={(e) => handleProductFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按产品筛选"
              disabled={loadingOptions}
            >
              {productOptions.map(option => (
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
            onClick={handleGenerateClick}
            disabled={generating}
          >
            <Sparkles className={cn('w-4 h-4', generating && 'animate-spin')} />
            {generating ? '生成中...' : '自动排产'}
          </button>
          <button
            type="button"
            className="btn-primary flex items-center gap-2"
            onClick={() => console.log('新建排产')}
          >
            <Plus className="w-4 h-4" />
            新建排产
          </button>
        </div>
      </div>

      {viewMode === 'table' ? (
        <DataTable<ProductionSchedule>
          columns={columns}
          data={schedules}
          loading={loading}
          pagination={pagination}
          onPageChange={handlePageChange}
          rowKey="id"
          selectable
          selectedRowKeys={selectedRowKeys}
          onSelectionChange={handleSelectionChange as (keys: string[], records: ProductionSchedule[]) => void}
          actions={actions}
          searchable
          searchPlaceholder="搜索排产编号、订单编号、产品名称、批次号..."
          onSearch={handleSearch}
          emptyText="暂无排产计划数据"
          onRowClick={handleView}
          stripe
          bordered
        />
      ) : (
        <GanttChart
          schedules={schedules}
          onTaskClick={handleView}
        />
      )}

      <Modal
        open={detailModalOpen}
        title="排产计划详情"
        onClose={() => { setDetailModalOpen(false); setDetailSchedule(null) }}
        showConfirm={false}
        width="xl"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailSchedule ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                  <Factory className="w-4 h-4" />
                  基本信息
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">排产编号</span>
                    <span className="font-mono text-dark-200">{detailSchedule.id.slice(0, 12)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">订单编号</span>
                    <span className="font-mono text-dark-200">{detailSchedule.order_no || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">产品名称</span>
                    <span className="text-dark-200">{detailSchedule.product_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">批次号</span>
                    <span className="font-mono text-dark-200">{detailSchedule.batch_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">计划数量</span>
                    <span className="text-dark-200">{detailSchedule.quantity} {detailSchedule.unit}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">优先级</span>
                    <PriorityStars priority={detailSchedule.priority} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">状态</span>
                    <StatusBadge
                      type={statusMap[detailSchedule.status]?.type || 'info'}
                      text={statusMap[detailSchedule.status]?.text || detailSchedule.status}
                      dot
                    />
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  时间信息
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">计划开始</span>
                    <span className="text-dark-200">{detailSchedule.planned_start_date ? new Date(detailSchedule.planned_start_date).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">计划结束</span>
                    <span className="text-dark-200">{detailSchedule.planned_end_date ? new Date(detailSchedule.planned_end_date).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">实际开始</span>
                    <span className="text-dark-200">{detailSchedule.actual_start_date ? new Date(detailSchedule.actual_start_date).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">实际结束</span>
                    <span className="text-dark-200">{detailSchedule.actual_end_date ? new Date(detailSchedule.actual_end_date).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">清洗切换时间</span>
                    <span className="text-dark-200">{detailSchedule.cleaning_switch_time} 分钟</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">预计总时长</span>
                    <span className="text-dark-200">{detailSchedule.total_estimated_time || '-'} 小时</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailSchedule.created_at ? new Date(detailSchedule.created_at).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">生产进度</h3>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-dark-400">完成度</span>
                  <span className="text-primary-400 font-medium">
                    {detailSchedule.status === 'completed' ? '已完成' : detailSchedule.actual_start_date ? '进行中...' : '未开始'}
                  </span>
                </div>
                <div className="w-full h-2 bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-500 rounded-full transition-all duration-500"
                    style={{ width: detailSchedule.status === 'completed' ? '100%' : detailSchedule.actual_start_date ? '50%' : '0%' }}
                  />
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                <Package className="w-4 h-4" />
                原料需求
              </h3>
              {(() => {
                const rawMaterials = parseJSON<Array<{ name: string; quantity: number; unit: string }>>(detailSchedule.raw_material_required, [])
                if (rawMaterials.length === 0) {
                  return <p className="text-dark-500 text-center py-4">暂无原料需求数据</p>
                }
                return (
                  <div className="space-y-2">
                    {rawMaterials.map((material, index) => (
                      <div key={index} className="flex items-center justify-between bg-dark-800/30 rounded-lg p-3">
                        <span className="text-dark-200">{material.name}</span>
                        <span className="text-dark-400">{material.quantity} {material.unit}</span>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                <Factory className="w-4 h-4" />
                工艺流程
              </h3>
              {(() => {
                const processSteps = parseJSON<Array<{ step: number; name: string; duration: number; description?: string }>>(detailSchedule.process_steps, [])
                if (processSteps.length === 0) {
                  return <p className="text-dark-500 text-center py-4">暂无工艺流程数据</p>
                }
                return (
                  <div className="relative">
                    {processSteps.map((step, index) => (
                      <div key={index} className="flex gap-4">
                        {index < processSteps.length - 1 && (
                          <div className="absolute left-4 top-8 bottom-0 w-0.5 bg-dark-700" />
                        )}
                        <div className="relative z-10 w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-medium text-primary-400">{step.step}</span>
                        </div>
                        <div className="flex-1 pb-4">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-dark-200 font-medium">{step.name}</span>
                            <span className="text-sm text-dark-400">{step.duration} 分钟</span>
                          </div>
                          {step.description && (
                            <p className="text-sm text-dark-500">{step.description}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>

            {detailSchedule.approver_name && (
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">审批信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">审批人</span>
                    <span className="text-dark-200">{detailSchedule.approver_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">审批时间</span>
                    <span className="text-dark-200">{detailSchedule.approved_at ? new Date(detailSchedule.approved_at).toLocaleString('zh-CN') : '-'}</span>
                  </div>
                  {detailSchedule.approval_comments && (
                    <div className="flex justify-between">
                      <span className="text-dark-400">审批意见</span>
                      <span className="text-dark-200">{detailSchedule.approval_comments}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={approveModalOpen}
        title="审批排产计划"
        onClose={() => { setApproveModalOpen(false); setApprovingSchedule(null) }}
        onConfirm={handleApproveFormSubmit(handleApproveSubmit)}
        confirmText={approveLoading ? '审批中...' : '确认审批'}
        cancelText="取消"
        width="lg"
      >
        <form onSubmit={handleApproveFormSubmit(handleApproveSubmit)} className="space-y-4">
          {approvingSchedule && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">产品名称</span>
                  <span className="text-dark-200">{approvingSchedule.product_name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">批次号</span>
                  <span className="text-dark-200 font-mono">{approvingSchedule.batch_no}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">计划数量</span>
                  <span className="text-dark-200">{approvingSchedule.quantity} {approvingSchedule.unit}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">优先级</span>
                  <PriorityStars priority={approvingSchedule.priority} />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1.5">
              审批操作 <span className="text-danger-400">*</span>
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="approve"
                  {...approveRegister('action')}
                  className="w-4 h-4 text-success-600 bg-dark-800 border-dark-600 focus:ring-success-500"
                />
                <span className="text-dark-200 flex items-center gap-1">
                  <CheckCircle className="w-4 h-4 text-success-500" />
                  批准
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="reject"
                  {...approveRegister('action')}
                  className="w-4 h-4 text-danger-600 bg-dark-800 border-dark-600 focus:ring-danger-500"
                />
                <span className="text-dark-200 flex items-center gap-1">
                  <XCircle className="w-4 h-4 text-danger-500" />
                  拒绝
                </span>
              </label>
            </div>
            {approveErrors.action && (
              <p className="mt-1 text-sm text-danger-400">{approveErrors.action.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="comments" className="block text-sm font-medium text-dark-300 mb-1.5">
              审批意见
            </label>
            <textarea
              id="comments"
              rows={3}
              placeholder="请输入审批意见（可选）"
              {...approveRegister('comments')}
              className={cn(
                'input-field resize-none',
                approveErrors.comments && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={approveErrors.comments ? 'true' : 'false'}
            />
            {approveErrors.comments && (
              <p className="mt-1 text-sm text-danger-400">{approveErrors.comments.message}</p>
            )}
          </div>
        </form>
        {approveLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={generateModalOpen}
        title="自动排产"
        onClose={() => { setGenerateModalOpen(false) }}
        onConfirm={handleGenerateFormSubmit(handleGenerateSubmit)}
        confirmText={generateLoading ? '生成中...' : '确认生成'}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={handleGenerateFormSubmit(handleGenerateSubmit)} className="space-y-4">
          <div className="bg-info-500/10 border border-info-500/30 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-info-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-info-400">
                系统将根据订单需求、设备可用性和优先级自动生成排产计划。
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className="block text-sm font-medium text-dark-300 mb-1.5">
                开始日期 <span className="text-danger-400">*</span>
              </label>
              <input
                id="start_date"
                type="date"
                {...generateRegister('start_date')}
                className={cn(
                  'input-field',
                  generateErrors.start_date && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={generateErrors.start_date ? 'true' : 'false'}
              />
              {generateErrors.start_date && (
                <p className="mt-1 text-sm text-danger-400">{generateErrors.start_date.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="end_date" className="block text-sm font-medium text-dark-300 mb-1.5">
                结束日期 <span className="text-danger-400">*</span>
              </label>
              <input
                id="end_date"
                type="date"
                {...generateRegister('end_date')}
                className={cn(
                  'input-field',
                  generateErrors.end_date && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={generateErrors.end_date ? 'true' : 'false'}
              />
              {generateErrors.end_date && (
                <p className="mt-1 text-sm text-danger-400">{generateErrors.end_date.message}</p>
              )}
            </div>
          </div>
        </form>
        {generateLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={startModalOpen}
        title="开始生产"
        onClose={() => { setStartModalOpen(false); setStartingSchedule(null) }}
        onConfirm={handleStartConfirm}
        confirmText={startLoading ? '处理中...' : '确认开始'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要开始 <span className="font-semibold text-primary-400">{startingSchedule?.product_name}</span> 的生产吗？
          </p>
          <p className="text-sm text-dark-400">
            批次号：{startingSchedule?.batch_no}
          </p>
          <p className="text-sm text-dark-400">
            计划数量：{startingSchedule?.quantity} {startingSchedule?.unit}
          </p>
          <div className="bg-warning-500/10 border border-warning-500/30 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-warning-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-warning-400">
                开始生产后，状态将更新为"进行中"，实际开始时间将自动记录。
              </div>
            </div>
          </div>
        </div>
        {startLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={completeModalOpen}
        title="完成生产"
        onClose={() => { setCompleteModalOpen(false); setCompletingSchedule(null) }}
        onConfirm={handleCompleteConfirm}
        confirmText={completeLoading ? '处理中...' : '确认完成'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要完成 <span className="font-semibold text-primary-400">{completingSchedule?.product_name}</span> 的生产吗？
          </p>
          <p className="text-sm text-dark-400">
            批次号：{completingSchedule?.batch_no}
          </p>
          <p className="text-sm text-dark-400">
            计划数量：{completingSchedule?.quantity} {completingSchedule?.unit}
          </p>
          <div className="bg-success-500/10 border border-success-500/30 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-success-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-success-400">
                完成生产后，状态将更新为"已完成"，实际结束时间将自动记录。
              </div>
            </div>
          </div>
        </div>
        {completeLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={() => { setDeleteModalOpen(false); setDeletingSchedule(null) }}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除 <span className="font-semibold text-primary-400">{deletingSchedule?.product_name}</span> 的排产计划吗？
          </p>
          <p className="text-sm text-dark-400">
            批次号：{deletingSchedule?.batch_no}
          </p>
          <p className="text-sm text-dark-400">
            计划数量：{deletingSchedule?.quantity} {deletingSchedule?.unit}
          </p>
          <p className="text-sm text-danger-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}