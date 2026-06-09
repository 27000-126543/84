import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Eye,
  RefreshCw,
  Wrench,
  Filter,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Trash2,
  ArrowRight,
  User,
  FileText,
  Search,
  Package
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getDefectItems,
  getDefectItem,
  reInspectDefect,
  handleDefect,
  getQualityStats,
  type DefectItemQueryParams
} from '../../services/api'
import type { DefectItem, QualityInspection, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const severityMap: Record<string, { type: 'warning' | 'danger'; text: string; color: string }> = {
  minor: { type: 'warning', text: '一般', color: '#f59e0b' },
  major: { type: 'warning', text: '严重', color: '#f97316' },
  critical: { type: 'danger', text: '致命', color: '#ef4444' }
}

const statusMap: Record<string, { type: 'pending' | 'active' | 'success' | 'danger' | 'info'; text: string }> = {
  pending: { type: 'pending', text: '待处理' },
  re_inspecting: { type: 'active', text: '复检中' },
  re_inspection_passed: { type: 'success', text: '复检合格' },
  re_inspection_failed: { type: 'danger', text: '复检不合格' },
  reworking: { type: 'active', text: '返工中' },
  scrapped: { type: 'danger', text: '已报废' },
  sold_as_is: { type: 'info', text: '降级销售' },
  returned: { type: 'info', text: '退回供应商' },
  handled: { type: 'success', text: '已处理' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待处理' },
  { value: 're_inspecting', label: '复检中' },
  { value: 're_inspection_failed', label: '复检不合格' },
  { value: 'reworking', label: '返工中' },
  { value: 'scrapped', label: '已报废' },
  { value: 'handled', label: '已处理' }
]

const severityFilterOptions = [
  { value: '', label: '全部严重程度' },
  { value: 'minor', label: '一般' },
  { value: 'major', label: '严重' },
  { value: 'critical', label: '致命' }
]

const defectTypeOptions = [
  { value: '', label: '全部缺陷类型' },
  { value: 'appearance', label: '外观缺陷' },
  { value: 'dimension', label: '尺寸不合格' },
  { value: 'performance', label: '性能不达标' },
  { value: 'packaging', label: '包装问题' },
  { value: 'documentation', label: '文件缺失' },
  { value: 'other', label: '其他' }
]

const handlingMethodOptions = [
  { value: 'rework', label: '返工' },
  { value: 'scrap', label: '报废' },
  { value: 'sell_as_is', label: '降级销售' },
  { value: 'return_to_supplier', label: '退回供应商' }
]

const reInspectionResultOptions = [
  { value: 'pass', label: '合格' },
  { value: 'fail', label: '不合格' }
]

const reInspectSchema = z.object({
  inspection_items: z.string().min(1, '请输入复检项目'),
  overall_result: z.string().min(1, '请选择复检结果'),
  inspection_time: z.string().min(1, '请选择复检时间'),
  inspector_id: z.string().min(1, '请选择复检员'),
  inspector_name: z.string().min(1, '复检员姓名不能为空'),
  remarks: z.string().optional()
})

const handleSchema = z.object({
  handling_method: z.enum(['rework', 'scrap', 'sell_as_is', 'return_to_supplier'], {
    required_error: '请选择处理方式'
  }),
  handler_id: z.string().min(1, '请选择处理人'),
  handler_name: z.string().min(1, '处理人姓名不能为空'),
  remarks: z.string().optional()
})

type ReInspectFormData = z.infer<typeof reInspectSchema>
type HandleFormData = z.infer<typeof handleSchema>

interface TimelineEvent {
  title: string
  time: string
  user?: string
  description?: string
  status: 'completed' | 'current' | 'pending'
}

function DefectSkeleton() {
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

function SeverityBadge({ severity }: { severity: string }) {
  const config = severityMap[severity] || severityMap.minor
  return (
    <StatusBadge
      type={config.type}
      text={config.text}
      dot
      color={config.color}
      backgroundColor={config.color + '20'}
    />
  )
}

function ProcessTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <div className="relative">
      {events.map((event, index) => (
        <div key={index} className="relative pl-8 pb-6 last:pb-0">
          {index < events.length - 1 && (
            <div
              className={cn(
                'absolute left-3 top-6 w-0.5 h-full',
                event.status === 'completed' ? 'bg-primary-500' : 'bg-dark-700'
              )}
            />
          )}
          <div
            className={cn(
              'absolute left-0 top-1 w-6 h-6 rounded-full border-2 flex items-center justify-center',
              event.status === 'completed' && 'bg-primary-500 border-primary-500',
              event.status === 'current' && 'bg-warning-500/20 border-warning-500',
              event.status === 'pending' && 'bg-dark-800 border-dark-600'
            )}
          >
            {event.status === 'completed' ? (
              <CheckCircle className="w-3 h-3 text-dark-900" />
            ) : event.status === 'current' ? (
              <Clock className="w-3 h-3 text-warning-500" />
            ) : (
              <div className="w-2 h-2 rounded-full bg-dark-600" />
            )}
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className={cn(
                'font-medium text-sm',
                event.status === 'completed' ? 'text-primary-400' :
                event.status === 'current' ? 'text-warning-400' : 'text-dark-500'
              )}>
                {event.title}
              </span>
              {event.status === 'current' && (
                <StatusBadge type="warning" text="进行中" size="sm" dot />
              )}
            </div>
            <div className="flex items-center gap-4 text-xs text-dark-500">
              {event.time && <span>{event.time}</span>}
              {event.user && (
                <span className="flex items-center gap-1">
                  <User className="w-3 h-3" />
                  {event.user}
                </span>
              )}
            </div>
            {event.description && (
              <p className="text-sm text-dark-400 mt-1">{event.description}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function DefectList() {
  const [defectItems, setDefectItems] = useState<DefectItem[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    pending: 0,
    reworking: 0,
    scrapped: 0,
    handled: 0
  })
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [severityFilter, setSeverityFilter] = useState<string>('')
  const [defectTypeFilter, setDefectTypeFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<DefectItem>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [searchKeyword, setSearchKeyword] = useState('')

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailItem, setDetailItem] = useState<DefectItem | null>(null)
  const [relatedInspections, setRelatedInspections] = useState<QualityInspection[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [reInspectModalOpen, setReInspectModalOpen] = useState(false)
  const [reInspectingItem, setReInspectingItem] = useState<DefectItem | null>(null)
  const [reInspectLoading, setReInspectLoading] = useState(false)

  const [handleModalOpen, setHandleModalOpen] = useState(false)
  const [handlingItem, setHandlingItem] = useState<DefectItem | null>(null)
  const [handleLoading, setHandleLoading] = useState(false)

  const { register: registerReInspect, handleSubmit: handleSubmitReInspect, reset: resetReInspect, formState: { errors: reInspectErrors } } = useForm<ReInspectFormData>({
    resolver: zodResolver(reInspectSchema),
    defaultValues: {
      inspection_items: '',
      overall_result: '',
      inspection_time: new Date().toISOString().slice(0, 16),
      inspector_id: '',
      inspector_name: '',
      remarks: ''
    }
  })

  const { register: registerHandle, handleSubmit: handleSubmitHandle, reset: resetHandle, formState: { errors: handleErrors } } = useForm<HandleFormData>({
    resolver: zodResolver(handleSchema),
    defaultValues: {
      handling_method: 'rework',
      handler_id: '',
      handler_name: '',
      remarks: ''
    }
  })

  const fetchDefectItems = useCallback(async (params?: DefectItemQueryParams) => {
    setLoading(true)
    try {
      const response = await getDefectItems(params)
      if (response.success && response.data) {
        setDefectItems(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取不合格品列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      const response = await getQualityStats()
      if (response.success && response.data) {
        setStats({
          pending: response.data.pending_defects || 0,
          reworking: defectItems.filter(d => d.status === 'reworking').length,
          scrapped: defectItems.filter(d => d.status === 'scrapped').length,
          handled: defectItems.filter(d => d.status === 'handled' || d.status === 'sold_as_is' || d.status === 'returned').length
        })
      }
    } catch (error) {
      console.error('获取统计数据失败:', error)
    }
  }, [defectItems])

  useEffect(() => {
    fetchDefectItems({ page: 1, pageSize: 10 })
  }, [fetchDefectItems])

  useEffect(() => {
    if (defectItems.length > 0) {
      setStats({
        pending: defectItems.filter(d => d.status === 'pending').length,
        reworking: defectItems.filter(d => d.status === 'reworking').length,
        scrapped: defectItems.filter(d => d.status === 'scrapped').length,
        handled: defectItems.filter(d => d.status === 'handled' || d.status === 'sold_as_is' || d.status === 'returned' || d.status === 're_inspection_passed').length
      })
    }
  }, [defectItems])

  const handlePageChange = (params: PaginationParams) => {
    fetchDefectItems({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      severity: severityFilter || undefined,
      defect_type: defectTypeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchDefectItems({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      severity: severityFilter || undefined,
      defect_type: defectTypeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: keyword || undefined
    })
  }

  const applyFilters = () => {
    fetchDefectItems({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      severity: severityFilter || undefined,
      defect_type: defectTypeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
  }

  const handleSeverityFilter = (severity: string) => {
    setSeverityFilter(severity)
  }

  const handleDefectTypeFilter = (defectType: string) => {
    setDefectTypeFilter(defectType)
  }

  const handleDateFilter = (type: 'startDate' | 'endDate', value: string) => {
    setDateRange(prev => ({ ...prev, [type]: value }))
  }

  const handleView = async (record: DefectItem) => {
    setDetailItem(record)
    setLoadingDetail(true)
    try {
      const response = await getDefectItem(record.id)
      if (response.success && response.data) {
        setDetailItem(response.data)
      }
      setDetailModalOpen(true)
    } catch (error) {
      console.error('获取不合格品详情失败:', error)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleReInspectClick = (record: DefectItem) => {
    setReInspectingItem(record)
    resetReInspect({
      inspection_items: record.defect_description || '',
      overall_result: '',
      inspection_time: new Date().toISOString().slice(0, 16),
      inspector_id: '',
      inspector_name: '',
      remarks: ''
    })
    setReInspectModalOpen(true)
  }

  const handleReInspectSubmit = async (data: ReInspectFormData) => {
    if (!reInspectingItem) return

    setReInspectLoading(true)
    try {
      const response = await reInspectDefect(reInspectingItem.id, {
        inspection_items: data.inspection_items,
        overall_result: data.overall_result,
        inspection_time: data.inspection_time,
        inspector_id: data.inspector_id,
        inspector_name: data.inspector_name,
        remarks: data.remarks
      })
      if (response.success) {
        setReInspectModalOpen(false)
        setReInspectingItem(null)
        fetchDefectItems({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
          defect_type: defectTypeFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('申请复检失败:', error)
    } finally {
      setReInspectLoading(false)
    }
  }

  const handleHandleClick = (record: DefectItem) => {
    setHandlingItem(record)
    resetHandle({
      handling_method: 'rework',
      handler_id: '',
      handler_name: '',
      remarks: ''
    })
    setHandleModalOpen(true)
  }

  const handleHandleSubmit = async (data: HandleFormData) => {
    if (!handlingItem) return

    setHandleLoading(true)
    try {
      const response = await handleDefect(handlingItem.id, {
        handling_method: data.handling_method,
        handler_id: data.handler_id,
        handler_name: data.handler_name,
        remarks: data.remarks
      })
      if (response.success) {
        setHandleModalOpen(false)
        setHandlingItem(null)
        fetchDefectItems({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
          defect_type: defectTypeFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('处理不合格品失败:', error)
    } finally {
      setHandleLoading(false)
    }
  }

  const getTimelineEvents = (item: DefectItem): TimelineEvent[] => {
    const events: TimelineEvent[] = [
      {
        title: '创建不合格品记录',
        time: item.created_at,
        description: item.defect_description,
        status: 'completed'
      }
    ]

    if (item.re_inspection_id) {
      events.push({
        title: '申请复检',
        time: item.created_at,
        status: 'completed'
      })
      if (item.re_inspection_result) {
        events.push({
          title: `复检${item.re_inspection_result === 'pass' ? '合格' : '不合格'}`,
          time: item.handled_at || '',
          user: item.handler_name,
          description: item.remarks,
          status: 'completed'
        })
      }
    }

    if (item.handling_method) {
      const handlingMethodText: Record<string, string> = {
        rework: '返工',
        scrap: '报废',
        sell_as_is: '降级销售',
        return_to_supplier: '退回供应商'
      }
      events.push({
        title: `处理：${handlingMethodText[item.handling_method] || item.handling_method}`,
        time: item.handled_at || '',
        user: item.handler_name,
        description: item.remarks,
        status: 'completed'
      })
      events.push({
        title: '处理完成',
        time: item.handled_at || '',
        status: 'completed'
      })
    } else if (item.status === 're_inspecting') {
      events.push({
        title: '复检中',
        time: '',
        status: 'current'
      })
      events.push({
        title: '处理',
        time: '',
        status: 'pending'
      })
      events.push({
        title: '处理完成',
        time: '',
        status: 'pending'
      })
    } else if (item.status === 'pending') {
      events.push({
        title: '待处理',
        time: '',
        status: 'current'
      })
      events.push({
        title: '申请复检',
        time: '',
        status: 'pending'
      })
      events.push({
        title: '处理',
        time: '',
        status: 'pending'
      })
      events.push({
        title: '处理完成',
        time: '',
        status: 'pending'
      })
    }

    return events
  }

  const columns: Column<DefectItem>[] = [
    {
      key: 'id',
      title: '记录编号',
      dataIndex: 'id' as keyof DefectItem,
      sortable: true,
      width: 130,
      render: (value) => {
        const id = value as string
        return <span className="font-mono text-xs text-dark-400">{id.slice(0, 10)}</span>
      }
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name' as keyof DefectItem,
      sortable: true,
      ellipsis: true,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no' as keyof DefectItem,
      sortable: true,
      width: 120,
      render: (value) => <span className="font-mono text-xs">{String(value || '-')}</span>
    },
    {
      key: 'quantity',
      title: '不合格品数量',
      dataIndex: 'quantity' as keyof DefectItem,
      sortable: true,
      width: 120,
      align: 'right',
      render: (value) => <span>{(value as number).toLocaleString()}</span>
    },
    {
      key: 'defect_description',
      title: '缺陷描述',
      dataIndex: 'defect_description' as keyof DefectItem,
      sortable: true,
      ellipsis: true,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'defect_type',
      title: '缺陷类型',
      dataIndex: 'defect_type' as keyof DefectItem,
      sortable: true,
      width: 110,
      render: (value) => {
        const type = value as string
        const typeMap: Record<string, string> = {
          appearance: '外观缺陷',
          dimension: '尺寸不合格',
          performance: '性能不达标',
          packaging: '包装问题',
          documentation: '文件缺失',
          other: '其他'
        }
        return <span>{typeMap[type] || type || '-'}</span>
      }
    },
    {
      key: 'severity',
      title: '严重程度',
      dataIndex: 'severity' as keyof DefectItem,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => <SeverityBadge severity={value as string} />
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof DefectItem,
      sortable: true,
      width: 110,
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
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at' as keyof DefectItem,
      sortable: true,
      width: 160,
      render: (value) => <span className="text-xs text-dark-400">{String(value || '-')}</span>
    }
  ]

  const actions: Action<DefectItem>[] = [
    {
      key: 'view',
      label: '查看详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'reInspect',
      label: '申请复检',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
      onClick: handleReInspectClick,
      hidden: (record) => record.status !== 'pending'
    },
    {
      key: 'handle',
      label: '处理',
      icon: <Wrench className="w-3.5 h-3.5" />,
      onClick: handleHandleClick,
      hidden: (record) => record.status !== 'pending' && record.status !== 're_inspection_failed'
    }
  ]

  if (loading && defectItems.length === 0) {
    return <DefectSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待处理</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-info-500/20 flex items-center justify-center">
            <RefreshCw className="w-6 h-6 text-info-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">返工中</p>
            <p className="text-2xl font-bold text-dark-100">{stats.reworking}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-danger-500/20 flex items-center justify-center">
            <Trash2 className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已报废</p>
            <p className="text-2xl font-bold text-dark-100">{stats.scrapped}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">已处理</p>
            <p className="text-2xl font-bold text-dark-100">{stats.handled}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">不合格品处理</h1>
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-wrap items-center gap-3 mb-4">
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
            <AlertTriangle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={severityFilter}
              onChange={(e) => handleSeverityFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按严重程度筛选"
            >
              {severityFilterOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Package className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={defectTypeFilter}
              onChange={(e) => handleDefectTypeFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按缺陷类型筛选"
            >
              {defectTypeOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-dark-400" />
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
            className="btn-primary flex items-center gap-2"
            onClick={applyFilters}
          >
            <Search className="w-4 h-4" />
            筛选
          </button>
        </div>

        <DataTable<DefectItem>
          columns={columns}
          data={defectItems}
          loading={loading}
          pagination={pagination}
          onPageChange={handlePageChange}
          rowKey="id"
          actions={actions}
          searchable
          searchPlaceholder="搜索记录编号、产品名称、批次号..."
          onSearch={handleSearch}
          emptyText="暂无不合格品数据"
          onRowClick={handleView}
          stripe
          bordered
        />
      </div>

      <Modal
        open={detailModalOpen}
        title="不合格品详情"
        onClose={() => { setDetailModalOpen(false); setDetailItem(null); setRelatedInspections([]) }}
        showConfirm={false}
        width="xl"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailItem ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">记录编号</span>
                    <span className="font-mono text-dark-200">{detailItem.id.slice(0, 12)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">产品名称</span>
                    <span className="text-dark-200">{detailItem.product_name || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">批次号</span>
                    <span className="font-mono text-dark-200">{detailItem.batch_no || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">不合格数量</span>
                    <span className="text-dark-200">{detailItem.quantity}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">缺陷类型</span>
                    <span className="text-dark-200">
                      {detailItem.defect_type ? (
                        defectTypeOptions.find(o => o.value === detailItem.defect_type)?.label || detailItem.defect_type
                      ) : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">严重程度</span>
                    <SeverityBadge severity={detailItem.severity} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">状态</span>
                    <StatusBadge
                      type={statusMap[detailItem.status]?.type || 'info'}
                      text={statusMap[detailItem.status]?.text || detailItem.status}
                      dot
                    />
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">缺陷信息</h3>
                <div className="space-y-2">
                  <div>
                    <span className="text-dark-400 text-sm">缺陷描述</span>
                    <p className="text-dark-200 mt-1">{detailItem.defect_description || '-'}</p>
                  </div>
                  {detailItem.re_inspection_result && (
                    <div>
                      <span className="text-dark-400 text-sm">复检结果</span>
                      <p className={cn(
                        'mt-1 font-medium',
                        detailItem.re_inspection_result === 'pass' ? 'text-success-400' : 'text-danger-400'
                      )}>
                        {detailItem.re_inspection_result === 'pass' ? '合格' : '不合格'}
                      </p>
                    </div>
                  )}
                  {detailItem.handling_method && (
                    <div>
                      <span className="text-dark-400 text-sm">处理方式</span>
                      <p className="text-dark-200 mt-1">
                        {handlingMethodOptions.find(o => o.value === detailItem.handling_method)?.label || detailItem.handling_method}
                      </p>
                    </div>
                  )}
                  {detailItem.handler_name && (
                    <div className="flex justify-between">
                      <span className="text-dark-400">处理人</span>
                      <span className="text-dark-200">{detailItem.handler_name}</span>
                    </div>
                  )}
                  {detailItem.handled_at && (
                    <div className="flex justify-between">
                      <span className="text-dark-400">处理时间</span>
                      <span className="text-dark-200 text-sm">{detailItem.handled_at}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailItem.created_at}</span>
                  </div>
                  {detailItem.remarks && (
                    <div>
                      <span className="text-dark-400 text-sm">备注</span>
                      <p className="text-dark-200 mt-1">{detailItem.remarks}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                <ArrowRight className="w-4 h-4" />
                处理流程
              </h3>
              <ProcessTimeline events={getTimelineEvents(detailItem)} />
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                关联质检记录
              </h3>
              <div className="space-y-2">
                {relatedInspections.length > 0 ? (
                  relatedInspections.map(inspection => (
                    <div key={inspection.id} className="flex items-center justify-between bg-dark-800/30 rounded-lg p-3">
                      <div className="flex items-center gap-3">
                        <FileText className="w-4 h-4 text-primary-400" />
                        <div>
                          <p className="text-dark-200 text-sm">{inspection.reference_no}</p>
                          <p className="text-xs text-dark-500">{inspection.inspector_name} · {inspection.inspection_time}</p>
                        </div>
                      </div>
                      <StatusBadge
                        type={inspection.overall_result === 'pass' ? 'success' : 'danger'}
                        text={inspection.overall_result === 'pass' ? '合格' : '不合格'}
                        dot
                      />
                    </div>
                  ))
                ) : (
                  <p className="text-dark-500 text-center py-4">暂无关联质检记录</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={reInspectModalOpen}
        title="申请复检"
        onClose={() => { setReInspectModalOpen(false); setReInspectingItem(null) }}
        onConfirm={handleSubmitReInspect(handleReInspectSubmit)}
        confirmText={reInspectLoading ? '提交中...' : '确认申请'}
        cancelText="取消"
        width="lg"
      >
        <form onSubmit={handleSubmitReInspect(handleReInspectSubmit)} className="space-y-4">
          {reInspectingItem && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">产品名称</span>
                  <span className="text-dark-200">{reInspectingItem.product_name || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">批次号</span>
                  <span className="text-dark-200">{reInspectingItem.batch_no || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">不合格数量</span>
                  <span className="text-dark-200">{reInspectingItem.quantity}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">严重程度</span>
                  <SeverityBadge severity={reInspectingItem.severity} />
                </div>
              </div>
              <div className="pt-2 border-t border-dark-700">
                <span className="text-sm text-dark-400">缺陷描述</span>
                <p className="text-dark-200 mt-1">{reInspectingItem.defect_description || '-'}</p>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="inspection_items" className="block text-sm font-medium text-dark-300 mb-1.5">
              复检项目 <span className="text-danger-400">*</span>
            </label>
            <textarea
              id="inspection_items"
              {...registerReInspect('inspection_items')}
              rows={3}
              className={cn(
                'input-field',
                reInspectErrors.inspection_items && 'border-danger-500 focus:ring-danger-500'
              )}
              placeholder="请输入复检项目"
              aria-invalid={reInspectErrors.inspection_items ? 'true' : 'false'}
            />
            {reInspectErrors.inspection_items && (
              <p className="mt-1 text-sm text-danger-400">{reInspectErrors.inspection_items.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="overall_result" className="block text-sm font-medium text-dark-300 mb-1.5">
                复检结果 <span className="text-danger-400">*</span>
              </label>
              <select
                id="overall_result"
                {...registerReInspect('overall_result')}
                className={cn(
                  'select-field',
                  reInspectErrors.overall_result && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={reInspectErrors.overall_result ? 'true' : 'false'}
              >
                <option value="">请选择复检结果</option>
                {reInspectionResultOptions.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {reInspectErrors.overall_result && (
                <p className="mt-1 text-sm text-danger-400">{reInspectErrors.overall_result.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="inspection_time" className="block text-sm font-medium text-dark-300 mb-1.5">
                复检时间 <span className="text-danger-400">*</span>
              </label>
              <input
                id="inspection_time"
                type="datetime-local"
                {...registerReInspect('inspection_time')}
                className={cn(
                  'input-field',
                  reInspectErrors.inspection_time && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={reInspectErrors.inspection_time ? 'true' : 'false'}
              />
              {reInspectErrors.inspection_time && (
                <p className="mt-1 text-sm text-danger-400">{reInspectErrors.inspection_time.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="inspector_id" className="block text-sm font-medium text-dark-300 mb-1.5">
                复检员ID <span className="text-danger-400">*</span>
              </label>
              <input
                id="inspector_id"
                type="text"
                {...registerReInspect('inspector_id')}
                className={cn(
                  'input-field',
                  reInspectErrors.inspector_id && 'border-danger-500 focus:ring-danger-500'
                )}
                placeholder="请输入复检员ID"
                aria-invalid={reInspectErrors.inspector_id ? 'true' : 'false'}
              />
              {reInspectErrors.inspector_id && (
                <p className="mt-1 text-sm text-danger-400">{reInspectErrors.inspector_id.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="inspector_name" className="block text-sm font-medium text-dark-300 mb-1.5">
                复检员姓名 <span className="text-danger-400">*</span>
              </label>
              <input
                id="inspector_name"
                type="text"
                {...registerReInspect('inspector_name')}
                className={cn(
                  'input-field',
                  reInspectErrors.inspector_name && 'border-danger-500 focus:ring-danger-500'
                )}
                placeholder="请输入复检员姓名"
                aria-invalid={reInspectErrors.inspector_name ? 'true' : 'false'}
              />
              {reInspectErrors.inspector_name && (
                <p className="mt-1 text-sm text-danger-400">{reInspectErrors.inspector_name.message}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="reInspect_remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
              备注
            </label>
            <textarea
              id="reInspect_remarks"
              {...registerReInspect('remarks')}
              rows={2}
              className="input-field"
              placeholder="请输入备注信息（选填）"
            />
          </div>
        </form>
        {reInspectLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={handleModalOpen}
        title="处理不合格品"
        onClose={() => { setHandleModalOpen(false); setHandlingItem(null) }}
        onConfirm={handleSubmitHandle(handleHandleSubmit)}
        confirmText={handleLoading ? '处理中...' : '确认处理'}
        cancelText="取消"
        width="lg"
      >
        <form onSubmit={handleSubmitHandle(handleHandleSubmit)} className="space-y-4">
          {handlingItem && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">产品名称</span>
                  <span className="text-dark-200">{handlingItem.product_name || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">批次号</span>
                  <span className="text-dark-200">{handlingItem.batch_no || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">不合格数量</span>
                  <span className="text-dark-200">{handlingItem.quantity}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">严重程度</span>
                  <SeverityBadge severity={handlingItem.severity} />
                </div>
              </div>
              <div className="pt-2 border-t border-dark-700">
                <span className="text-sm text-dark-400">缺陷描述</span>
                <p className="text-dark-200 mt-1">{handlingItem.defect_description || '-'}</p>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="handling_method" className="block text-sm font-medium text-dark-300 mb-1.5">
              处理方式 <span className="text-danger-400">*</span>
            </label>
            <select
              id="handling_method"
              {...registerHandle('handling_method')}
              className={cn(
                'select-field',
                handleErrors.handling_method && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={handleErrors.handling_method ? 'true' : 'false'}
            >
              {handlingMethodOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {handleErrors.handling_method && (
              <p className="mt-1 text-sm text-danger-400">{handleErrors.handling_method.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="handler_id" className="block text-sm font-medium text-dark-300 mb-1.5">
                处理人ID <span className="text-danger-400">*</span>
              </label>
              <input
                id="handler_id"
                type="text"
                {...registerHandle('handler_id')}
                className={cn(
                  'input-field',
                  handleErrors.handler_id && 'border-danger-500 focus:ring-danger-500'
                )}
                placeholder="请输入处理人ID"
                aria-invalid={handleErrors.handler_id ? 'true' : 'false'}
              />
              {handleErrors.handler_id && (
                <p className="mt-1 text-sm text-danger-400">{handleErrors.handler_id.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="handler_name" className="block text-sm font-medium text-dark-300 mb-1.5">
                处理人姓名 <span className="text-danger-400">*</span>
              </label>
              <input
                id="handler_name"
                type="text"
                {...registerHandle('handler_name')}
                className={cn(
                  'input-field',
                  handleErrors.handler_name && 'border-danger-500 focus:ring-danger-500'
                )}
                placeholder="请输入处理人姓名"
                aria-invalid={handleErrors.handler_name ? 'true' : 'false'}
              />
              {handleErrors.handler_name && (
                <p className="mt-1 text-sm text-danger-400">{handleErrors.handler_name.message}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="handle_remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
              备注
            </label>
            <textarea
              id="handle_remarks"
              {...registerHandle('remarks')}
              rows={3}
              className="input-field"
              placeholder="请输入处理备注信息（选填）"
            />
          </div>
        </form>
        {handleLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
