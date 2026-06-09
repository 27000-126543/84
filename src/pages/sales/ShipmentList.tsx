import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Package,
  Truck,
  CheckCircle,
  AlertTriangle,
  Eye,
  Edit,
  Filter,
  Calendar,
  Search,
  Clock,
  MapPin,
  CheckCircle2,
  Circle
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getShipments,
  updateShipment,
  deliverShipment,
  getSalesStats,
  type ShipmentQueryParams
} from '../../services/api'
import type { Shipment, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  pending: { type: 'warning', text: '待发货' },
  shipped: { type: 'info', text: '已发货' },
  in_transit: { type: 'active', text: '运输中' },
  delivered: { type: 'success', text: '已送达' },
  exception: { type: 'danger', text: '异常' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待发货' },
  { value: 'shipped', label: '已发货' },
  { value: 'in_transit', label: '运输中' },
  { value: 'delivered', label: '已送达' },
  { value: 'exception', label: '异常' }
]

const shippingMethodOptions = [
  { value: 'express', label: '快递' },
  { value: 'logistics', label: '物流' },
  { value: 'self_pickup', label: '自提' },
  { value: 'local_delivery', label: '同城配送' }
]

const deliverShipmentSchema = z.object({
  actual_delivery: z.string().min(1, '请选择实际送达时间'),
  received_by: z.string().min(1, '请填写签收人'),
  remarks: z.string().optional()
})

const editShipmentSchema = z.object({
  shipping_method: z.string().min(1, '请选择物流方式'),
  tracking_no: z.string().optional(),
  estimated_delivery_date: z.string().optional(),
  remarks: z.string().optional()
})

type DeliverShipmentFormData = z.infer<typeof deliverShipmentSchema>
type EditShipmentFormData = z.infer<typeof editShipmentSchema>

interface ShipmentItem {
  product_id: string
  product_name: string
  quantity: number
  unit: string
}

interface TimelineEvent {
  status: string
  title: string
  time?: string
  completed: boolean
  current: boolean
}

function ShipmentSkeleton() {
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

function LogisticsTimeline({ shipment }: { shipment: Shipment }) {
  const events: TimelineEvent[] = useMemo(() => {
    const statusOrder = ['pending', 'shipped', 'in_transit', 'delivered']
    const currentIndex = statusOrder.indexOf(shipment.status)

    return [
      {
        status: 'pending',
        title: '待发货',
        time: shipment.created_at,
        completed: currentIndex >= 0,
        current: shipment.status === 'pending'
      },
      {
        status: 'shipped',
        title: '已发货',
        time: shipment.shipping_time,
        completed: currentIndex >= 1,
        current: shipment.status === 'shipped'
      },
      {
        status: 'in_transit',
        title: '运输中',
        completed: currentIndex >= 2,
        current: shipment.status === 'in_transit'
      },
      {
        status: 'delivered',
        title: '已送达',
        time: shipment.actual_delivery_date,
        completed: currentIndex >= 3,
        current: shipment.status === 'delivered'
      }
    ]
  }, [shipment])

  return (
    <div className="relative">
      {events.map((event, index) => (
        <div key={event.status} className="flex gap-4">
          <div className="relative flex flex-col items-center">
            <div className={cn(
              'w-8 h-8 rounded-full flex items-center justify-center z-10',
              event.current ? 'bg-primary-500 ring-4 ring-primary-500/20' :
              event.completed ? 'bg-success-500' : 'bg-dark-700'
            )}>
              {event.completed ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <Circle className="w-4 h-4 text-dark-500" />
              )}
            </div>
            {index < events.length - 1 && (
              <div className={cn(
                'w-0.5 flex-1 min-h-12',
                event.completed ? 'bg-success-500' : 'bg-dark-700'
              )} />
            )}
          </div>
          <div className="flex-1 pb-6">
            <div className="flex items-center gap-2">
              <h4 className={cn(
                'font-medium',
                event.current ? 'text-primary-400' :
                event.completed ? 'text-dark-200' : 'text-dark-500'
              )}>
                {event.title}
              </h4>
              {event.current && (
                <StatusBadge type="active" text="当前" size="sm" dot />
              )}
            </div>
            {event.time && (
              <p className="text-sm text-dark-500 mt-1">{event.time}</p>
            )}
            {shipment.status === 'exception' && index === events.length - 1 && (
              <div className="mt-2 p-3 bg-danger-500/10 border border-danger-500/30 rounded-lg">
                <div className="flex items-center gap-2 text-danger-400">
                  <AlertTriangle className="w-4 h-4" />
                  <span className="text-sm">物流异常，请联系客服处理</span>
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function ShipmentList() {
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<Shipment>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<Shipment[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailShipment, setDetailShipment] = useState<Shipment | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [deliverModalOpen, setDeliverModalOpen] = useState(false)
  const [deliveringShipment, setDeliveringShipment] = useState<Shipment | null>(null)
  const [deliverLoading, setDeliverLoading] = useState(false)

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingShipment, setEditingShipment] = useState<Shipment | null>(null)
  const [editLoading, setEditLoading] = useState(false)

  const [stats, setStats] = useState({
    pending: 0,
    in_transit: 0,
    today_delivered: 0,
    exception: 0
  })

  const { register: deliverRegister, handleSubmit: deliverHandleSubmit, reset: deliverReset, formState: { errors: deliverErrors } } = useForm<DeliverShipmentFormData>({
    resolver: zodResolver(deliverShipmentSchema),
    defaultValues: {
      actual_delivery: '',
      received_by: '',
      remarks: ''
    }
  })

  const { register: editRegister, handleSubmit: editHandleSubmit, reset: editReset, setValue: editSetValue, formState: { errors: editErrors } } = useForm<EditShipmentFormData>({
    resolver: zodResolver(editShipmentSchema),
    defaultValues: {
      shipping_method: '',
      tracking_no: '',
      estimated_delivery_date: '',
      remarks: ''
    }
  })

  const calculateStats = useCallback((data: Shipment[]) => {
    const today = new Date().toISOString().split('T')[0]
    return {
      pending: data.filter(s => s.status === 'pending').length,
      in_transit: data.filter(s => s.status === 'in_transit' || s.status === 'shipped').length,
      today_delivered: data.filter(s => s.status === 'delivered' && s.actual_delivery_date?.split('T')[0] === today).length,
      exception: data.filter(s => s.status === 'exception').length
    }
  }, [])

  const fetchShipments = useCallback(async (params?: ShipmentQueryParams) => {
    setLoading(true)
    try {
      const response = await getShipments(params)
      if (response.success && response.data) {
        setShipments(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
        setStats(calculateStats(response.data))
      }
    } catch (error) {
      console.error('获取发货列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [calculateStats])

  const fetchSalesStats = useCallback(async () => {
    try {
      const response = await getSalesStats()
      if (response.success && response.data) {
        console.log('销售统计:', response.data)
      }
    } catch (error) {
      console.error('获取销售统计失败:', error)
    }
  }, [])

  useEffect(() => {
    fetchShipments({ page: 1, pageSize: 10 })
    fetchSalesStats()
  }, [fetchShipments, fetchSalesStats])

  const handlePageChange = (params: PaginationParams) => {
    fetchShipments({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      status: statusFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchShipments({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: keyword || undefined
    })
  }

  const handleStatusFilter = (status: string) => {
    setStatusFilter(status)
    setSelectedRowKeys([])
    setSelectedRows([])
    fetchShipments({
      page: 1,
      pageSize: 10,
      status: status || undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleDateFilter = (type: 'startDate' | 'endDate', value: string) => {
    const newDateRange = { ...dateRange, [type]: value }
    setDateRange(newDateRange)
    fetchShipments({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: newDateRange.startDate || undefined,
      end_date: newDateRange.endDate || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleView = async (record: Shipment) => {
    setDetailShipment(record)
    setLoadingDetail(true)
    try {
      setDetailModalOpen(true)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleEdit = (record: Shipment) => {
    setEditingShipment(record)
    editSetValue('shipping_method', record.shipping_method || '')
    editSetValue('tracking_no', record.tracking_no || '')
    editSetValue('estimated_delivery_date', record.estimated_delivery_date || '')
    editSetValue('remarks', '')
    setEditModalOpen(true)
  }

  const handleDeliverClick = (record: Shipment) => {
    if (record.status === 'delivered') return
    setDeliveringShipment(record)
    deliverReset({
      actual_delivery: new Date().toISOString().slice(0, 16),
      received_by: '',
      remarks: ''
    })
    setDeliverModalOpen(true)
  }

  const handleDeliverSubmit = async (data: DeliverShipmentFormData) => {
    if (!deliveringShipment) return

    setDeliverLoading(true)
    try {
      const response = await deliverShipment(deliveringShipment.id, {
        actual_delivery: data.actual_delivery,
        received_by: data.received_by,
        remarks: data.remarks
      })
      if (response.success) {
        setDeliverModalOpen(false)
        setDeliveringShipment(null)
        fetchShipments({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('标记送达失败:', error)
    } finally {
      setDeliverLoading(false)
    }
  }

  const handleEditSubmit = async (data: EditShipmentFormData) => {
    if (!editingShipment) return

    setEditLoading(true)
    try {
      const response = await updateShipment(editingShipment.id, {
        shipping_method: data.shipping_method,
        tracking_no: data.tracking_no,
        estimated_delivery: data.estimated_delivery_date,
        remarks: data.remarks
      })
      if (response.success) {
        setEditModalOpen(false)
        setEditingShipment(null)
        fetchShipments({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('编辑发货失败:', error)
    } finally {
      setEditLoading(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: Shipment[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const parseShipmentItems = (items: string): ShipmentItem[] => {
    try {
      return JSON.parse(items)
    } catch {
      return []
    }
  }

  const getShippingMethodText = (method?: string) => {
    const option = shippingMethodOptions.find(o => o.value === method)
    return option?.label || method || '-'
  }

  const columns: Column<Shipment>[] = [
    {
      key: 'shipment_no',
      title: '发货单号',
      dataIndex: 'shipment_no' as keyof Shipment,
      sortable: true,
      width: 140,
      render: (value) => {
        return <span className="font-mono text-xs text-primary-400">{String(value || '-')}</span>
      }
    },
    {
      key: 'order_no',
      title: '关联订单号',
      dataIndex: 'order_no' as keyof Shipment,
      sortable: true,
      width: 140,
      render: (value) => {
        return <span className="font-mono text-xs text-dark-400">{String(value || '-')}</span>
      }
    },
    {
      key: 'customer_name',
      title: '客户名称',
      dataIndex: 'order_no' as keyof Shipment,
      sortable: true,
      ellipsis: true,
      render: (_, record) => {
        const items = parseShipmentItems(record.items)
        return <span>{items.length > 0 ? `客户订单#${record.order_no}` : '-'}</span>
      }
    },
    {
      key: 'shipping_method',
      title: '发货方式',
      dataIndex: 'shipping_method' as keyof Shipment,
      sortable: true,
      width: 100,
      render: (value) => {
        return getShippingMethodText(value as string)
      }
    },
    {
      key: 'tracking_no',
      title: '运单号',
      dataIndex: 'tracking_no' as keyof Shipment,
      sortable: true,
      width: 140,
      render: (value) => {
        return value ? <span className="font-mono text-xs">{String(value)}</span> : '-'
      }
    },
    {
      key: 'total_quantity',
      title: '发货数量',
      dataIndex: 'total_quantity' as keyof Shipment,
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => {
        return <span>{Number(value || 0).toLocaleString()} 件</span>
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof Shipment,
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
      key: 'estimated_delivery_date',
      title: '预计送达',
      dataIndex: 'estimated_delivery_date' as keyof Shipment,
      sortable: true,
      width: 120,
      render: (value) => {
        return value ? String(value).split('T')[0] : '-'
      }
    },
    {
      key: 'actual_delivery_date',
      title: '实际送达',
      dataIndex: 'actual_delivery_date' as keyof Shipment,
      sortable: true,
      width: 120,
      render: (value) => {
        return value ? String(value).split('T')[0] : '-'
      }
    }
  ]

  const actions: Action<Shipment>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'deliver',
      label: '标记送达',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: handleDeliverClick,
      hidden: (record) => record.status === 'delivered'
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit className="w-3.5 h-3.5" />,
      onClick: handleEdit,
      hidden: (record) => record.status === 'delivered'
    }
  ]

  if (loading && shipments.length === 0) {
    return <ShipmentSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Package className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待发货</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-info-500/20 flex items-center justify-center">
            <Truck className="w-6 h-6 text-info-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">运输中</p>
            <p className="text-2xl font-bold text-dark-100">{stats.in_transit}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日送达</p>
            <p className="text-2xl font-bold text-dark-100">{stats.today_delivered}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-danger-500/20 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">异常件</p>
            <p className="text-2xl font-bold text-dark-100">{stats.exception}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">发货管理列表</h1>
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
        </div>
      </div>

      <DataTable<Shipment>
        columns={columns}
        data={shipments}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={handleSelectionChange as (keys: string[], records: Shipment[]) => void}
        actions={actions}
        searchable
        searchPlaceholder="搜索发货单号、订单号、运单号..."
        onSearch={handleSearch}
        emptyText="暂无发货数据"
        onRowClick={handleView}
        stripe
        bordered
      />

      <Modal
        open={detailModalOpen}
        title="发货详情"
        onClose={() => { setDetailModalOpen(false); setDetailShipment(null) }}
        showConfirm={false}
        width="xl"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailShipment ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">发货单号</span>
                    <span className="font-mono text-dark-200">{detailShipment.shipment_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">关联订单号</span>
                    <span className="font-mono text-dark-200">{detailShipment.order_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">发货方式</span>
                    <span className="text-dark-200">{getShippingMethodText(detailShipment.shipping_method)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">运单号</span>
                    <span className="font-mono text-dark-200">{detailShipment.tracking_no || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">状态</span>
                    <StatusBadge
                      type={statusMap[detailShipment.status]?.type || 'info'}
                      text={statusMap[detailShipment.status]?.text || detailShipment.status}
                      dot
                    />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">发货数量</span>
                    <span className="text-dark-200">{detailShipment.total_quantity} 件</span>
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">物流信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">预计送达</span>
                    <span className="text-dark-200">{detailShipment.estimated_delivery_date ? detailShipment.estimated_delivery_date.split('T')[0] : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">实际送达</span>
                    <span className="text-dark-200">{detailShipment.actual_delivery_date ? detailShipment.actual_delivery_date.split('T')[0] : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">司机姓名</span>
                    <span className="text-dark-200">{detailShipment.driver_name || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">司机电话</span>
                    <span className="text-dark-200">{detailShipment.driver_phone || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">发货时间</span>
                    <span className="text-dark-200">{detailShipment.shipping_time || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailShipment.created_at}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">发货明细</h3>
              {parseShipmentItems(detailShipment.items).length === 0 ? (
                <p className="text-dark-500 text-center py-4">暂无发货明细</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-dark-700">
                        <th className="text-left py-2 px-3 text-sm text-dark-400">商品名称</th>
                        <th className="text-right py-2 px-3 text-sm text-dark-400">数量</th>
                        <th className="text-right py-2 px-3 text-sm text-dark-400">单位</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parseShipmentItems(detailShipment.items).map((item, index) => (
                        <tr key={index} className="border-b border-dark-700/50">
                          <td className="py-2 px-3 text-dark-200">{item.product_name}</td>
                          <td className="py-2 px-3 text-right text-dark-200">{item.quantity}</td>
                          <td className="py-2 px-3 text-right text-dark-200">{item.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary-400" />
                <h3 className="text-sm font-medium text-dark-400">物流轨迹</h3>
              </div>
              <div className="pt-2">
                <LogisticsTimeline shipment={detailShipment} />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={deliverModalOpen}
        title="标记送达"
        onClose={() => { setDeliverModalOpen(false); setDeliveringShipment(null) }}
        onConfirm={deliverHandleSubmit(handleDeliverSubmit)}
        confirmText={deliverLoading ? '处理中...' : '确认送达'}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={deliverHandleSubmit(handleDeliverSubmit)} className="space-y-4">
          {deliveringShipment && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">发货单号</span>
                  <span className="font-mono text-dark-200">{deliveringShipment.shipment_no}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">关联订单</span>
                  <span className="font-mono text-dark-200">{deliveringShipment.order_no}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">发货数量</span>
                  <span className="text-dark-200">{deliveringShipment.total_quantity} 件</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">发货方式</span>
                  <span className="text-dark-200">{getShippingMethodText(deliveringShipment.shipping_method)}</span>
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="actual_delivery" className="block text-sm font-medium text-dark-300 mb-1.5">
              实际送达时间 <span className="text-danger-400">*</span>
            </label>
            <input
              id="actual_delivery"
              type="datetime-local"
              {...deliverRegister('actual_delivery')}
              className={cn(
                'input-field',
                deliverErrors.actual_delivery && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={deliverErrors.actual_delivery ? 'true' : 'false'}
            />
            {deliverErrors.actual_delivery && (
              <p className="mt-1 text-sm text-danger-400">{deliverErrors.actual_delivery.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="received_by" className="block text-sm font-medium text-dark-300 mb-1.5">
              签收人 <span className="text-danger-400">*</span>
            </label>
            <input
              id="received_by"
              type="text"
              placeholder="请输入签收人姓名"
              {...deliverRegister('received_by')}
              className={cn(
                'input-field',
                deliverErrors.received_by && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={deliverErrors.received_by ? 'true' : 'false'}
            />
            {deliverErrors.received_by && (
              <p className="mt-1 text-sm text-danger-400">{deliverErrors.received_by.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="deliver_remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
              备注
            </label>
            <textarea
              id="deliver_remarks"
              rows={3}
              placeholder="请输入备注信息（可选）"
              {...deliverRegister('remarks')}
              className="input-field resize-none"
            />
          </div>
        </form>
        {deliverLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={editModalOpen}
        title="编辑发货信息"
        onClose={() => { setEditModalOpen(false); setEditingShipment(null) }}
        onConfirm={editHandleSubmit(handleEditSubmit)}
        confirmText={editLoading ? '保存中...' : '保存'}
        cancelText="取消"
        width="md"
      >
        <form onSubmit={editHandleSubmit(handleEditSubmit)} className="space-y-4">
          {editingShipment && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">发货单号</span>
                  <span className="font-mono text-dark-200">{editingShipment.shipment_no}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">当前状态</span>
                  <StatusBadge
                    type={statusMap[editingShipment.status]?.type || 'info'}
                    text={statusMap[editingShipment.status]?.text || editingShipment.status}
                    dot
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="edit_shipping_method" className="block text-sm font-medium text-dark-300 mb-1.5">
              物流方式 <span className="text-danger-400">*</span>
            </label>
            <select
              id="edit_shipping_method"
              {...editRegister('shipping_method')}
              className={cn(
                'select-field',
                editErrors.shipping_method && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={editErrors.shipping_method ? 'true' : 'false'}
            >
              <option value="">请选择物流方式</option>
              {shippingMethodOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {editErrors.shipping_method && (
              <p className="mt-1 text-sm text-danger-400">{editErrors.shipping_method.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="edit_tracking_no" className="block text-sm font-medium text-dark-300 mb-1.5">
              运单号
            </label>
            <input
              id="edit_tracking_no"
              type="text"
              placeholder="请输入运单号"
              {...editRegister('tracking_no')}
              className={cn(
                'input-field',
                editErrors.tracking_no && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={editErrors.tracking_no ? 'true' : 'false'}
            />
            {editErrors.tracking_no && (
              <p className="mt-1 text-sm text-danger-400">{editErrors.tracking_no.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="edit_estimated_delivery" className="block text-sm font-medium text-dark-300 mb-1.5">
              预计送达日期
            </label>
            <input
              id="edit_estimated_delivery"
              type="date"
              {...editRegister('estimated_delivery_date')}
              className={cn(
                'input-field',
                editErrors.estimated_delivery_date && 'border-danger-500 focus:ring-danger-500'
              )}
              aria-invalid={editErrors.estimated_delivery_date ? 'true' : 'false'}
            />
            {editErrors.estimated_delivery_date && (
              <p className="mt-1 text-sm text-danger-400">{editErrors.estimated_delivery_date.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="edit_remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
              备注
            </label>
            <textarea
              id="edit_remarks"
              rows={3}
              placeholder="请输入备注信息（可选）"
              {...editRegister('remarks')}
              className="input-field resize-none"
            />
          </div>
        </form>
        {editLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
