import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Wrench,
  List,
  LayoutGrid,
  Plus,
  Search,
  Filter,
  Eye,
  Edit,
  Play,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  ArrowUpDown,
  X,
  GripVertical,
} from 'lucide-react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { cn } from '../../lib/utils'
import DataTable, { type Column, type Action } from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import type { MaintenanceOrder, Machinery, MaintenanceTeam, PaginationParams } from '../../types'
import {
  getMaintenanceOrders,
  createMaintenanceOrder,
  updateMaintenanceOrder,
  getMachinery,
  getMaintenanceTeams,
} from '../../services/api'

const maintenanceOrderSchema = z.object({
  machinery_id: z.string().min(1, '请选择农机'),
  type: z.string().min(1, '请选择维保类型'),
  priority: z.string().default('medium'),
  description: z.string().optional(),
  assignee_team_id: z.string().optional(),
  assignee_team_name: z.string().optional(),
})

type MaintenanceOrderFormData = z.infer<typeof maintenanceOrderSchema>

type ViewMode = 'list' | 'kanban'
type OrderStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled'
type OrderPriority = 'high' | 'medium' | 'low'

interface StatusColumn {
  id: OrderStatus
  title: string
  color: string
  bgColor: string
}

const STATUS_COLUMNS: StatusColumn[] = [
  { id: 'pending', title: '待处理', color: 'text-warning-400', bgColor: 'bg-warning-500/10' },
  { id: 'in_progress', title: '处理中', color: 'text-primary-400', bgColor: 'bg-primary-500/10' },
  { id: 'completed', title: '已完成', color: 'text-success-400', bgColor: 'bg-success-500/10' },
  { id: 'cancelled', title: '已取消', color: 'text-dark-400', bgColor: 'bg-dark-500/10' },
]

const PRIORITY_CONFIG: Record<OrderPriority, { label: string; color: string; bgColor: string }> = {
  high: { label: '高', color: 'text-danger-400', bgColor: 'bg-danger-500/20 border-danger-500/30' },
  medium: { label: '中', color: 'text-warning-400', bgColor: 'bg-warning-500/20 border-warning-500/30' },
  low: { label: '低', color: 'text-secondary-400', bgColor: 'bg-secondary-500/20 border-secondary-500/30' },
}

const TYPE_OPTIONS = [
  { value: 'preventive', label: '预防性维保' },
  { value: 'corrective', label: '修复性维保' },
  { value: 'inspection', label: '检查' },
  { value: 'repair', label: '维修' },
  { value: 'overhaul', label: '大修' },
]

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待处理' },
  { value: 'in_progress', label: '处理中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' },
]

const PRIORITY_OPTIONS = [
  { value: '', label: '全部优先级' },
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
]

function PriorityBadge({ priority }: { priority: string }) {
  const config = PRIORITY_CONFIG[priority as OrderPriority] || PRIORITY_CONFIG.medium
  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border',
      config.color,
      config.bgColor
    )}>
      {config.label}
    </span>
  )
}

function getStatusType(status: string): 'pending' | 'active' | 'success' | 'inactive' {
  switch (status) {
    case 'pending': return 'pending'
    case 'in_progress': return 'active'
    case 'completed': return 'success'
    case 'cancelled': return 'inactive'
    default: return 'pending'
  }
}

function getStatusText(status: string): string {
  switch (status) {
    case 'pending': return '待处理'
    case 'in_progress': return '处理中'
    case 'completed': return '已完成'
    case 'cancelled': return '已取消'
    default: return status
  }
}

interface SortableOrderCardProps {
  order: MaintenanceOrder
  onView: (order: MaintenanceOrder) => void
  onEdit: (order: MaintenanceOrder) => void
  onStart: (order: MaintenanceOrder) => void
  onComplete: (order: MaintenanceOrder) => void
  onCancel: (order: MaintenanceOrder) => void
}

function SortableOrderCard({
  order,
  onView,
  onEdit,
  onStart,
  onComplete,
  onCancel,
}: SortableOrderCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: order.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="glass-card p-3 cursor-grab active:cursor-grabbing hover:ring-2 hover:ring-primary-500/30 transition-all"
    >
      <div className="flex items-start gap-2">
        <div
          {...attributes}
          {...listeners}
          className="p-1 text-dark-400 hover:text-dark-200 rounded hover:bg-dark-700 flex-shrink-0"
        >
          <GripVertical className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-mono text-dark-400 truncate">{order.id}</span>
            <PriorityBadge priority={order.priority} />
          </div>
          <h4 className="font-medium text-dark-100 mb-1 truncate">{order.machinery_name}</h4>
          <p className="text-sm text-dark-400 mb-2 truncate">{order.type}</p>
          {order.description && (
            <p className="text-xs text-dark-500 mb-2 line-clamp-2">{order.description}</p>
          )}
          <div className="flex items-center justify-between">
            {order.assignee_team_name && (
              <span className="text-xs text-dark-400">
                <Clock className="w-3 h-3 inline mr-1" />
                {order.assignee_team_name}
              </span>
            )}
            <span className="text-xs text-dark-500">
              {new Date(order.created_at).toLocaleDateString()}
            </span>
          </div>
          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-dark-700">
            <button
              onClick={() => onView(order)}
              className="flex-1 px-2 py-1 text-xs text-primary-400 hover:bg-primary-500/20 rounded transition-colors"
            >
              <Eye className="w-3 h-3 inline mr-1" />
              查看
            </button>
            {order.status === 'pending' && (
              <>
                <button
                  onClick={() => onEdit(order)}
                  className="flex-1 px-2 py-1 text-xs text-primary-400 hover:bg-primary-500/20 rounded transition-colors"
                >
                  <Edit className="w-3 h-3 inline mr-1" />
                  编辑
                </button>
                <button
                  onClick={() => onStart(order)}
                  className="flex-1 px-2 py-1 text-xs text-success-400 hover:bg-success-500/20 rounded transition-colors"
                >
                  <Play className="w-3 h-3 inline mr-1" />
                  开始
                </button>
              </>
            )}
            {order.status === 'in_progress' && (
              <button
                onClick={() => onComplete(order)}
                className="flex-1 px-2 py-1 text-xs text-success-400 hover:bg-success-500/20 rounded transition-colors"
              >
                <CheckCircle className="w-3 h-3 inline mr-1" />
                完成
              </button>
            )}
            {(order.status === 'pending' || order.status === 'in_progress') && (
              <button
                onClick={() => onCancel(order)}
                className="flex-1 px-2 py-1 text-xs text-danger-400 hover:bg-danger-500/20 rounded transition-colors"
              >
                <XCircle className="w-3 h-3 inline mr-1" />
                取消
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface StatCardProps {
  title: string
  count: number
  color: string
  icon: React.ReactNode
  onClick?: () => void
}

function StatCard({ title, count, color, icon, onClick }: StatCardProps) {
  return (
    <div
      className={cn(
        'glass-card p-4 cursor-pointer transition-all hover:-translate-y-1',
        onClick && 'hover:ring-2 hover:ring-primary-500/30'
      )}
      onClick={onClick}
    >
      <div className="flex items-center gap-3">
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', color)}>
          <div className="text-white">{icon}</div>
        </div>
        <div>
          <p className="text-sm text-dark-400">{title}</p>
          <p className="text-2xl font-bold text-dark-100">{count}</p>
        </div>
      </div>
    </div>
  )
}

export default function MaintenanceOrders() {
  const [orders, setOrders] = useState<MaintenanceOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [machineryList, setMachineryList] = useState<Machinery[]>([])
  const [teams, setTeams] = useState<MaintenanceTeam[]>([])
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [priorityFilter, setPriorityFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 })
  const [sortBy, setSortBy] = useState<string>('created_at')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<MaintenanceOrder | null>(null)
  const [submitLoading, setSubmitLoading] = useState(false)

  const { control, handleSubmit, reset, formState: { errors } } = useForm<MaintenanceOrderFormData>({
    resolver: zodResolver(maintenanceOrderSchema),
    defaultValues: {
      machinery_id: '',
      type: '',
      priority: 'medium',
      description: '',
      assignee_team_id: '',
      assignee_team_name: '',
    },
  })

  const { control: editControl, handleSubmit: handleEditSubmit, reset: resetEdit, formState: { errors: editErrors } } = useForm<MaintenanceOrderFormData>({
    resolver: zodResolver(maintenanceOrderSchema),
    defaultValues: {
      machinery_id: '',
      type: '',
      priority: 'medium',
      description: '',
      assignee_team_id: '',
      assignee_team_name: '',
    },
  })

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const stats = useMemo(() => {
    return {
      pending: orders.filter(o => o.status === 'pending').length,
      in_progress: orders.filter(o => o.status === 'in_progress').length,
      completed: orders.filter(o => o.status === 'completed').length,
      cancelled: orders.filter(o => o.status === 'cancelled').length,
    }
  }, [orders])

  const filteredOrders = useMemo(() => {
    let result = [...orders]

    if (statusFilter) {
      result = result.filter(o => o.status === statusFilter)
    }
    if (priorityFilter) {
      result = result.filter(o => o.priority === priorityFilter)
    }
    if (searchKeyword) {
      const keyword = searchKeyword.toLowerCase()
      result = result.filter(o =>
        o.id.toLowerCase().includes(keyword) ||
        o.machinery_name.toLowerCase().includes(keyword) ||
        o.type.toLowerCase().includes(keyword) ||
        (o.description && o.description.toLowerCase().includes(keyword))
      )
    }

    result.sort((a, b) => {
      const aVal = a[sortBy as keyof MaintenanceOrder]
      const bVal = b[sortBy as keyof MaintenanceOrder]
      if (aVal === undefined || aVal === null) return 1
      if (bVal === undefined || bVal === null) return -1
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortOrder === 'asc' ? aVal - bVal : bVal - aVal
      }
      const aStr = String(aVal)
      const bStr = String(bVal)
      return sortOrder === 'asc' ? aStr.localeCompare(bStr) : bStr.localeCompare(aStr)
    })

    return result
  }, [orders, statusFilter, priorityFilter, searchKeyword, sortBy, sortOrder])

  const kanbanOrders = useMemo(() => {
    const grouped: Record<OrderStatus, MaintenanceOrder[]> = {
      pending: [],
      in_progress: [],
      completed: [],
      cancelled: [],
    }
    filteredOrders.forEach(order => {
      const status = order.status as OrderStatus
      if (grouped[status]) {
        grouped[status].push(order)
      }
    })
    return grouped
  }, [filteredOrders])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const [ordersRes, machineryRes, teamsRes] = await Promise.all([
        getMaintenanceOrders({
          page: pagination.page,
          pageSize: pagination.pageSize,
          sortBy,
          sortOrder,
          ...(statusFilter && { status: statusFilter }),
          ...(priorityFilter && { priority: priorityFilter }),
        }),
        getMachinery(),
        getMaintenanceTeams(),
      ])

      if (ordersRes.success && ordersRes.data) {
        setOrders(ordersRes.data)
        setPagination(prev => ({
          ...prev,
          total: ordersRes.total || ordersRes.data.length,
        }))
      }
      if (machineryRes.success && machineryRes.data) {
        setMachineryList(machineryRes.data)
      }
      if (teamsRes.success && teamsRes.data) {
        setTeams(teamsRes.data)
      }
    } catch (error) {
      console.error('获取维保工单数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [pagination.page, pagination.pageSize, sortBy, sortOrder, statusFilter, priorityFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handlePageChange = (params: PaginationParams) => {
    if (params.page) setPagination(prev => ({ ...prev, page: params.page! }))
    if (params.pageSize) setPagination(prev => ({ ...prev, pageSize: params.pageSize! }))
    if (params.sortBy) setSortBy(params.sortBy)
    if (params.sortOrder) setSortOrder(params.sortOrder)
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
  }

  const handleCreate = async (data: MaintenanceOrderFormData) => {
    setSubmitLoading(true)
    try {
      const machinery = machineryList.find(m => m.id === data.machinery_id)
      const team = teams.find(t => t.id === data.assignee_team_id)

      const res = await createMaintenanceOrder(data.machinery_id, {
        type: data.type,
        priority: data.priority,
        description: data.description,
        assignee_team_id: data.assignee_team_id,
        assignee_team_name: team?.name,
      })

      if (res.success) {
        setCreateModalOpen(false)
        reset()
        fetchData()
      }
    } catch (error) {
      console.error('创建维保工单失败:', error)
    } finally {
      setSubmitLoading(false)
    }
  }

  const handleEdit = async (data: MaintenanceOrderFormData) => {
    if (!selectedOrder) return
    setSubmitLoading(true)
    try {
      const team = teams.find(t => t.id === data.assignee_team_id)

      const res = await updateMaintenanceOrder(selectedOrder.id, {
        type: data.type,
        priority: data.priority,
        description: data.description,
        assignee_team_id: data.assignee_team_id,
        assignee_team_name: team?.name,
      })

      if (res.success) {
        setEditModalOpen(false)
        setSelectedOrder(null)
        resetEdit()
        fetchData()
      }
    } catch (error) {
      console.error('更新维保工单失败:', error)
    } finally {
      setSubmitLoading(false)
    }
  }

  const handleStatusChange = async (order: MaintenanceOrder, newStatus: OrderStatus) => {
    try {
      const res = await updateMaintenanceOrder(order.id, { status: newStatus })
      if (res.success) {
        fetchData()
      }
    } catch (error) {
      console.error('更新工单状态失败:', error)
    }
  }

  const handleViewDetail = (order: MaintenanceOrder) => {
    setSelectedOrder(order)
    setDetailModalOpen(true)
  }

  const handleEditClick = (order: MaintenanceOrder) => {
    setSelectedOrder(order)
    resetEdit({
      machinery_id: order.machinery_id,
      type: order.type,
      priority: order.priority,
      description: order.description || '',
      assignee_team_id: order.assignee_team_id || '',
      assignee_team_name: order.assignee_team_name || '',
    })
    setEditModalOpen(true)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over) return

    const activeId = String(active.id)
    const overId = String(over.id)

    if (activeId === overId) return

    const activeOrder = orders.find(o => o.id === activeId)
    if (!activeOrder) return

    const targetColumn = STATUS_COLUMNS.find(col =>
      overId === col.id || kanbanOrders[col.id].some(o => o.id === overId)
    )

    if (targetColumn && activeOrder.status !== targetColumn.id) {
      handleStatusChange(activeOrder, targetColumn.id)
    } else {
      const columnId = Object.keys(kanbanOrders).find(key =>
        kanbanOrders[key as OrderStatus].some(o => o.id === overId)
      ) as OrderStatus

      if (columnId) {
        const columnOrders = kanbanOrders[columnId]
        const oldIndex = columnOrders.findIndex(o => o.id === activeId)
        const newIndex = columnOrders.findIndex(o => o.id === overId)
        if (oldIndex !== -1 && newIndex !== -1) {
          arrayMove(columnOrders, oldIndex, newIndex)
        }
      }
    }
  }

  const tableColumns: Column<MaintenanceOrder>[] = [
    {
      key: 'id',
      title: '工单编号',
      dataIndex: 'id',
      sortable: true,
      width: 120,
      ellipsis: true,
      render: (value) => (
        <span className="font-mono text-sm text-dark-300">{value as string}</span>
      ),
    },
    {
      key: 'machinery_name',
      title: '农机名称',
      dataIndex: 'machinery_name',
      sortable: true,
      width: 150,
    },
    {
      key: 'type',
      title: '类型',
      dataIndex: 'type',
      sortable: true,
      width: 100,
      render: (value) => {
        const type = TYPE_OPTIONS.find(t => t.value === value)
        return type ? type.label : value as string
      },
    },
    {
      key: 'priority',
      title: '优先级',
      dataIndex: 'priority',
      sortable: true,
      width: 80,
      render: (value) => <PriorityBadge priority={value as string} />,
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status',
      sortable: true,
      width: 100,
      render: (value) => (
        <StatusBadge type={getStatusType(value as string)} text={getStatusText(value as string)} />
      ),
    },
    {
      key: 'assignee_team_name',
      title: '分配班组',
      dataIndex: 'assignee_team_name',
      sortable: true,
      width: 120,
      render: (value) => (value as string) || <span className="text-dark-500">-</span>,
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at',
      sortable: true,
      width: 160,
      render: (value) => new Date(value as string).toLocaleString('zh-CN'),
    },
  ]

  const tableActions: Action<MaintenanceOrder>[] = [
    {
      key: 'view',
      label: '查看详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleViewDetail,
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit className="w-3.5 h-3.5" />,
      onClick: handleEditClick,
      hidden: (record) => record.status !== 'pending',
    },
    {
      key: 'start',
      label: '开始处理',
      icon: <Play className="w-3.5 h-3.5" />,
      onClick: (order) => handleStatusChange(order, 'in_progress'),
      hidden: (record) => record.status !== 'pending',
    },
    {
      key: 'complete',
      label: '完成',
      icon: <CheckCircle className="w-3.5 h-3.5" />,
      onClick: (order) => handleStatusChange(order, 'completed'),
      hidden: (record) => record.status !== 'in_progress',
    },
    {
      key: 'cancel',
      label: '取消',
      icon: <XCircle className="w-3.5 h-3.5" />,
      onClick: (order) => handleStatusChange(order, 'cancelled'),
      danger: true,
      hidden: (record) => !['pending', 'in_progress'].includes(record.status),
    },
  ]

  const formFields = (control: any, errors: any, isEdit: boolean = false) => (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-dark-200 mb-1">
          农机 <span className="text-danger-400">*</span>
        </label>
        <select
          {...control.register('machinery_id')}
          disabled={isEdit || submitLoading}
          className={cn('input-field', errors.machinery_id && 'border-danger-500')}
        >
          <option value="">请选择农机</option>
          {machineryList.map(m => (
            <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
          ))}
        </select>
        {errors.machinery_id && (
          <p className="mt-1 text-xs text-danger-400">{errors.machinery_id.message as string}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-dark-200 mb-1">
          维保类型 <span className="text-danger-400">*</span>
        </label>
        <select
          {...control.register('type')}
          disabled={submitLoading}
          className={cn('input-field', errors.type && 'border-danger-500')}
        >
          <option value="">请选择维保类型</option>
          {TYPE_OPTIONS.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        {errors.type && (
          <p className="mt-1 text-xs text-danger-400">{errors.type.message as string}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-dark-200 mb-1">优先级</label>
        <select
          {...control.register('priority')}
          disabled={submitLoading}
          className="input-field"
        >
          {PRIORITY_OPTIONS.filter(p => p.value).map(p => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-dark-200 mb-1">分配班组</label>
        <select
          {...control.register('assignee_team_id')}
          disabled={submitLoading}
          className="input-field"
        >
          <option value="">请选择班组</option>
          {teams.map(t => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-dark-200 mb-1">描述</label>
        <textarea
          {...control.register('description')}
          disabled={submitLoading}
          rows={3}
          placeholder="请输入维保描述..."
          className="input-field resize-none"
        />
      </div>
    </div>
  )

  return (
    <div className="h-full flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">维保工单管理</h1>
          <p className="text-sm text-dark-400 mt-1">管理农机的维保工单和任务分配</p>
        </div>
        <button
          onClick={() => {
            reset()
            setCreateModalOpen(true)
          }}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors font-medium"
        >
          <Plus className="w-5 h-5" />
          新建工单
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="待处理"
          count={stats.pending}
          color="bg-gradient-to-br from-warning-500 to-warning-700"
          icon={<Clock className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? '' : 'pending')}
        />
        <StatCard
          title="处理中"
          count={stats.in_progress}
          color="bg-gradient-to-br from-primary-500 to-primary-700"
          icon={<Play className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'in_progress' ? '' : 'in_progress')}
        />
        <StatCard
          title="已完成"
          count={stats.completed}
          color="bg-gradient-to-br from-success-500 to-success-700"
          icon={<CheckCircle className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'completed' ? '' : 'completed')}
        />
        <StatCard
          title="已取消"
          count={stats.cancelled}
          color="bg-gradient-to-br from-dark-500 to-dark-700"
          icon={<XCircle className="w-5 h-5" />}
          onClick={() => setStatusFilter(statusFilter === 'cancelled' ? '' : 'cancelled')}
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索工单编号、农机名称..."
                className="input-field pl-9 w-64"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-dark-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field w-auto"
              >
                {STATUS_OPTIONS.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="input-field w-auto"
              >
                {PRIORITY_OPTIONS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-dark-800 rounded-lg p-1">
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'p-2 rounded-md transition-colors',
                viewMode === 'list'
                  ? 'bg-dark-700 text-primary-400'
                  : 'text-dark-400 hover:text-dark-200'
              )}
              title="列表视图"
            >
              <List className="w-5 h-5" />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={cn(
                'p-2 rounded-md transition-colors',
                viewMode === 'kanban'
                  ? 'bg-dark-700 text-primary-400'
                  : 'text-dark-400 hover:text-dark-200'
              )}
              title="看板视图"
            >
              <LayoutGrid className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <DataTable<MaintenanceOrder>
          columns={tableColumns}
          data={filteredOrders}
          loading={loading}
          searchable={false}
          actions={tableActions}
          pagination={{
            list: filteredOrders,
            total: pagination.total,
            page: pagination.page,
            pageSize: pagination.pageSize,
          }}
          onPageChange={handlePageChange}
          rowKey="id"
          emptyText="暂无维保工单"
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 h-full">
            {STATUS_COLUMNS.map(column => (
              <div
                key={column.id}
                className={cn('rounded-xl p-3', column.bgColor)}
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className={cn('font-semibold', column.color)}>{column.title}</h3>
                  <span className="px-2 py-0.5 bg-dark-700 rounded-full text-xs text-dark-300">
                    {kanbanOrders[column.id].length}
                  </span>
                </div>
                <SortableContext
                  items={kanbanOrders[column.id].map(o => o.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3 min-h-[200px]">
                    {loading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : kanbanOrders[column.id].length === 0 ? (
                      <div className="text-center py-8 text-dark-500 text-sm">
                        暂无工单
                      </div>
                    ) : (
                      kanbanOrders[column.id].map(order => (
                        <SortableOrderCard
                          key={order.id}
                          order={order}
                          onView={handleViewDetail}
                          onEdit={handleEditClick}
                          onStart={(o) => handleStatusChange(o, 'in_progress')}
                          onComplete={(o) => handleStatusChange(o, 'completed')}
                          onCancel={(o) => handleStatusChange(o, 'cancelled')}
                        />
                      ))
                    )}
                  </div>
                </SortableContext>
              </div>
            ))}
          </div>
        </DndContext>
      )}

      <Modal
        open={createModalOpen}
        title="新建维保工单"
        onClose={() => setCreateModalOpen(false)}
        onConfirm={handleSubmit(handleCreate)}
        confirmText={submitLoading ? '创建中...' : '创建'}
        showCancel={!submitLoading}
        width="lg"
      >
        {formFields(control, errors)}
      </Modal>

      <Modal
        open={editModalOpen}
        title="编辑维保工单"
        onClose={() => {
          setEditModalOpen(false)
          setSelectedOrder(null)
        }}
        onConfirm={handleEditSubmit(handleEdit)}
        confirmText={submitLoading ? '保存中...' : '保存'}
        showCancel={!submitLoading}
        width="lg"
      >
        {formFields(editControl, editErrors, true)}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="维保工单详情"
        onClose={() => {
          setDetailModalOpen(false)
          setSelectedOrder(null)
        }}
        showConfirm={false}
        width="lg"
      >
        {selectedOrder && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-dark-400">工单编号</p>
                <p className="font-mono text-dark-100">{selectedOrder.id}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">状态</p>
                <StatusBadge type={getStatusType(selectedOrder.status)} text={getStatusText(selectedOrder.status)} />
              </div>
              <div>
                <p className="text-sm text-dark-400">农机名称</p>
                <p className="font-medium text-dark-100">{selectedOrder.machinery_name}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">维保类型</p>
                <p className="text-dark-100">{TYPE_OPTIONS.find(t => t.value === selectedOrder.type)?.label || selectedOrder.type}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">优先级</p>
                <PriorityBadge priority={selectedOrder.priority} />
              </div>
              <div>
                <p className="text-sm text-dark-400">分配班组</p>
                <p className="text-dark-100">{selectedOrder.assignee_team_name || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-dark-400">创建时间</p>
                <p className="text-dark-100">{new Date(selectedOrder.created_at).toLocaleString('zh-CN')}</p>
              </div>
              {selectedOrder.started_at && (
                <div>
                  <p className="text-sm text-dark-400">开始时间</p>
                  <p className="text-dark-100">{new Date(selectedOrder.started_at).toLocaleString('zh-CN')}</p>
                </div>
              )}
              {selectedOrder.completed_at && (
                <div>
                  <p className="text-sm text-dark-400">完成时间</p>
                  <p className="text-dark-100">{new Date(selectedOrder.completed_at).toLocaleString('zh-CN')}</p>
                </div>
              )}
              {selectedOrder.cost !== undefined && (
                <div>
                  <p className="text-sm text-dark-400">费用</p>
                  <p className="text-dark-100">¥{selectedOrder.cost}</p>
                </div>
              )}
            </div>

            {selectedOrder.description && (
              <div>
                <p className="text-sm text-dark-400 mb-1">描述</p>
                <div className="p-3 bg-dark-800 rounded-lg text-dark-200">
                  {selectedOrder.description}
                </div>
              </div>
            )}

            {selectedOrder.result && (
              <div>
                <p className="text-sm text-dark-400 mb-1">处理结果</p>
                <div className="p-3 bg-dark-800 rounded-lg text-dark-200">
                  {selectedOrder.result}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-4 border-t border-dark-700">
              {selectedOrder.status === 'pending' && (
                <>
                  <button
                    onClick={() => {
                      setDetailModalOpen(false)
                      handleEditClick(selectedOrder)
                    }}
                    className="btn-primary"
                  >
                    <Edit className="w-4 h-4 mr-2" />
                    编辑
                  </button>
                  <button
                    onClick={() => {
                      handleStatusChange(selectedOrder, 'in_progress')
                      setDetailModalOpen(false)
                    }}
                    className="btn-primary"
                  >
                    <Play className="w-4 h-4 mr-2" />
                    开始处理
                  </button>
                </>
              )}
              {selectedOrder.status === 'in_progress' && (
                <button
                  onClick={() => {
                    handleStatusChange(selectedOrder, 'completed')
                    setDetailModalOpen(false)
                  }}
                  className="btn-primary"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  完成工单
                </button>
              )}
              {['pending', 'in_progress'].includes(selectedOrder.status) && (
                <button
                  onClick={() => {
                    handleStatusChange(selectedOrder, 'cancelled')
                    setDetailModalOpen(false)
                  }}
                  className="btn-secondary text-danger-400 border-danger-500/30 hover:bg-danger-500/20"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  取消工单
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
