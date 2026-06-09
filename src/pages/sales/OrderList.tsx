import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  Edit,
  Trash2,
  Truck,
  Filter,
  DollarSign,
  Clock,
  AlertTriangle,
  ShoppingCart,
  Package,
  X,
  PlusCircle
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import {
  getSalesOrders,
  getSalesOrder,
  createSalesOrder,
  updateSalesOrder,
  deleteSalesOrder,
  getOrderShipments,
  createShipment,
  getOverdueOrders,
  getSalesStats,
  getCommonProducts,
  type SalesOrderQueryParams
} from '../../services/api'
import type { SalesOrder, Shipment, PaginationResult, PaginationParams, Product } from '../../types'
import type { Column, Action } from '../../components/DataTable'

interface OrderItem {
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  amount: number
}

interface ShipmentItem {
  product_id: string
  product_name: string
  quantity: number
  unit: string
}

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  pending: { type: 'pending', text: '待确认' },
  confirmed: { type: 'info', text: '已确认' },
  processing: { type: 'active', text: '加工中' },
  ready_to_ship: { type: 'warning', text: '待发货' },
  shipped: { type: 'success', text: '已发货' },
  delivered: { type: 'success', text: '已送达' },
  cancelled: { type: 'inactive', text: '已取消' }
}

const statusFilterOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待确认' },
  { value: 'confirmed', label: '已确认' },
  { value: 'processing', label: '加工中' },
  { value: 'ready_to_ship', label: '待发货' },
  { value: 'shipped', label: '已发货' },
  { value: 'delivered', label: '已送达' },
  { value: 'cancelled', label: '已取消' }
]

const shippingMethodOptions = [
  { value: 'express', label: '快递' },
  { value: 'logistics', label: '物流' },
  { value: 'self_pickup', label: '自提' },
  { value: 'local_delivery', label: '同城配送' }
]

const orderItemSchema = z.object({
  product_id: z.string().min(1, '请选择产品'),
  product_name: z.string().min(1, '产品名称不能为空'),
  quantity: z.number().min(1, '数量至少为1'),
  unit_price: z.number().min(0, '单价不能为负数'),
  amount: z.number().min(0, '金额不能为负数')
})

const orderSchema = z.object({
  customer_name: z.string().min(1, '客户名称不能为空'),
  customer_id: z.string().optional(),
  items: z.array(orderItemSchema).min(1, '请至少添加一个订单明细'),
  order_date: z.string().min(1, '请选择订单日期'),
  delivery_date: z.string().min(1, '请选择交货日期'),
  shipping_address: z.string().optional(),
  contact_person: z.string().optional(),
  contact_phone: z.string().optional(),
  remarks: z.string().optional(),
  total_amount: z.number().min(0, '订单金额不能为负数')
})

const shipmentSchema = z.object({
  items: z.array(z.object({
    product_id: z.string().min(1, '请选择产品'),
    product_name: z.string().min(1, '产品名称不能为空'),
    quantity: z.number().min(1, '数量至少为1'),
    unit: z.string().default('件')
  })).min(1, '请至少选择一个发货产品'),
  shipping_method: z.string().min(1, '请选择物流方式'),
  tracking_no: z.string().optional(),
  estimated_delivery: z.string().optional(),
  remarks: z.string().optional()
})

type OrderFormData = z.infer<typeof orderSchema>
type ShipmentFormData = z.infer<typeof shipmentSchema>

interface SalesStats {
  total_orders: number
  total_sales: number
  pending_orders: number
  overdue_orders: number
}

function OrderSkeleton() {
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

export default function OrderList() {
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [overdueOrders, setOverdueOrders] = useState<SalesOrder[]>([])
  const [stats, setStats] = useState<SalesStats>({
    total_orders: 0,
    total_sales: 0,
    pending_orders: 0,
    overdue_orders: 0
  })
  const [products, setProducts] = useState<Product[]>([])
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [dateRange, setDateRange] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const [pagination, setPagination] = useState<PaginationResult<SalesOrder>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<SalesOrder[]>([])

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingOrder, setDeletingOrder] = useState<SalesOrder | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingOrder, setEditingOrder] = useState<SalesOrder | null>(null)
  const [formLoading, setFormLoading] = useState(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailOrder, setDetailOrder] = useState<SalesOrder | null>(null)
  const [detailShipments, setDetailShipments] = useState<Shipment[]>([])
  const [detailItems, setDetailItems] = useState<OrderItem[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [shipmentModalOpen, setShipmentModalOpen] = useState(false)
  const [shippingOrder, setShippingOrder] = useState<SalesOrder | null>(null)
  const [shipmentLoading, setShipmentLoading] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    control,
    formState: { errors }
  } = useForm<OrderFormData>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      customer_name: '',
      customer_id: '',
      items: [{ product_id: '', product_name: '', quantity: 1, unit_price: 0, amount: 0 }],
      order_date: new Date().toISOString().split('T')[0],
      delivery_date: '',
      shipping_address: '',
      contact_person: '',
      contact_phone: '',
      remarks: '',
      total_amount: 0
    }
  })

  const { fields: orderItems, append: appendOrderItem, remove: removeOrderItem } = useFieldArray({
    control,
    name: 'items'
  })

  const {
    register: registerShipment,
    handleSubmit: handleSubmitShipment,
    reset: resetShipment,
    control: controlShipment,
    formState: { errors: shipmentErrors }
  } = useForm<ShipmentFormData>({
    resolver: zodResolver(shipmentSchema),
    defaultValues: {
      items: [{ product_id: '', product_name: '', quantity: 1, unit: '件' }],
      shipping_method: '',
      tracking_no: '',
      estimated_delivery: '',
      remarks: ''
    }
  })

  const { fields: shipmentItems, append: appendShipmentItem, remove: removeShipmentItem } = useFieldArray({
    control: controlShipment,
    name: 'items'
  })

  const watchOrderItems = watch('items')

  const totalAmount = useMemo(() => {
    return watchOrderItems?.reduce((sum, item) => sum + (item.amount || 0), 0) || 0
  }, [watchOrderItems])

  useEffect(() => {
    setValue('total_amount', totalAmount)
  }, [totalAmount, setValue])

  const fetchOrders = useCallback(async (params?: SalesOrderQueryParams) => {
    setLoading(true)
    try {
      const response = await getSalesOrders(params)
      if (response.success && response.data) {
        setOrders(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取销售订单列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchOverdueOrders = useCallback(async () => {
    try {
      const response = await getOverdueOrders({ page: 1, pageSize: 100 })
      if (response.success && response.data) {
        setOverdueOrders(response.data)
      }
    } catch (error) {
      console.error('获取超时订单失败:', error)
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      const response = await getSalesStats()
      if (response.success && response.data) {
        const data = response.data as {
          total_orders: number
          total_sales: number
          pending_orders: number
          overdue_orders: number
        }
        setStats({
          total_orders: data.total_orders || 0,
          total_sales: data.total_sales || 0,
          pending_orders: data.pending_orders || 0,
          overdue_orders: data.overdue_orders || 0
        })
      }
    } catch (error) {
      console.error('获取销售统计失败:', error)
    }
  }, [])

  const fetchProducts = useCallback(async () => {
    try {
      const response = await getCommonProducts()
      if (response.success && response.data) {
        setProducts(response.data)
      }
    } catch (error) {
      console.error('获取产品列表失败:', error)
    }
  }, [])

  const fetchShipments = useCallback(async (orderId: string) => {
    try {
      const response = await getOrderShipments(orderId)
      if (response.success && response.data) {
        return response.data
      }
      return []
    } catch (error) {
      console.error('获取发货记录失败:', error)
      return []
    }
  }, [])

  useEffect(() => {
    fetchOrders({ page: 1, pageSize: 10 })
    fetchOverdueOrders()
    fetchStats()
    fetchProducts()
  }, [fetchOrders, fetchOverdueOrders, fetchStats, fetchProducts])

  const todayOrders = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    return orders.filter(o => o.order_date === today).length
  }, [orders])

  const handlePageChange = (params: PaginationParams) => {
    fetchOrders({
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
    fetchOrders({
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
    fetchOrders({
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
    fetchOrders({
      page: 1,
      pageSize: 10,
      status: statusFilter || undefined,
      start_date: newDateRange.startDate || undefined,
      end_date: newDateRange.endDate || undefined
    })
  }

  const isOverdue = (order: SalesOrder): boolean => {
    const deliveryDate = new Date(order.delivery_date)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return deliveryDate < today && order.status !== 'delivered' && order.status !== 'cancelled'
  }

  const getShippedQuantity = (order: SalesOrder): number => {
    try {
      const items = JSON.parse(order.items) as OrderItem[]
      return items.reduce((sum, item) => sum + item.quantity, 0)
    } catch {
      return 0
    }
  }

  const getTotalQuantity = (order: SalesOrder): number => {
    try {
      const items = JSON.parse(order.items) as OrderItem[]
      return items.reduce((sum, item) => sum + item.quantity, 0)
    } catch {
      return 0
    }
  }

  const parseOrderItems = (itemsStr: string): OrderItem[] => {
    try {
      return JSON.parse(itemsStr) as OrderItem[]
    } catch {
      return []
    }
  }

  const handleView = async (record: SalesOrder) => {
    setDetailOrder(record)
    setLoadingDetail(true)
    try {
      const [detail, shipments] = await Promise.all([
        getSalesOrder(record.id),
        fetchShipments(record.id)
      ])
      if (detail.success && detail.data) {
        setDetailOrder(detail.data)
        setDetailItems(parseOrderItems(detail.data.items))
      }
      setDetailShipments(shipments)
      setDetailModalOpen(true)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleCreate = () => {
    setEditingOrder(null)
    reset({
      customer_name: '',
      customer_id: '',
      items: [{ product_id: '', product_name: '', quantity: 1, unit_price: 0, amount: 0 }],
      order_date: new Date().toISOString().split('T')[0],
      delivery_date: '',
      shipping_address: '',
      contact_person: '',
      contact_phone: '',
      remarks: '',
      total_amount: 0
    })
    setFormModalOpen(true)
  }

  const handleEdit = async (record: SalesOrder) => {
    setEditingOrder(record)
    try {
      const response = await getSalesOrder(record.id)
      if (response.success && response.data) {
        const items = parseOrderItems(response.data.items)
        reset({
          customer_name: response.data.customer_name,
          customer_id: response.data.customer_id || '',
          items: items.length > 0 ? items : [{ product_id: '', product_name: '', quantity: 1, unit_price: 0, amount: 0 }],
          order_date: response.data.order_date,
          delivery_date: response.data.delivery_date,
          shipping_address: response.data.shipping_address || '',
          contact_person: response.data.contact_person || '',
          contact_phone: response.data.contact_phone || '',
          remarks: response.data.remarks || '',
          total_amount: response.data.total_amount
        })
        setFormModalOpen(true)
      }
    } catch (error) {
      console.error('获取订单详情失败:', error)
    }
  }

  const handleDeleteClick = (record: SalesOrder) => {
    setDeletingOrder(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingOrder) return

    setDeleteLoading(true)
    try {
      const response = await deleteSalesOrder(deletingOrder.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingOrder(null)
        fetchOrders({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
        fetchStats()
        fetchOverdueOrders()
      }
    } catch (error) {
      console.error('删除订单失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleFormSubmit = async (data: OrderFormData) => {
    setFormLoading(true)
    try {
      const orderData = {
        order_no: editingOrder?.order_no || `SO${Date.now()}`,
        customer_name: data.customer_name,
        customer_id: data.customer_id || undefined,
        items: JSON.stringify(data.items),
        total_amount: data.total_amount,
        status: editingOrder?.status || 'pending',
        order_date: data.order_date,
        delivery_date: data.delivery_date,
        shipping_address: data.shipping_address || undefined,
        contact_person: data.contact_person || undefined,
        contact_phone: data.contact_phone || undefined,
        remarks: data.remarks || undefined
      }

      let response
      if (editingOrder) {
        response = await updateSalesOrder(editingOrder.id, orderData)
      } else {
        response = await createSalesOrder(orderData as Omit<SalesOrder, 'id' | 'created_at' | 'updated_at'>)
      }

      if (response.success) {
        setFormModalOpen(false)
        setEditingOrder(null)
        fetchOrders({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
        fetchStats()
        fetchOverdueOrders()
      }
    } catch (error) {
      console.error('保存订单失败:', error)
    } finally {
      setFormLoading(false)
    }
  }

  const handleProductChange = (index: number, productId: string) => {
    const product = products.find(p => p.id === productId)
    if (product) {
      setValue(`items.${index}.product_id`, product.id)
      setValue(`items.${index}.product_name`, product.name)
      setValue(`items.${index}.unit_price`, product.price || 0)
      const quantity = watch(`items.${index}.quantity`) || 1
      setValue(`items.${index}.amount`, (product.price || 0) * quantity)
    }
  }

  const handleQuantityChange = (index: number, quantity: number) => {
    const unitPrice = watch(`items.${index}.unit_price`) || 0
    setValue(`items.${index}.amount`, unitPrice * quantity)
  }

  const handleUnitPriceChange = (index: number, unitPrice: number) => {
    const quantity = watch(`items.${index}.quantity`) || 1
    setValue(`items.${index}.amount`, unitPrice * quantity)
  }

  const handleShipmentClick = async (record: SalesOrder) => {
    setShippingOrder(record)
    const orderItems = parseOrderItems(record.items)
    resetShipment({
      items: orderItems.map(item => ({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit: '件'
      })),
      shipping_method: '',
      tracking_no: '',
      estimated_delivery: '',
      remarks: ''
    })
    setShipmentModalOpen(true)
  }

  const handleShipmentSubmit = async (data: ShipmentFormData) => {
    if (!shippingOrder) return

    setShipmentLoading(true)
    try {
      const shipmentData = {
        shipment_no: `SH${Date.now()}`,
        items: data.items as Array<{ product_id: string; product_name: string; quantity: number; unit: string }>,
        shipping_method: data.shipping_method,
        tracking_no: data.tracking_no || undefined,
        estimated_delivery: data.estimated_delivery || undefined,
        remarks: data.remarks || undefined
      }

      const response = await createShipment(shippingOrder.id, shipmentData)
      if (response.success) {
        setShipmentModalOpen(false)
        setShippingOrder(null)
        fetchOrders({
          page: pagination.page,
          pageSize: pagination.pageSize,
          status: statusFilter || undefined,
          start_date: dateRange.startDate || undefined,
          end_date: dateRange.endDate || undefined
        })
        fetchStats()
      }
    } catch (error) {
      console.error('创建发货单失败:', error)
    } finally {
      setShipmentLoading(false)
    }
  }

  const handleSelectionChange = (keys: string[], records: SalesOrder[]) => {
    setSelectedRowKeys(keys)
    setSelectedRows(records)
  }

  const columns: Column<SalesOrder>[] = [
    {
      key: 'order_no',
      title: '订单编号',
      dataIndex: 'order_no' as keyof SalesOrder,
      sortable: true,
      width: 140,
      render: (value, record) => {
        const overdue = isOverdue(record)
        return (
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-dark-400">{String(value || '-')}</span>
            {overdue && (
              <AlertTriangle className="w-3.5 h-3.5 text-danger-400" />
            )}
          </div>
        )
      }
    },
    {
      key: 'customer_name',
      title: '客户名称',
      dataIndex: 'customer_name' as keyof SalesOrder,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'total_amount',
      title: '订单金额(¥)',
      dataIndex: 'total_amount' as keyof SalesOrder,
      sortable: true,
      width: 130,
      align: 'right',
      render: (value) => {
        const amount = value as number
        return <span className="font-medium">¥{amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      }
    },
    {
      key: 'order_date',
      title: '订单日期',
      dataIndex: 'order_date' as keyof SalesOrder,
      sortable: true,
      width: 110
    },
    {
      key: 'delivery_date',
      title: '交货日期',
      dataIndex: 'delivery_date' as keyof SalesOrder,
      sortable: true,
      width: 110,
      render: (value, record) => {
        const overdue = isOverdue(record)
        return (
          <span className={cn(overdue && 'text-danger-400')}>
            {String(value || '-')}
          </span>
        )
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof SalesOrder,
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
      key: 'quantity',
      title: '已发货/总数量',
      width: 130,
      align: 'center',
      render: (_, record) => {
        const shipped = getShippedQuantity(record)
        const total = getTotalQuantity(record)
        return (
          <span>
            <span className="text-success-400">{shipped}</span>
            <span className="text-dark-500"> / </span>
            <span className="text-dark-300">{total}</span>
          </span>
        )
      }
    }
  ]

  const actions: Action<SalesOrder>[] = [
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
      hidden: (record) => record.status === 'delivered' || record.status === 'cancelled'
    },
    {
      key: 'ship',
      label: '安排发货',
      icon: <Truck className="w-3.5 h-3.5" />,
      onClick: handleShipmentClick,
      hidden: (record) => record.status !== 'ready_to_ship' && record.status !== 'confirmed'
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const handleRowClassName = (record: SalesOrder): string => {
    if (isOverdue(record)) {
      return 'bg-danger-500/10 hover:bg-danger-500/20'
    }
    return ''
  }

  if (loading && orders.length === 0) {
    return <OrderSkeleton />
  }

  return (
    <div className="space-y-4">
      {overdueOrders.length > 0 && (
        <div className="bg-danger-500/10 border border-danger-500/30 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-danger-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-danger-400 font-medium mb-1">超时预警</h3>
              <p className="text-sm text-dark-300">
                当前有 <span className="text-danger-400 font-semibold">{overdueOrders.length}</span> 个订单已超过交货日期但未完成发货，请及时处理。
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleStatusFilter('ready_to_ship')}
              className="text-sm text-danger-400 hover:text-danger-300 transition-colors"
            >
              查看全部
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
            <ShoppingCart className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">今日订单</p>
            <p className="text-2xl font-bold text-dark-100">{todayOrders}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-success-500/20 flex items-center justify-center">
            <DollarSign className="w-6 h-6 text-success-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">销售总额</p>
            <p className="text-2xl font-bold text-dark-100">
              ¥{stats.total_sales.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center">
            <Package className="w-6 h-6 text-warning-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">待发货</p>
            <p className="text-2xl font-bold text-dark-100">{stats.pending_orders}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-danger-500/20 flex items-center justify-center">
            <Clock className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <p className="text-sm text-dark-400">超时预警</p>
            <p className="text-2xl font-bold text-dark-100">{stats.overdue_orders}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark-100">销售订单列表</h1>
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
            className="btn-primary flex items-center gap-2"
            onClick={handleCreate}
          >
            <Plus className="w-4 h-4" />
            新增订单
          </button>
        </div>
      </div>

      <DataTable<SalesOrder>
        columns={columns}
        data={orders}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        selectable
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={handleSelectionChange as (keys: string[], records: SalesOrder[]) => void}
        actions={actions}
        searchable
        searchPlaceholder="搜索订单编号、客户名称..."
        onSearch={handleSearch}
        emptyText="暂无销售订单数据"
        onRowClick={handleView}
        onRowClassName={handleRowClassName}
        stripe
        bordered
        className={cn('overflow-hidden')}
      />

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={() => { setDeleteModalOpen(false); setDeletingOrder(null) }}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除订单 <span className="font-semibold text-primary-400">{deletingOrder?.order_no}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            客户：{deletingOrder?.customer_name}
          </p>
          <p className="text-sm text-dark-400">
            订单金额：¥{deletingOrder?.total_amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-sm text-danger-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={formModalOpen}
        title={editingOrder ? '编辑订单' : '新增订单'}
        onClose={() => { setFormModalOpen(false); setEditingOrder(null) }}
        onConfirm={handleSubmit(handleFormSubmit)}
        confirmText={formLoading ? '保存中...' : '保存'}
        cancelText="取消"
        width="xl"
      >
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
          <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
            <h3 className="text-sm font-medium text-dark-400">客户信息</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="customer_name" className="block text-sm font-medium text-dark-300 mb-1.5">
                  客户名称 <span className="text-danger-400">*</span>
                </label>
                <input
                  id="customer_name"
                  type="text"
                  {...register('customer_name')}
                  className={cn(
                    'input-field',
                    errors.customer_name && 'border-danger-500 focus:ring-danger-500'
                  )}
                  placeholder="请输入客户名称"
                  aria-invalid={errors.customer_name ? 'true' : 'false'}
                />
                {errors.customer_name && (
                  <p className="mt-1 text-sm text-danger-400">{errors.customer_name.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="customer_id" className="block text-sm font-medium text-dark-300 mb-1.5">
                  客户ID
                </label>
                <input
                  id="customer_id"
                  type="text"
                  {...register('customer_id')}
                  className="input-field"
                  placeholder="请输入客户ID（可选）"
                />
              </div>
            </div>
          </div>

          <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-dark-400">订单明细</h3>
              <button
                type="button"
                onClick={() => appendOrderItem({ product_id: '', product_name: '', quantity: 1, unit_price: 0, amount: 0 })}
                className="flex items-center gap-1 text-sm text-primary-400 hover:text-primary-300 transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                添加明细
              </button>
            </div>
            <div className="space-y-3">
              {orderItems.map((item, index) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4">
                    <label className="block text-xs text-dark-400 mb-1">产品名称</label>
                    <select
                      value={item.product_id}
                      onChange={(e) => handleProductChange(index, e.target.value)}
                      className={cn(
                        'select-field text-sm',
                        errors.items?.[index]?.product_id && 'border-danger-500 focus:ring-danger-500'
                      )}
                    >
                      <option value="">请选择产品</option>
                      {products.map(product => (
                        <option key={product.id} value={product.id}>
                          {product.name}（¥{product.price?.toFixed(2) || '0.00'}）
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-dark-400 mb-1">数量</label>
                    <input
                      type="number"
                      min="1"
                      {...register(`items.${index}.quantity` as const, { valueAsNumber: true })}
                      onChange={(e) => handleQuantityChange(index, Number(e.target.value))}
                      className={cn(
                        'input-field text-sm',
                        errors.items?.[index]?.quantity && 'border-danger-500 focus:ring-danger-500'
                      )}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-dark-400 mb-1">单价</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      {...register(`items.${index}.unit_price` as const, { valueAsNumber: true })}
                      onChange={(e) => handleUnitPriceChange(index, Number(e.target.value))}
                      className={cn(
                        'input-field text-sm',
                        errors.items?.[index]?.unit_price && 'border-danger-500 focus:ring-danger-500'
                      )}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-dark-400 mb-1">金额</label>
                    <input
                      type="text"
                      value={`¥${item.amount.toFixed(2)}`}
                      readOnly
                      className="input-field text-sm bg-dark-800/50"
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    {orderItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeOrderItem(index)}
                        className="p-2 text-danger-400 hover:text-danger-300 hover:bg-danger-500/20 rounded-lg transition-colors"
                        aria-label="删除"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {errors.items && !Array.isArray(errors.items) && (
              <p className="text-sm text-danger-400">{errors.items.message}</p>
            )}
            <div className="flex justify-end pt-2 border-t border-dark-700">
              <div className="flex items-center gap-2">
                <span className="text-dark-400">订单总额：</span>
                <span className="text-xl font-bold text-success-400">
                  ¥{totalAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
            <h3 className="text-sm font-medium text-dark-400">订单信息</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="order_date" className="block text-sm font-medium text-dark-300 mb-1.5">
                  订单日期 <span className="text-danger-400">*</span>
                </label>
                <input
                  id="order_date"
                  type="date"
                  {...register('order_date')}
                  className={cn(
                    'input-field',
                    errors.order_date && 'border-danger-500 focus:ring-danger-500'
                  )}
                  aria-invalid={errors.order_date ? 'true' : 'false'}
                />
                {errors.order_date && (
                  <p className="mt-1 text-sm text-danger-400">{errors.order_date.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="delivery_date" className="block text-sm font-medium text-dark-300 mb-1.5">
                  交货日期 <span className="text-danger-400">*</span>
                </label>
                <input
                  id="delivery_date"
                  type="date"
                  {...register('delivery_date')}
                  className={cn(
                    'input-field',
                    errors.delivery_date && 'border-danger-500 focus:ring-danger-500'
                  )}
                  aria-invalid={errors.delivery_date ? 'true' : 'false'}
                />
                {errors.delivery_date && (
                  <p className="mt-1 text-sm text-danger-400">{errors.delivery_date.message}</p>
                )}
              </div>
              <div className="col-span-2">
                <label htmlFor="shipping_address" className="block text-sm font-medium text-dark-300 mb-1.5">
                  收货地址
                </label>
                <input
                  id="shipping_address"
                  type="text"
                  {...register('shipping_address')}
                  className="input-field"
                  placeholder="请输入收货地址"
                />
              </div>
              <div>
                <label htmlFor="contact_person" className="block text-sm font-medium text-dark-300 mb-1.5">
                  联系人
                </label>
                <input
                  id="contact_person"
                  type="text"
                  {...register('contact_person')}
                  className="input-field"
                  placeholder="请输入联系人姓名"
                />
              </div>
              <div>
                <label htmlFor="contact_phone" className="block text-sm font-medium text-dark-300 mb-1.5">
                  联系电话
                </label>
                <input
                  id="contact_phone"
                  type="text"
                  {...register('contact_phone')}
                  className="input-field"
                  placeholder="请输入联系电话"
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
                  className="input-field resize-none"
                  placeholder="请输入备注信息"
                />
              </div>
            </div>
          </div>
        </form>
        {formLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="订单详情"
        onClose={() => { setDetailModalOpen(false); setDetailOrder(null); setDetailShipments([]); setDetailItems([]) }}
        showConfirm={false}
        width="xl"
      >
        {loadingDetail ? (
          <Loading text="加载中..." />
        ) : detailOrder ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">基本信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">订单编号</span>
                    <span className="font-mono text-dark-200">{detailOrder.order_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">客户名称</span>
                    <span className="text-dark-200">{detailOrder.customer_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">客户ID</span>
                    <span className="text-dark-200">{detailOrder.customer_id || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">订单日期</span>
                    <span className="text-dark-200">{detailOrder.order_date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">交货日期</span>
                    <span className={cn(isOverdue(detailOrder) && 'text-danger-400')}>
                      {detailOrder.delivery_date}
                      {isOverdue(detailOrder) && '（已超时）'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">状态</span>
                    <StatusBadge
                      type={statusMap[detailOrder.status]?.type || 'info'}
                      text={statusMap[detailOrder.status]?.text || detailOrder.status}
                      dot
                    />
                  </div>
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-medium text-dark-400">配送信息</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-dark-400">订单金额</span>
                    <span className="text-success-400 font-medium">
                      ¥{detailOrder.total_amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">收货地址</span>
                    <span className="text-dark-200 text-right max-w-[200px] truncate">
                      {detailOrder.shipping_address || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">联系人</span>
                    <span className="text-dark-200">{detailOrder.contact_person || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">联系电话</span>
                    <span className="text-dark-200">{detailOrder.contact_phone || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">创建时间</span>
                    <span className="text-dark-200 text-sm">{detailOrder.created_at}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dark-400">更新时间</span>
                    <span className="text-dark-200 text-sm">{detailOrder.updated_at}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">订单明细</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-dark-700">
                      <th className="text-left py-2 px-3 text-xs font-medium text-dark-400">产品名称</th>
                      <th className="text-right py-2 px-3 text-xs font-medium text-dark-400">数量</th>
                      <th className="text-right py-2 px-3 text-xs font-medium text-dark-400">单价</th>
                      <th className="text-right py-2 px-3 text-xs font-medium text-dark-400">金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailItems.map((item, index) => (
                      <tr key={index} className="border-b border-dark-700/50">
                        <td className="py-2 px-3 text-dark-200">{item.product_name}</td>
                        <td className="py-2 px-3 text-right text-dark-200">{item.quantity}</td>
                        <td className="py-2 px-3 text-right text-dark-200">
                          ¥{item.unit_price.toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-right text-dark-200">
                          ¥{item.amount.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={3} className="py-3 px-3 text-right text-dark-400 font-medium">
                        合计：
                      </td>
                      <td className="py-3 px-3 text-right text-success-400 font-bold">
                        ¥{detailItems.reduce((sum, item) => sum + item.amount, 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-dark-800/50 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-dark-400">发货记录</h3>
              {detailShipments.length === 0 ? (
                <p className="text-dark-500 text-center py-4">暂无发货记录</p>
              ) : (
                <div className="space-y-3">
                  {detailShipments.map(shipment => (
                    <div key={shipment.id} className="bg-dark-800/30 rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-primary-400" />
                          <span className="font-medium text-dark-200">{shipment.shipment_no}</span>
                        </div>
                        <StatusBadge
                          type={shipment.status === 'delivered' ? 'success' : shipment.status === 'shipped' ? 'active' : 'pending'}
                          text={shipment.status === 'delivered' ? '已送达' : shipment.status === 'shipped' ? '运输中' : '待发货'}
                          dot
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-dark-400">物流方式</span>
                          <span className="text-dark-200">{shipment.shipping_method || '-'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">运单号</span>
                          <span className="text-dark-200 font-mono">{shipment.tracking_no || '-'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">发货数量</span>
                          <span className="text-dark-200">{shipment.total_quantity} 件</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-dark-400">预计送达</span>
                          <span className="text-dark-200">{shipment.estimated_delivery_date || '-'}</span>
                        </div>
                      </div>
                      <div className="text-xs text-dark-500">
                        发货时间：{shipment.created_at}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailOrder.remarks && (
              <div className="bg-dark-800/50 rounded-lg p-4">
                <h3 className="text-sm font-medium text-dark-400 mb-2">备注</h3>
                <p className="text-dark-200">{detailOrder.remarks}</p>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={shipmentModalOpen}
        title="安排发货"
        onClose={() => { setShipmentModalOpen(false); setShippingOrder(null) }}
        onConfirm={handleSubmitShipment(handleShipmentSubmit)}
        confirmText={shipmentLoading ? '提交中...' : '确认发货'}
        cancelText="取消"
        width="lg"
      >
        <form onSubmit={handleSubmitShipment(handleShipmentSubmit)} className="space-y-4">
          {shippingOrder && (
            <div className="bg-dark-800/50 rounded-lg p-4 space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">订单编号</span>
                  <span className="font-mono text-dark-200">{shippingOrder.order_no}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">客户名称</span>
                  <span className="text-dark-200">{shippingOrder.customer_name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">收货地址</span>
                  <span className="text-dark-200 text-right max-w-[200px] truncate">
                    {shippingOrder.shipping_address || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-dark-400">联系电话</span>
                  <span className="text-dark-200">{shippingOrder.contact_phone || '-'}</span>
                </div>
              </div>
            </div>
          )}

          <div className="bg-dark-800/50 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-dark-400">发货产品</h3>
              <button
                type="button"
                onClick={() => appendShipmentItem({ product_id: '', product_name: '', quantity: 1, unit: '件' })}
                className="flex items-center gap-1 text-sm text-primary-400 hover:text-primary-300 transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                添加产品
              </button>
            </div>
            <div className="space-y-2">
              {shipmentItems.map((item, index) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-5">
                    <label className="block text-xs text-dark-400 mb-1">产品名称</label>
                    <input
                      type="text"
                      {...registerShipment(`items.${index}.product_name` as const)}
                      className={cn(
                        'input-field text-sm',
                        shipmentErrors.items?.[index]?.product_name && 'border-danger-500 focus:ring-danger-500'
                      )}
                      placeholder="请输入产品名称"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-dark-400 mb-1">数量</label>
                    <input
                      type="number"
                      min="1"
                      {...registerShipment(`items.${index}.quantity` as const, { valueAsNumber: true })}
                      className={cn(
                        'input-field text-sm',
                        shipmentErrors.items?.[index]?.quantity && 'border-danger-500 focus:ring-danger-500'
                      )}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-dark-400 mb-1">单位</label>
                    <input
                      type="text"
                      {...registerShipment(`items.${index}.unit` as const)}
                      className="input-field text-sm"
                      placeholder="件"
                    />
                  </div>
                  <div className="col-span-3 flex justify-end">
                    {shipmentItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeShipmentItem(index)}
                        className="p-2 text-danger-400 hover:text-danger-300 hover:bg-danger-500/20 rounded-lg transition-colors"
                        aria-label="删除"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {shipmentErrors.items && !Array.isArray(shipmentErrors.items) && (
              <p className="text-sm text-danger-400">{shipmentErrors.items.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="shipping_method" className="block text-sm font-medium text-dark-300 mb-1.5">
                物流方式 <span className="text-danger-400">*</span>
              </label>
              <select
                id="shipping_method"
                {...registerShipment('shipping_method')}
                className={cn(
                  'select-field',
                  shipmentErrors.shipping_method && 'border-danger-500 focus:ring-danger-500'
                )}
                aria-invalid={shipmentErrors.shipping_method ? 'true' : 'false'}
              >
                <option value="">请选择物流方式</option>
                {shippingMethodOptions.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {shipmentErrors.shipping_method && (
                <p className="mt-1 text-sm text-danger-400">{shipmentErrors.shipping_method.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="tracking_no" className="block text-sm font-medium text-dark-300 mb-1.5">
                运单号
              </label>
              <input
                id="tracking_no"
                type="text"
                {...registerShipment('tracking_no')}
                className="input-field"
                placeholder="请输入运单号"
              />
            </div>
            <div>
              <label htmlFor="estimated_delivery" className="block text-sm font-medium text-dark-300 mb-1.5">
                预计送达
              </label>
              <input
                id="estimated_delivery"
                type="date"
                {...registerShipment('estimated_delivery')}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-1.5">
                发货总数
              </label>
              <div className="input-field bg-dark-800/50 flex items-center">
                <span className="text-dark-200">
                  {shipmentItems.reduce((sum, item) => sum + item.quantity, 0)} 件
                </span>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="shipment_remarks" className="block text-sm font-medium text-dark-300 mb-1.5">
              备注
            </label>
            <textarea
              id="shipment_remarks"
              rows={2}
              {...registerShipment('remarks')}
              className="input-field resize-none"
              placeholder="请输入备注信息"
            />
          </div>
        </form>
        {shipmentLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
