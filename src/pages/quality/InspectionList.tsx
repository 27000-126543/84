import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Clock,
  Filter,
  Calendar,
  Search,
  AlertCircle,
  FileText,
  Percent,
  Package
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getQualityInspections,
  getQualityInspection,
  createQualityInspection,
  updateQualityInspection,
  deleteQualityInspection,
  getQualityStats,
  getDefectItems,
  type QualityInspectionQueryParams
} from '../../services/api'
import type { QualityInspection, DefectItem, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const typeMap: Record<string, { text: string }> = {
  raw_material: { text: '原料质检' },
  process: { text: '过程质检' },
  finished: { text: '成品质检' }
}

const resultMap: Record<string, { type: 'success' | 'danger'; text: string }> = {
  pass: { type: 'success', text: '合格' },
  fail: { type: 'danger', text: '不合格' }
}

const typeFilterOptions = [
  { value: '', label: '全部类型' },
  { value: 'raw_material', label: '原料质检' },
  { value: 'process', label: '过程质检' },
  { value: 'finished', label: '成品质检' }
]

const resultFilterOptions = [
  { value: '', label: '全部结果' },
  { value: 'pass', label: '合格' },
  { value: 'fail', label: '不合格' }
]

const severityOptions = [
  { value: 'minor', label: '轻微' },
  { value: 'major', label: '严重' },
  { value: 'critical', label: '致命' }
]

const defectTypeOptions = [
  { value: 'appearance', label: '外观缺陷' },
  { value: 'size', label: '尺寸不合格' },
  { value: 'performance', label: '性能不达标' },
  { value: 'packaging', label: '包装问题' },
  { value: 'other', label: '其他' }
]

const inspectionSchema = z.object({
  type: z.string().min(1, '请选择质检类型'),
  reference_id: z.string().min(1, '关联单号不能为空'),
  reference_no: z.string().min(1, '关联单号不能为空'),
  product_name: z.string().min(1, '产品名称不能为空'),
  batch_no: z.string().min(1, '批次号不能为空'),
  quantity: z.number().min(1, '总数量必须大于0'),
  sample_quantity: z.number().min(1, '抽检数量必须大于0'),
  inspection_items: z.string().min(1, '质检项目不能为空'),
  overall_result: z.string().min(1, '请选择综合结果'),
  inspector_id: z.string().min(1, '质检员不能为空'),
  inspector_name: z.string().min(1, '质检员姓名不能为空'),
  inspection_time: z.string().min(1, '质检时间不能为空'),
  photos: z.string().optional(),
  remarks: z.string().optional(),
  defect_quantity: z.number().optional(),
  defect_description: z.string().optional(),
  defect_type: z.string().optional(),
  defect_severity: z.string().optional()
}).refine((data) => {
  if (data.overall_result === 'fail') {
    return data.defect_quantity !== undefined && data.defect_quantity > 0 &&
      data.defect_description !== undefined && data.defect_description.trim() !== '' &&
      data.defect_type !== undefined && data.defect_type !== '' &&
      data.defect_severity !== undefined && data.defect_severity !== ''
  }
  return true
}, {
  message: '不合格品信息请填写完整',
  path: ['defect_quantity']
})

type InspectionFormData = z.infer<typeof inspectionSchema>

function InspectionSkeleton() {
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

export default function InspectionList() {
  const [inspections, setInspections] = useState<QualityInspection[]>([])
  const [loading, setLoading] = useState(true)
  const [statsLoading, setStatsLoading] = useState(true)
  const [resultFilter, setResultFilter] = useState<string>('')
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<QualityInspection>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<QualityInspection[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')

  const [stats, setStats] = useState({
    today: 0,
    passRate: 0,
    pending: 0,
    defective: 0
  })

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingInspection, setDeletingInspection] = useState<QualityInspection | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingInspection, setEditingInspection] = useState<QualityInspection | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailInspection, setDetailInspection] = useState<QualityInspection | null>(null)
  const [detailDefects, setDetailDefects] = useState<DefectItem[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<InspectionFormData>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      type: '',
      reference_id: '',
      reference_no: '',
      product_name: '',
      batch_no: '',
      quantity: undefined,
      sample_quantity: undefined,
      inspection_items: '',
      overall_result: '',
      inspector_id: '',
      inspector_name: '',
      inspection_time: '',
      photos: '',
      remarks: '',
      defect_quantity: undefined,
      defect_description: '',
      defect_type: '',
      defect_severity: ''
    }
  })

  const overallResult = watch('overall_result')

  const fetchStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const response = await getQualityStats()
      if (response.success && response.data) {
        const today = new Date().toISOString().split('T')[0]
        const todayResponse = await getQualityInspections({
          start_date: today,
          end_date: today,
          pageSize: 1000
        })
        setStats({
          today: todayResponse.data?.length || 0,
          passRate: response.data.pass_rate || 0,
          pending: response.data.pending_defects || 0,
          defective: response.data.total_defects || 0
        })
      }
    } catch (error) {
      console.error('获取质检统计失败:', error)
    } finally {
      setStatsLoading(false)
    }
  }, [])

  const fetchInspections = useCallback(async (params?: QualityInspectionQueryParams) => {
    setLoading(true)
    try {
      const response = await getQualityInspections(params)
      if (response.success && response.data) {
        setInspections(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取质检记录列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchDefects = useCallback(async (inspectionId: string) => {
    try {
      const response = await getDefectItems({ inspection_id: inspectionId, pageSize: 1000 } as unknown as QualityInspectionQueryParams)
      if (response.success && response.data) {
        return response.data
      }
      return []
    } catch (error) {
      console.error('获取不合格品列表失败:', error)
      return []
    }
  }, [])

  useEffect(() => {
    fetchInspections({ page: 1, pageSize: 10 })
    fetchStats()
  }, [fetchInspections, fetchStats])

  const handlePageChange = (params: PaginationParams) => {
    fetchInspections({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      overall_result: resultFilter || undefined,
      type: typeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchInspections({
      page: 1,
      pageSize: 10,
      overall_result: resultFilter || undefined,
      type: typeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: keyword || undefined
    })
  }

  const handleResultFilter = (result: string) => {
    setResultFilter(result)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchInspections({
      page: 1,
      pageSize: 10,
      overall_result: result || undefined,
      type: typeFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleTypeFilter = (type: string) => {
    setTypeFilter(type)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchInspections({
      page: 1,
      pageSize: 10,
      overall_result: resultFilter || undefined,
      type: type || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined
    })
  }

  const handleDateFilter = (type: 'startDate' | 'endDate', value: string) => {
    const newDateRange = { ...dateRange, [type]: value }
    setDateRange(newDateRange)
    fetchInspections({
      page: 1,
      pageSize: 10,
      overall_result: resultFilter || undefined,
      type: typeFilter || undefined,
      start_date: newDateRange.startDate || undefined,
      end_date: newDateRange.endDate || undefined
    })
  }

  const handleView = async (record: QualityInspection) => {
    setDetailInspection(record)
    setLoadingDetail(true)
    try {
      const response = await getQualityInspection(record.id)
      if (response.success && response.data) {
        setDetailInspection(response.data)
      }
      const defects = await fetchDefects(record.id)
      setDetailDefects(defects)
      setDetailModalOpen(true)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleAdd = () => {
    setEditingInspection(null)
    setIsEditMode(false)
    reset({
      type: '',
      reference_id: '',
      reference_no: '',
      product_name: '',
      batch_no: '',
      quantity: undefined,
      sample_quantity: undefined,
      inspection_items: '',
      overall_result: '',
      inspector_id: '',
      inspector_name: '',
      inspection_time: new Date().toISOString().slice(0, 16),
      photos: '',
      remarks: '',
      defect_quantity: undefined,
      defect_description: '',
      defect_type: '',
      defect_severity: ''
    })
    setFormModalOpen(true)
  }

  const handleEdit = async (record: QualityInspection) => {
    setEditingInspection(record)
    setIsEditMode(true)
    setFormLoading(true)
    try {
      const response = await getQualityInspection(record.id)
      if (response.success && response.data) {
        const data = response.data
        const defects = await fetchDefects(record.id)
        const defect = defects[0]
        
        reset({
          type: data.type,
          reference_id: data.reference_id,
          reference_no: data.reference_no,
          product_name: data.product_name || '',
          batch_no: data.batch_no || '',
          quantity: data.quantity || 0,
          sample_quantity: data.sample_quantity || 0,
          inspection_items: data.inspection_items || '',
          overall_result: data.overall_result,
          inspector_id: data.inspector_id,
          inspector_name: data.inspector_name,
          inspection_time: data.inspection_time.slice(0, 16),
          photos: data.photos || '',
          remarks: data.remarks || '',
          defect_quantity: defect?.quantity,
          defect_description: defect?.defect_description || '',
          defect_type: defect?.defect_type || '',
          defect_severity: defect?.severity || ''
        })
      }
      setFormModalOpen(true)
    } catch (error) {
      console.error('获取质检记录详情失败:', error)
    } finally {
      setFormLoading(false)
    }
  }

  const handleDeleteClick = (record: QualityInspection) => {
    setDeletingInspection(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingInspection) return

    setDeleteLoading(true)
    try {
      const response = await deleteQualityInspection(deletingInspection.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingInspection(null)
        fetchInspections({
          page: pagination.page,
          pageSize: pagination.pageSize,
          overall_result: resultFilter || undefined,
          type: typeFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('删除质检记录失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleFormSubmit = async (data: InspectionFormData) => {
    setFormLoading(true)
    try {
      const submitData = {
        type: data.type,
        reference_id: data.reference_id,
        reference_no: data.reference_no,
        product_name: data.product_name,
        batch_no: data.batch_no,
        quantity: data.quantity,
        sample_quantity: data.sample_quantity,
        inspection_items: data.inspection_items,
        overall_result: data.overall_result,
        inspector_id: data.inspector_id,
        inspector_name: data.inspector_name,
        inspection_time: data.inspection_time,
        photos: data.photos,
        remarks: data.remarks,
        ...(data.overall_result === 'fail' && {
          defect_quantity: data.defect_quantity,
          defect_description: data.defect_description,
          defect_type: data.defect_type,
          defect_severity: data.defect_severity
        })
      }

      let response
      if (isEditMode && editingInspection) {
        response = await updateQualityInspection(editingInspection.id, submitData)
      } else {
        response = await createQualityInspection(submitData)
      }

      if (response.success) {
        setFormModalOpen(false)
        setEditingInspection(null)
        fetchInspections({
          page: pagination.page,
          pageSize: pagination.pageSize,
          overall_result: resultFilter || undefined,
          type: typeFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('保存质检记录失败:', error)
    } finally {
      setFormLoading(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: QualityInspection[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const columns: Column<QualityInspection>[] = [
    {
      key: 'id',
      title: '记录编号',
      dataIndex: 'id' as keyof QualityInspection,
      sortable: true,
      width: 120,
      render: (value) => {
        const id = value as string
        return <span className="font-mono text-xs text-dark-400">{id.slice(0, 8)}</span>
      }
    },
    {
      key: 'reference_no',
      title: '关联单号',
      dataIndex: 'reference_no' as keyof QualityInspection,
      sortable: true,
      width: 120
    },
    {
      key: 'product_name',
      title: '产品名称',
      dataIndex: 'product_name' as keyof QualityInspection,
      sortable: true,
      ellipsis: true,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no' as keyof QualityInspection,
      sortable: true,
      width: 120,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'type',
      title: '质检类型',
      dataIndex: 'type' as keyof QualityInspection,
      sortable: true,
      width: 100,
      render: (value) => {
        const type = value as string
        return <span>{typeMap[type]?.text || type}</span>
      }
    },
    {
      key: 'sample_quantity',
      title: '抽检数量',
      dataIndex: 'sample_quantity' as keyof QualityInspection,
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => <span>{(value as number)?.toLocaleString() || '-'}</span>
    },
    {
      key: 'quantity',
      title: '总数量',
      dataIndex: 'quantity' as keyof QualityInspection,
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => <span>{(value as number)?.toLocaleString() || '-'}</span>
    },
    {
      key: 'overall_result',
      title: '综合结果',
      dataIndex: 'overall_result' as keyof QualityInspection,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const result = value as string
        const config = resultMap[result] || { type: 'info' as const, text: result }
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
      key: 'inspector_name',
      title: '质检员',
      dataIndex: 'inspector_name' as keyof QualityInspection,
      sortable: true,
      width: 100
    },
    {
      key: 'inspection_time',
      title: '质检时间',
      dataIndex: 'inspection_time' as keyof QualityInspection,
      sortable: true,
      width: 160,
      render: (value) => {
        const time = value as string
        return <span className="text-sm">{time?.replace('T', ' ').slice(0, 16) || '-'}</span>
      }
    }
  ]

  const actions: Action<QualityInspection>[] = [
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

  if (loading && inspections.length === 0) {
    return <InspectionSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <FileText className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日质检</p>
            <p className="text-2xl font-bold text-dark-100">{statsLoading ? '-' : stats.today}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <Percent className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">合格率</p>
            <p className="text-2xl font-bold text-dark-100">{statsLoading ? '-' : `${stats.passRate.toFixed(1)}%`}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待处理</p>
            <p className="text-2xl font-bold text-dark-100">{statsLoading ? '-' : stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-danger-500/20 flex items-center justify-center">
            <Package className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">不合格品</p>
            <p className="text-2xl font-bold text-dark-100">{statsLoading ? '-' : stats.defective}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">质检记录列表</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={resultFilter}
              onChange={(e) => handleResultFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按结果筛选"
            >
              {resultFilterOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <select
              value={typeFilter}
              onChange={(e) => handleTypeFilter(e.target.value)}
              className="select-field pl-9 w-auto"
              aria-label="按类型筛选"
            >
              {typeFilterOptions.map(option => (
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
            className="btn-primary flex items-center gap-2"
            onClick={handleAdd}
          >
            <Plus className="w-4 h-4" />
            新增记录
          </button>
        </div>
      </div>

      <DataTable<QualityInspection>
        columns={columns}
        data={inspections}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={handleSelectionChange as (keys: string[], records: QualityInspection[]) => void}
        actions={actions}
        searchable
        searchPlaceholder="搜索记录编号、关联单号、产品名称、批次号..."
        onSearch={handleSearch}
        emptyText="暂无质检记录数据"
        onRowClick={handleView}
        stripe
        bordered
      />

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={() => { setDeleteModalOpen(false); setDeletingInspection(null) }}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除这条质检记录吗？
          </p>
          <p className="text-sm text-dark-400">
            记录编号：<span className="font-mono">{deletingInspection?.id.slice(0, 12)}</span>
          </p>
          <p className="text-sm text-dark-400">
            产品名称：{deletingInspection?.product_name || '-'}
          </p>
          <p className="text-sm text-danger-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={formModalOpen}
        title={isEditMode ? '编辑质检记录' : '新增质检记录'}
        onClose={() => { setFormModalOpen(false); setEditingInspection(null) }}
        onConfirm={handleSubmit(handleFormSubmit)}
        confirmText={formLoading ? '保存中...' : '保存'}
        cancelText="取消"
        width="lg"
      >
        {formLoading ? (
          <Loading text="加载中..." />
        ) : (
          <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
              <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="type" className="block text-sm font-medium text-dark-300 mb-1.5">
                    质检类型 <span className="text-danger-400">*</span>
                  </label>
                  <select
                    id="type"
                    {...register('type')}
                    className={cn(
                      'select-field',
                      errors.type && 'border-danger-500 focus:ring-danger-500'
                    )}
                    aria-invalid={errors.type ? 'true' : 'false'}
                  >
                    <option value="">请选择质检类型</option>
                    {typeFilterOptions.filter(o => o.value !== '').map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  {errors.type && (
                    <p className="mt-1 text-sm text-danger-400">{errors.type.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="reference_no" className="block text-sm font-medium text-dark-300 mb-1.5">
                    关联单号 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="reference_no"
                    type="text"
                    {...register('reference_no')}
                    className={cn(
                      'input-field',
                      errors.reference_no && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入关联单号"
                    aria-invalid={errors.reference_no ? 'true' : 'false'}
                  />
                  {errors.reference_no && (
                    <p className="mt-1 text-sm text-danger-400">{errors.reference_no.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="product_name" className="block text-sm font-medium text-dark-300 mb-1.5">
                    产品名称 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="product_name"
                    type="text"
                    {...register('product_name')}
                    className={cn(
                      'input-field',
                      errors.product_name && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入产品名称"
                    aria-invalid={errors.product_name ? 'true' : 'false'}
                  />
                  {errors.product_name && (
                    <p className="mt-1 text-sm text-danger-400">{errors.product_name.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="batch_no" className="block text-sm font-medium text-dark-300 mb-1.5">
                    批次号 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="batch_no"
                    type="text"
                    {...register('batch_no')}
                    className={cn(
                      'input-field',
                      errors.batch_no && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入批次号"
                    aria-invalid={errors.batch_no ? 'true' : 'false'}
                  />
                  {errors.batch_no && (
                    <p className="mt-1 text-sm text-danger-400">{errors.batch_no.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="quantity" className="block text-sm font-medium text-dark-300 mb-1.5">
                    总数量 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="quantity"
                    type="number"
                    min="1"
                    {...register('quantity', { valueAsNumber: true })}
                    className={cn(
                      'input-field',
                      errors.quantity && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入总数量"
                    aria-invalid={errors.quantity ? 'true' : 'false'}
                  />
                  {errors.quantity && (
                    <p className="mt-1 text-sm text-danger-400">{errors.quantity.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="sample_quantity" className="block text-sm font-medium text-dark-300 mb-1.5">
                    抽检数量 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="sample_quantity"
                    type="number"
                    min="1"
                    {...register('sample_quantity', { valueAsNumber: true })}
                    className={cn(
                      'input-field',
                      errors.sample_quantity && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入抽检数量"
                    aria-invalid={errors.sample_quantity ? 'true' : 'false'}
                  />
                  {errors.sample_quantity && (
                    <p className="mt-1 text-sm text-danger-400">{errors.sample_quantity.message}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
              <h3 className="text-sm font-medium text-dark-400">质检项目</h3>
              <div>
                <label htmlFor="inspection_items" className="block text-sm font-medium text-dark-300 mb-1.5">
                  质检项目 <span className="text-danger-400">*</span>
                </label>
                <textarea
                  id="inspection_items"
                  rows={4}
                  {...register('inspection_items')}
                  className={cn(
                    'input-field resize-none',
                    errors.inspection_items && 'border-danger-500 focus:ring-danger-500'
                  )}
                  placeholder="请输入质检项目，每行一个项目"
                  aria-invalid={errors.inspection_items ? 'true' : 'false'}
                />
                {errors.inspection_items && (
                  <p className="mt-1 text-sm text-danger-400">{errors.inspection_items.message}</p>
                )}
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
              <h3 className="text-sm font-medium text-dark-400">综合结果</h3>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1.5">
                  综合结果 <span className="text-danger-400">*</span>
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="pass"
                      {...register('overall_result')}
                      className="w-4 h-4 text-primary-500 bg-dark-700 border-dark-600 focus:ring-primary-500"
                    />
                    <span className="text-dark-200 flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 text-success-400" />
                      合格
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="fail"
                      {...register('overall_result')}
                      className="w-4 h-4 text-primary-500 bg-dark-700 border-dark-600 focus:ring-primary-500"
                    />
                    <span className="text-dark-200 flex items-center gap-1.5">
                      <XCircle className="w-4 h-4 text-danger-400" />
                      不合格
                    </span>
                  </label>
                </div>
                {errors.overall_result && (
                  <p className="mt-1 text-sm text-danger-400">{errors.overall_result.message}</p>
                )}
              </div>
            </div>

            {overallResult === 'fail' && (
              <div className="bg-danger-500/10 border border-danger-500/30 rounded-lg p-4 space-y-4">
                <h3 className="text-sm font-medium text-danger-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  不合格品信息
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="defect_quantity" className="block text-sm font-medium text-dark-300 mb-1.5">
                      不合格品数量 <span className="text-danger-400">*</span>
                    </label>
                    <input
                      id="defect_quantity"
                      type="number"
                      min="1"
                      {...register('defect_quantity', { valueAsNumber: true })}
                      className={cn(
                        'input-field',
                        errors.defect_quantity && 'border-danger-500 focus:ring-danger-500'
                      )}
                      placeholder="请输入不合格品数量"
                      aria-invalid={errors.defect_quantity ? 'true' : 'false'}
                    />
                    {errors.defect_quantity && (
                      <p className="mt-1 text-sm text-danger-400">{errors.defect_quantity.message}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="defect_type" className="block text-sm font-medium text-dark-300 mb-1.5">
                      缺陷类型 <span className="text-danger-400">*</span>
                    </label>
                    <select
                      id="defect_type"
                      {...register('defect_type')}
                      className={cn(
                        'select-field',
                        errors.defect_type && 'border-danger-500 focus:ring-danger-500'
                      )}
                      aria-invalid={errors.defect_type ? 'true' : 'false'}
                    >
                      <option value="">请选择缺陷类型</option>
                      {defectTypeOptions.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    {errors.defect_type && (
                      <p className="mt-1 text-sm text-danger-400">{errors.defect_type.message}</p>
                    )}
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="defect_description" className="block text-sm font-medium text-dark-300 mb-1.5">
                      缺陷描述 <span className="text-danger-400">*</span>
                    </label>
                    <textarea
                      id="defect_description"
                      rows={3}
                      {...register('defect_description')}
                      className={cn(
                        'input-field resize-none',
                        errors.defect_description && 'border-danger-500 focus:ring-danger-500'
                      )}
                      placeholder="请详细描述缺陷情况"
                      aria-invalid={errors.defect_description ? 'true' : 'false'}
                    />
                    {errors.defect_description && (
                      <p className="mt-1 text-sm text-danger-400">{errors.defect_description.message}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="defect_severity" className="block text-sm font-medium text-dark-300 mb-1.5">
                      严重程度 <span className="text-danger-400">*</span>
                    </label>
                    <select
                      id="defect_severity"
                      {...register('defect_severity')}
                      className={cn(
                        'select-field',
                        errors.defect_severity && 'border-danger-500 focus:ring-danger-500'
                      )}
                      aria-invalid={errors.defect_severity ? 'true' : 'false'}
                    >
                      <option value="">请选择严重程度</option>
                      {severityOptions.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    {errors.defect_severity && (
                      <p className="mt-1 text-sm text-danger-400">{errors.defect_severity.message}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
              <h3 className="text-sm font-medium text-dark-400">其他信息</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="inspector_name" className="block text-sm font-medium text-dark-300 mb-1.5">
                    质检员 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="inspector_name"
                    type="text"
                    {...register('inspector_name')}
                    className={cn(
                      'input-field',
                      errors.inspector_name && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入质检员姓名"
                    aria-invalid={errors.inspector_name ? 'true' : 'false'}
                  />
                  {errors.inspector_name && (
                    <p className="mt-1 text-sm text-danger-400">{errors.inspector_name.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="inspection_time" className="block text-sm font-medium text-dark-300 mb-1.5">
                    质检时间 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    id="inspection_time"
                    type="datetime-local"
                    {...register('inspection_time')}
                    className={cn(
                      'input-field',
                      errors.inspection_time && 'border-danger-500 focus:ring-danger-500'
                    )}
                    aria-invalid={errors.inspection_time ? 'true' : 'false'}
                  />
                  {errors.inspection_time && (
                    <p className="mt-1 text-sm text-danger-400">{errors.inspection_time.message}</p>
                  )}
                </div>
                <div className="col-span-2">
                  <label htmlFor="photos" className="block text-sm font-medium text-dark-300 mb-1.5">
                    照片
                  </label>
                  <input
                    id="photos"
                    type="text"
                    {...register('photos')}
                    className={cn(
                      'input-field',
                      errors.photos && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入照片URL，多个用逗号分隔"
                    aria-invalid={errors.photos ? 'true' : 'false'}
                  />
                </div>
                <div className="col-span-2">
                  <label htmlFor="remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
                    备注
                  </label>
                  <textarea
                    id="remarks"
                    rows={3}
                    {...register('remarks')}
                    className={cn(
                      'input-field resize-none',
                      errors.remarks && 'border-danger-500 focus:ring-danger-500'
                    )}
                    placeholder="请输入备注信息"
                    aria-invalid={errors.remarks ? 'true' : 'false'}
                  />
                </div>
              </div>
            </div>
            <input type="hidden" {...register('reference_id')} />
            <input type="hidden" {...register('inspector_id')} />
          </form>
        )}
        {formLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="质检记录详情"
        onClose={() => { setDetailModalOpen(false); setDetailInspection(null); setDetailDefects([]) }}
        showConfirm={false}
        width="lg"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailInspection ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">记录编号</span>
                    <span className="font-mono text-dark-200">{detailInspection.id.slice(0, 12)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">关联单号</span>
                    <span className="text-dark-200">{detailInspection.reference_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">质检类型</span>
                    <span className="text-dark-200">{typeMap[detailInspection.type]?.text || detailInspection.type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">产品名称</span>
                    <span className="text-dark-200">{detailInspection.product_name || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">批次号</span>
                    <span className="text-dark-200">{detailInspection.batch_no || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">综合结果</span>
                    <StatusBadge
                      type={resultMap[detailInspection.overall_result]?.type || 'info'}
                      text={resultMap[detailInspection.overall_result]?.text || detailInspection.overall_result}
                      dot
                    />
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">质检信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">总数量</span>
                    <span className="text-dark-200">{detailInspection.quantity?.toLocaleString() || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">抽检数量</span>
                    <span className="text-dark-200">{detailInspection.sample_quantity?.toLocaleString() || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">质检员</span>
                    <span className="text-dark-200">{detailInspection.inspector_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">质检时间</span>
                    <span className="text-dark-200">{detailInspection.inspection_time.replace('T', ' ').slice(0, 16)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailInspection.created_at.replace('T', ' ').slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">质检项目</h3>
              <div className="text-dark-200 whitespace-pre-wrap">
                {detailInspection.inspection_items || '-'}
              </div>
            </div>

            {detailDefects.length > 0 && (
              <div className="bg-danger-500/10 border border-danger-500/30 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-danger-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  不合格品信息
                </h3>
                <div className="space-y-3">
                  {detailDefects.map((defect) => (
                    <div key={defect.id} className="bg-dark-800/50 rounded-lg p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex justify-between">
                          <span className="text-dark-400">不合格品数量</span>
                          <span className="text-danger-400 font-medium">{defect.quantity}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">严重程度</span>
                          <span className="text-dark-200">
                            {severityOptions.find(s => s.value === defect.severity)?.label || defect.severity}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">缺陷类型</span>
                          <span className="text-dark-200">
                            {defectTypeOptions.find(d => d.value === defect.defect_type)?.label || defect.defect_type || '-'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">状态</span>
                          <StatusBadge
                            type={defect.status === 'pending' ? 'warning' : defect.status === 'resolved' ? 'success' : 'info'}
                            text={defect.status === 'pending' ? '待处理' : defect.status === 'resolved' ? '已处理' : defect.status}
                            dot
                          />
                        </div>
                      </div>
                      {defect.defect_description && (
                        <div>
                          <span className="text-dark-400 text-sm">缺陷描述：</span>
                          <p className="text-dark-200 mt-1">{defect.defect_description}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detailInspection.remarks && (
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">备注</h3>
                <div className="text-dark-200">
                  {detailInspection.remarks}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
