import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  useParams,
  useNavigate,
} from 'react-router-dom'
import {
  Edit,
  Trash2,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Calendar,
  User,
  MapPin,
  Phone,
  Package,
  FileText,
  Truck,
  Factory,
  Clock,
  Plus,
  DollarSign,
  Hash,
  FileCheck,
  AlertCircle,
  ShoppingCart,
  Send,
  Play,
  ListChecks,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import Breadcrumb from '../../components/Breadcrumb'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getSalesOrder,
  getOrderShipments,
  updateSalesOrder,
  createShipment,
  getProductionSchedules,
} from '../../services/api'
import type { SalesOrder, Shipment, ProductionSchedule } from '../../types'

interface OrderItem {
  product_id: string
  product_name: string
  quantity: number
  unit: string
  unit_price: number
  amount: number
}

interface ShipmentItem {
  product_id: string
  product_name: string
  quantity: number
  unit: string
}

function OrderDetailSkeleton(): JSX.Element {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-4 w-48 bg-dark-700 rounded" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-24 bg-dark-700 rounded-lg" />
          <div className="h-10 w-24 bg-dark-700 rounded-lg" />
          <div className="h-10 w-32 bg-dark-700 rounded-lg" />
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-4 w-16 bg-dark-700 rounded" />
              <div className="h-5 w-32 bg-dark-700 rounded" />
            </div>
          ))}
        </div>
      </div>

      <div className="h-10 w-[600px] bg-dark-700 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="glass-card p-6">
            <div className="h-64 bg-dark-700 rounded-lg" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex justify-between">
                  <div className="h-4 w-20 bg-dark-700 rounded" />
                  <div className="h-4 w-16 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function OrderInfoTab({ order }: { order: SalesOrder }): JSX.Element {
  const infoItems = [
    {
      label: '客户名称',
      value: order.customer_name,
      icon: <User className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '订单日期',
      value: order.order_date,
      icon: <Calendar className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '交货日期',
      value: order.delivery_date,
      icon: <Calendar className="w-4 h-4 text-warning-400" />,
    },
    {
      label: '联系人',
      value: order.contact_person || '--',
      icon: <User className="w-4 h-4 text-success-400" />,
    },
    {
      label: '联系电话',
      value: order.contact_phone || '--',
      icon: <Phone className="w-4 h-4 text-danger-400" />,
    },
    {
      label: '收货地址',
      value: order.shipping_address || '--',
      icon: <MapPin className="w-4 h-4 text-primary-400" />,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileText className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">订单信息</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {infoItems.map((item, index) => (
            <div key={index} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
                {item.icon}
              </div>
              <div>
                <p className="text-sm text-dark-400">{item.label}</p>
                <p className="text-base font-medium mt-0.5">{item.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {order.remarks && (
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-warning-400" />
            <h3 className="text-lg font-semibold">备注信息</h3>
          </div>
          <p className="text-dark-300">{order.remarks}</p>
        </div>
      )}
    </div>
  )
}

function OrderItemsTab({ order }: { order: SalesOrder }): JSX.Element {
  const items = useMemo((): OrderItem[] => {
    if (order.items) {
      try {
        return JSON.parse(order.items)
      } catch {
        return []
      }
    }
    return []
  }, [order.items])

  const totalAmount = useMemo(() => {
    return items.reduce((sum, item) => sum + item.amount, 0)
  }, [items])

  if (items.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <ShoppingCart className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">订单明细</h3>
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <ShoppingCart className="w-12 h-12 mb-2" />
          <span>暂无订单明细数据</span>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-secondary-400" />
            <h3 className="text-lg font-semibold">订单明细</h3>
          </div>
          <span className="text-sm text-dark-400">
            共 {items.length} 项商品
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-dark-700">
                <th className="text-left py-3 px-4 text-sm font-medium text-dark-400">产品名称</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">数量</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">单位</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">单价</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">金额</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={index} className="border-b border-dark-800 hover:bg-dark-800/50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-primary-400" />
                      <span className="font-medium">{item.product_name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    {item.quantity}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {item.unit}
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    ¥{item.unit_price.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-medium text-primary-400">
                    ¥{item.amount.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-dark-800/50">
                <td colSpan={4} className="py-3 px-4 text-right font-medium">
                  订单总金额：
                </td>
                <td className="py-3 px-4 text-center font-mono font-bold text-lg text-primary-400">
                  ¥{totalAmount.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}

function ShipmentsTab({ 
  shipments, 
  onCreateShipment 
}: { 
  shipments: Shipment[]
  onCreateShipment: () => void
}): JSX.Element {
  const getShipmentStatusType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'inactive' => {
    switch (status) {
      case 'pending':
        return 'pending'
      case 'shipped':
        return 'info'
      case 'in_transit':
        return 'warning'
      case 'delivered':
        return 'success'
      case 'cancelled':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getShipmentStatusText = (status: string): string => {
    switch (status) {
      case 'pending':
        return '待发货'
      case 'shipped':
        return '已发货'
      case 'in_transit':
        return '运输中'
      case 'delivered':
        return '已签收'
      case 'cancelled':
        return '已取消'
      default:
        return status
    }
  }

  const getShipmentItems = (items: string): ShipmentItem[] => {
    try {
      return JSON.parse(items)
    } catch {
      return []
    }
  }

  if (shipments.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex justify-end">
          <button
            onClick={onCreateShipment}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>创建发货单</span>
          </button>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Truck className="w-5 h-5 text-secondary-400" />
            <h3 className="text-lg font-semibold">发货记录</h3>
          </div>
          <div className="h-48 flex flex-col items-center justify-center text-dark-400">
            <Truck className="w-12 h-12 mb-2" />
            <span>暂无发货记录</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={onCreateShipment}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>创建发货单</span>
        </button>
      </div>
      
      {shipments.map((shipment, index) => {
        const items = getShipmentItems(shipment.items)
        return (
          <div key={shipment.id} className="glass-card p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
                  <Truck className="w-5 h-5 text-primary-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-lg">{shipment.shipment_no}</h4>
                    <StatusBadge
                      type={getShipmentStatusType(shipment.status)}
                      text={getShipmentStatusText(shipment.status)}
                      size="sm"
                    />
                    {shipment.is_overdue === 1 && (
                      <StatusBadge type="danger" text="已超时" size="sm" />
                    )}
                  </div>
                  <p className="text-sm text-dark-400 mt-1">
                    关联订单：{shipment.order_no}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div className="flex items-start gap-2">
                <Package className="w-4 h-4 text-primary-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-dark-400">发货数量</p>
                  <p className="font-medium">{shipment.total_quantity} 件</p>
                </div>
              </div>
              {shipment.shipping_method && (
                <div className="flex items-start gap-2">
                  <Truck className="w-4 h-4 text-secondary-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-dark-400">配送方式</p>
                    <p className="font-medium">{shipment.shipping_method}</p>
                  </div>
                </div>
              )}
              {shipment.tracking_no && (
                <div className="flex items-start gap-2">
                  <Hash className="w-4 h-4 text-warning-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-dark-400">物流单号</p>
                    <p className="font-medium font-mono">{shipment.tracking_no}</p>
                  </div>
                </div>
              )}
              {shipment.estimated_delivery_date && (
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-success-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-dark-400">预计送达</p>
                    <p className="font-medium">{shipment.estimated_delivery_date}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-dark-700 pt-4">
              <h5 className="text-sm font-medium text-dark-300 mb-3">发货明细</h5>
              <div className="space-y-2">
                {items.map((item, itemIndex) => (
                  <div key={itemIndex} className="flex items-center justify-between text-sm bg-dark-800/50 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-primary-400" />
                      <span>{item.product_name}</span>
                    </div>
                    <span className="font-mono">{item.quantity} {item.unit}</span>
                  </div>
                ))}
              </div>
            </div>

            {(shipment.driver_name || shipment.driver_phone || shipment.shipping_time) && (
              <div className="border-t border-dark-700 pt-4 mt-4">
                <h5 className="text-sm font-medium text-dark-300 mb-3">物流信息</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {shipment.driver_name && (
                    <div className="flex items-start gap-2">
                      <User className="w-4 h-4 text-primary-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-dark-400">司机姓名</p>
                        <p className="font-medium">{shipment.driver_name}</p>
                      </div>
                    </div>
                  )}
                  {shipment.driver_phone && (
                    <div className="flex items-start gap-2">
                      <Phone className="w-4 h-4 text-success-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-dark-400">联系电话</p>
                        <p className="font-medium">{shipment.driver_phone}</p>
                      </div>
                    </div>
                  )}
                  {shipment.shipping_time && (
                    <div className="flex items-start gap-2">
                      <Clock className="w-4 h-4 text-warning-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-dark-400">发货时间</p>
                        <p className="font-medium">{shipment.shipping_time}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {shipment.actual_delivery_date && (
              <div className="border-t border-dark-700 pt-4 mt-4">
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-success-400" />
                  <span className="text-dark-400">实际签收时间：</span>
                  <span className="font-medium">{shipment.actual_delivery_date}</span>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function ProductionProgressTab({ orderId }: { orderId: string }): JSX.Element {
  const [schedules, setSchedules] = useState<ProductionSchedule[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchSchedules = async () => {
      try {
        const res = await getProductionSchedules({ order_id: orderId })
        if (res.success && res.data) {
          setSchedules(res.data)
        }
      } catch {
        // ignore
      } finally {
        setLoading(false)
      }
    }
    fetchSchedules()
  }, [orderId])

  const getScheduleStatusType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'inactive' => {
    switch (status) {
      case 'pending':
        return 'pending'
      case 'approved':
        return 'info'
      case 'in_production':
        return 'success'
      case 'completed':
        return 'success'
      case 'rejected':
        return 'danger'
      case 'cancelled':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getScheduleStatusText = (status: string): string => {
    switch (status) {
      case 'pending':
        return '待审批'
      case 'approved':
        return '已审批'
      case 'in_production':
        return '生产中'
      case 'completed':
        return '已完成'
      case 'rejected':
        return '已拒绝'
      case 'cancelled':
        return '已取消'
      default:
        return status
    }
  }

  const getProgress = (schedule: ProductionSchedule): number => {
    if (schedule.status === 'completed') return 100
    if (schedule.status === 'in_production' && schedule.planned_start_date && schedule.planned_end_date) {
      const now = Date.now()
      const start = new Date(schedule.planned_start_date).getTime()
      const end = new Date(schedule.planned_end_date).getTime()
      const total = end - start
      const elapsed = now - start
      return total > 0 ? Math.min(100, Math.max(0, (elapsed / total) * 100)) : 50
    }
    return 0
  }

  if (loading) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Factory className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">生产进度</h3>
        </div>
        <Loading text="加载生产进度中..." size="sm" />
      </div>
    )
  }

  if (schedules.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Factory className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">生产进度</h3>
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <Factory className="w-12 h-12 mb-2" />
          <span>暂无关联的生产排产</span>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {schedules.map((schedule) => {
        const progress = getProgress(schedule)
        return (
          <div key={schedule.id} className="glass-card p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
                  <Factory className="w-5 h-5 text-primary-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-lg">{schedule.product_name}</h4>
                    <StatusBadge
                      type={getScheduleStatusType(schedule.status)}
                      text={getScheduleStatusText(schedule.status)}
                      size="sm"
                    />
                  </div>
                  <p className="text-sm text-dark-400 mt-1">
                    批次号：{schedule.batch_no}
                  </p>
                </div>
              </div>
              <span className="text-2xl font-bold text-primary-400">
                {progress.toFixed(0)}%
              </span>
            </div>

            <div className="relative mb-4">
              <div className="h-3 bg-dark-700 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    progress >= 100 ? 'bg-success-500' : 
                    progress >= 50 ? 'bg-primary-500' : 'bg-warning-500'
                  )}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex items-start gap-2">
                <ListChecks className="w-4 h-4 text-primary-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-dark-400">生产数量</p>
                  <p className="font-medium">{schedule.quantity} {schedule.unit}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-secondary-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-dark-400">计划开始</p>
                  <p className="font-medium">{schedule.planned_start_date || '--'}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-warning-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-dark-400">计划完成</p>
                  <p className="font-medium">{schedule.planned_end_date || '--'}</p>
                </div>
              </div>
            </div>

            {(schedule.actual_start_date || schedule.actual_end_date) && (
              <div className="border-t border-dark-700 pt-4 mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                {schedule.actual_start_date && (
                  <div className="flex items-start gap-2">
                    <Play className="w-4 h-4 text-success-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-dark-400">实际开始</p>
                      <p className="font-medium">{schedule.actual_start_date}</p>
                    </div>
                  </div>
                )}
                {schedule.actual_end_date && (
                  <div className="flex items-start gap-2">
                    <CheckCircle className="w-4 h-4 text-primary-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-dark-400">实际完成</p>
                      <p className="font-medium">{schedule.actual_end_date}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function CreateShipmentModal({
  open,
  onClose,
  order,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  order: SalesOrder
  onSuccess: () => void
}): JSX.Element {
  const orderItems = useMemo((): OrderItem[] => {
    if (order.items) {
      try {
        return JSON.parse(order.items)
      } catch {
        return []
      }
    }
    return []
  }, [order.items])

  const [shipmentNo, setShipmentNo] = useState(`FH${Date.now()}`)
  const [shippingMethod, setShippingMethod] = useState('')
  const [trackingNo, setTrackingNo] = useState('')
  const [estimatedDelivery, setEstimatedDelivery] = useState('')
  const [selectedItems, setSelectedItems] = useState<Array<{
    product_id: string
    product_name: string
    quantity: number
    unit: string
  }>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setSelectedItems(orderItems.map(item => ({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit: item.unit,
      })))
    }
  }, [open, orderItems])

  const handleQuantityChange = (index: number, quantity: number) => {
    setSelectedItems(prev => prev.map((item, i) =>
      i === index ? { ...item, quantity: Math.max(0, quantity) } : item
    ))
  }

  const handleSubmit = async () => {
    if (selectedItems.every(item => item.quantity === 0)) {
      setError('请至少选择一个商品')
      return
    }
    if (!shippingMethod) {
      setError('请填写配送方式')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const res = await createShipment(order.id, {
        shipment_no: shipmentNo,
        items: selectedItems.filter(item => item.quantity > 0),
        shipping_method: shippingMethod,
        tracking_no: trackingNo || undefined,
        estimated_delivery: estimatedDelivery || undefined,
      })

      if (res.success) {
        onSuccess()
        onClose()
      } else {
        setError(res.error || '创建发货单失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建发货单失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      title="创建发货单"
      onClose={onClose}
      onConfirm={handleSubmit}
      confirmText={loading ? '创建中...' : '确认创建'}
      cancelText="取消"
      width="lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              发货单号
            </label>
            <input
              type="text"
              value={shipmentNo}
              onChange={(e) => setShipmentNo(e.target.value)}
              className="w-full px-3 py-2 bg-dark-800 border border-dark-700 rounded-lg text-white focus:outline-none focus:border-primary-500 transition-colors"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              配送方式 <span className="text-danger-400">*</span>
            </label>
            <input
              type="text"
              value={shippingMethod}
              onChange={(e) => setShippingMethod(e.target.value)}
              placeholder="如：顺丰快递、自有配送等"
              className="w-full px-3 py-2 bg-dark-800 border border-dark-700 rounded-lg text-white focus:outline-none focus:border-primary-500 transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              物流单号
            </label>
            <input
              type="text"
              value={trackingNo}
              onChange={(e) => setTrackingNo(e.target.value)}
              placeholder="可选"
              className="w-full px-3 py-2 bg-dark-800 border border-dark-700 rounded-lg text-white focus:outline-none focus:border-primary-500 transition-colors"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              预计送达日期
            </label>
            <input
              type="date"
              value={estimatedDelivery}
              onChange={(e) => setEstimatedDelivery(e.target.value)}
              className="w-full px-3 py-2 bg-dark-800 border border-dark-700 rounded-lg text-white focus:outline-none focus:border-primary-500 transition-colors"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-dark-300 mb-2">
            发货明细
          </label>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {orderItems.map((item, index) => (
              <div key={index} className="flex items-center justify-between bg-dark-800/50 rounded-lg px-3 py-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary-400" />
                  <span>{item.product_name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-dark-400 text-sm">可发：{item.quantity} {item.unit}</span>
                  <input
                    type="number"
                    min="0"
                    max={item.quantity}
                    value={selectedItems[index]?.quantity || 0}
                    onChange={(e) => handleQuantityChange(index, parseInt(e.target.value) || 0)}
                    className="w-20 px-2 py-1 bg-dark-800 border border-dark-700 rounded text-center text-white focus:outline-none focus:border-primary-500"
                  />
                  <span className="text-dark-400 text-sm">{item.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-danger-400 text-sm bg-danger-500/10 px-3 py-2 rounded-lg">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  )
}

export default function OrderDetail(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [order, setOrder] = useState<SalesOrder | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [activeTab, setActiveTab] = useState<'info' | 'items' | 'shipments' | 'production'>('info')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showCreateShipment, setShowCreateShipment] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const fetchData = useCallback(async (orderId: string): Promise<void> => {
    setLoading(true)
    setError(null)

    try {
      const [orderRes, shipmentsRes] = await Promise.all([
        getSalesOrder(orderId),
        getOrderShipments(orderId),
      ])

      if (orderRes.success && orderRes.data) {
        setOrder(orderRes.data)
      } else {
        setError(orderRes.error || '获取订单详情失败')
      }

      if (shipmentsRes.success && shipmentsRes.data) {
        setShipments(shipmentsRes.data)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载数据失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (id) {
      fetchData(id)
    }
  }, [id, fetchData])

  const isOverdue = useMemo(() => {
    if (!order) return false
    const deliveryDate = new Date(order.delivery_date).getTime()
    const now = Date.now()
    return now > deliveryDate && !['delivered', 'completed', 'cancelled'].includes(order.status)
  }, [order])

  const getStatusBadgeType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'inactive' => {
    switch (status) {
      case 'pending':
        return 'pending'
      case 'confirmed':
        return 'info'
      case 'in_production':
        return 'success'
      case 'shipped':
        return 'warning'
      case 'delivered':
        return 'success'
      case 'completed':
        return 'success'
      case 'cancelled':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'pending':
        return '待确认'
      case 'confirmed':
        return '已确认'
      case 'in_production':
        return '生产中'
      case 'shipped':
        return '已发货'
      case 'delivered':
        return '已送达'
      case 'completed':
        return '已完成'
      case 'cancelled':
        return '已取消'
      default:
        return status
    }
  }

  const canConfirm = order && order.status === 'pending'
  const canEdit = order && ['pending', 'confirmed'].includes(order.status)
  const canDelete = order && ['pending', 'confirmed'].includes(order.status)
  const canArrangeProduction = order && order.status === 'confirmed'
  const canArrangeShipment = order && ['confirmed', 'in_production'].includes(order.status)

  const handleEdit = useCallback((): void => {
    if (id) {
      navigate(`/sales/orders/new?id=${id}`)
    }
  }, [id, navigate])

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await updateSalesOrder(id, { status: 'cancelled' })
      if (res.success) {
        navigate('/sales/orders')
      } else {
        setError(res.error || '取消订单失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '取消订单失败')
    } finally {
      setActionLoading(false)
      setShowDeleteConfirm(false)
    }
  }, [id, navigate])

  const handleConfirm = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await updateSalesOrder(id, { status: 'confirmed' })
      if (res.success && res.data) {
        setOrder(res.data)
      } else {
        setError(res.error || '确认订单失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '确认订单失败')
    } finally {
      setActionLoading(false)
    }
  }, [id])

  const handleArrangeProduction = useCallback((): void => {
    if (id) {
      navigate(`/production/schedules/new?order_id=${id}`)
    }
  }, [id, navigate])

  const handleBack = useCallback((): void => {
    navigate('/sales/orders')
  }, [navigate])

  const handleShipmentCreated = useCallback((): void => {
    if (id) {
      fetchData(id)
    }
  }, [id, fetchData])

  const tabs = [
    { key: 'info' as const, label: '订单信息', icon: <FileText className="w-4 h-4" /> },
    { key: 'items' as const, label: '订单明细', icon: <ShoppingCart className="w-4 h-4" /> },
    { key: 'shipments' as const, label: '发货记录', icon: <Truck className="w-4 h-4" />, count: shipments.length },
    { key: 'production' as const, label: '生产进度', icon: <Factory className="w-4 h-4" /> },
  ]

  if (loading) {
    return (
      <div className="h-full p-6 overflow-auto">
        <Breadcrumb className="mb-6" />
        <OrderDetailSkeleton />
      </div>
    )
  }

  if (error && !order) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <AlertTriangle className="w-16 h-16 text-danger-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">加载失败</h2>
        <p className="text-dark-400 mb-4">{error}</p>
        <button
          onClick={() => id && fetchData(id)}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          重新加载
        </button>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <FileCheck className="w-16 h-16 text-dark-500 mb-4" />
        <h2 className="text-xl font-semibold mb-2">订单不存在</h2>
        <button
          onClick={handleBack}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          返回列表
        </button>
      </div>
    )
  }

  return (
    <div className="h-full p-6 overflow-auto">
      <Breadcrumb className="mb-6" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <button
            onClick={handleBack}
            className="flex items-center gap-1 text-sm text-dark-400 hover:text-primary-400 transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回列表</span>
          </button>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold">订单详情</h1>
            <StatusBadge
              type={getStatusBadgeType(order.status)}
              text={getStatusText(order.status)}
              size="md"
            />
            {isOverdue && (
              <StatusBadge type="danger" text="已超时" size="md" />
            )}
          </div>
          <p className="text-dark-400 mt-1">订单编号：{order.order_no}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回列表</span>
          </button>
          {canEdit && (
            <button
              onClick={handleEdit}
              className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
            >
              <Edit className="w-4 h-4" />
              <span>编辑</span>
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-danger-600/20 hover:bg-danger-600/30 text-danger-400 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>取消订单</span>
            </button>
          )}
          {canConfirm && (
            <button
              onClick={handleConfirm}
              disabled={actionLoading}
              className="flex items-center gap-2 px-4 py-2 bg-success-600 hover:bg-success-500 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              <CheckCircle className="w-4 h-4" />
              <span>确认订单</span>
            </button>
          )}
          {canArrangeProduction && (
            <button
              onClick={handleArrangeProduction}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
            >
              <Factory className="w-4 h-4" />
              <span>安排生产</span>
            </button>
          )}
          {canArrangeShipment && (
            <button
              onClick={() => setShowCreateShipment(true)}
              className="flex items-center gap-2 px-4 py-2 bg-warning-600 hover:bg-warning-500 text-white rounded-lg transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>安排发货</span>
            </button>
          )}
        </div>
      </div>

      {isOverdue && (
        <div className="mb-6 bg-danger-500/10 border border-danger-500/30 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 text-danger-400 flex-shrink-0" />
          <div>
            <h4 className="font-semibold text-danger-400">订单已超时</h4>
            <p className="text-sm text-dark-300 mt-1">
              该订单原定交货日期为 {order.delivery_date}，现已超过交货日期，请尽快处理。
            </p>
          </div>
        </div>
      )}

      <div className="glass-card p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Hash className="w-4 h-4 text-primary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">订单编号</p>
              <p className="text-base font-medium mt-0.5 font-mono">{order.order_no}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4 text-secondary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">客户名称</p>
              <p className="text-base font-medium mt-0.5">{order.customer_name}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <DollarSign className="w-4 h-4 text-success-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">订单金额</p>
              <p className="text-base font-medium mt-0.5 font-mono text-primary-400">¥{order.total_amount.toFixed(2)}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Clock className={cn('w-4 h-4', isOverdue ? 'text-danger-400' : 'text-warning-400')} />
            </div>
            <div>
              <p className="text-sm text-dark-400">当前状态</p>
              <p className="text-base mt-0.5">
                <StatusBadge
                  type={getStatusBadgeType(order.status)}
                  text={getStatusText(order.status)}
                  size="sm"
                />
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-4 h-4 text-secondary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">订单日期</p>
              <p className="text-base font-medium mt-0.5">{order.order_date}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Calendar className={cn('w-4 h-4', isOverdue ? 'text-danger-400' : 'text-warning-400')} />
            </div>
            <div>
              <p className="text-sm text-dark-400">交货日期</p>
              <p className={cn('text-base font-medium mt-0.5', isOverdue && 'text-danger-400')}>{order.delivery_date}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Package className="w-4 h-4 text-primary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">发货次数</p>
              <p className="text-base font-medium mt-0.5">{shipments.length} 次</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Truck className="w-4 h-4 text-success-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">已发货数量</p>
              <p className="text-base font-medium mt-0.5">
                {shipments.reduce((sum, s) => sum + s.total_quantity, 0)} 件
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-1 mb-6 bg-dark-800/50 p-1 rounded-lg w-fit overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200 whitespace-nowrap',
              activeTab === tab.key
                ? 'bg-primary-600 text-white'
                : 'text-dark-400 hover:text-white hover:bg-dark-700'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span className="px-1.5 py-0.5 text-xs bg-dark-700 rounded-full">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {activeTab === 'info' && <OrderInfoTab order={order} />}
          {activeTab === 'items' && <OrderItemsTab order={order} />}
          {activeTab === 'shipments' && (
            <ShipmentsTab 
              shipments={shipments} 
              onCreateShipment={() => setShowCreateShipment(true)}
            />
          )}
          {activeTab === 'production' && order.id && (
            <ProductionProgressTab orderId={order.id} />
          )}
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <FileCheck className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">订单概览</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">订单编号</span>
                <span className="font-medium font-mono">{order.order_no}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">客户名称</span>
                <span className="font-medium">{order.customer_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">订单金额</span>
                <span className="font-medium font-mono text-primary-400">¥{order.total_amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">当前状态</span>
                <StatusBadge
                  type={getStatusBadgeType(order.status)}
                  text={getStatusText(order.status)}
                  size="sm"
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">发货记录</span>
                <span className="font-medium">{shipments.length} 次</span>
              </div>
              {order.contact_person && (
                <div className="flex justify-between text-sm">
                  <span className="text-dark-400">联系人</span>
                  <span className="font-medium">{order.contact_person}</span>
                </div>
              )}
              {order.contact_phone && (
                <div className="flex justify-between text-sm">
                  <span className="text-dark-400">联系电话</span>
                  <span className="font-medium">{order.contact_phone}</span>
                </div>
              )}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Calendar className="w-5 h-5 text-secondary-400" />
              <h3 className="text-lg font-semibold">时间信息</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">创建时间</span>
                <span className="font-mono text-xs">
                  {new Date(order.created_at).toLocaleString('zh-CN')}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">更新时间</span>
                <span className="font-mono text-xs">
                  {new Date(order.updated_at).toLocaleString('zh-CN')}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">订单日期</span>
                <span className="font-medium">{order.order_date}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className={cn('text-dark-400', isOverdue && 'text-danger-400')}>
                  交货日期
                </span>
                <span className={cn('font-medium', isOverdue && 'text-danger-400')}>
                  {order.delivery_date}
                </span>
              </div>
            </div>
          </div>

          {order.shipping_address && (
            <div className="glass-card p-6">
              <div className="flex items-center gap-2 mb-4">
                <MapPin className="w-5 h-5 text-danger-400" />
                <h3 className="text-lg font-semibold">收货地址</h3>
              </div>
              <p className="text-dark-300 text-sm">{order.shipping_address}</p>
            </div>
          )}
        </div>
      </div>

      {showDeleteConfirm && (
        <Modal
          open={showDeleteConfirm}
          title="确认取消订单"
          onClose={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
          confirmText={actionLoading ? '取消中...' : '确认取消'}
          cancelText="返回"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-danger-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-danger-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">确认取消订单</h3>
                <p className="text-sm text-dark-400">此操作将取消该订单</p>
              </div>
            </div>

            <p className="text-dark-300">
              您确定要取消订单 <span className="font-semibold text-white">{order.order_no}</span> 吗？
              取消后订单状态将变为"已取消"。
            </p>
          </div>
        </Modal>
      )}

      {showCreateShipment && (
        <CreateShipmentModal
          open={showCreateShipment}
          onClose={() => setShowCreateShipment(false)}
          order={order}
          onSuccess={handleShipmentCreated}
        />
      )}

      {error && (
        <div className="fixed bottom-6 right-6 z-50 bg-danger-600 text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 animate-fade-in">
          <AlertTriangle className="w-5 h-5" />
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-2 hover:text-dark-200"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
