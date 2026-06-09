import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Package,
  ArrowDownCircle,
  ArrowUpCircle,
  Search,
  Filter,
  X,
  DollarSign,
  TrendingDown,
  PackageOpen
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getInventoryItemList,
  deleteInventoryItem,
  getInventoryAlertsStats,
  inventoryInbound,
  inventoryOutbound,
  type InventoryItemListParams
} from '../../services/api'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'
import type { InventoryItem, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  normal: { type: 'success', text: '正常' },
  low_stock: { type: 'warning', text: '库存不足' },
  out_of_stock: { type: 'danger', text: '缺货' },
  expired: { type: 'danger', text: '过期' }
}

const categoryOptions = [
  { value: 'seed', label: '种子' },
  { value: 'fertilizer', label: '肥料' },
  { value: 'pesticide', label: '农药' },
  { value: 'feed', label: '饲料' },
  { value: 'fuel', label: '燃油' },
  { value: 'raw_material', label: '原料' },
  { value: 'finished_goods', label: '成品' },
  { value: 'spare_parts', label: '备件' },
  { value: 'other', label: '其他' }
]

const statusOptions = [
  { value: 'normal', label: '正常' },
  { value: 'low_stock', label: '库存不足' },
  { value: 'out_of_stock', label: '缺货' },
  { value: 'expired', label: '过期' }
]

const inboundSchema = z.object({
  quantity: z.number().positive('入库数量必须大于0'),
  remarks: z.string().optional()
})

const outboundSchema = z.object({
  quantity: z.number().positive('出库数量必须大于0'),
  remarks: z.string().optional()
})

type InboundFormData = z.infer<typeof inboundSchema>
type OutboundFormData = z.infer<typeof outboundSchema>

interface StatsCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  gradient: string
  unit?: string
}

function StatsCard({ title, value, icon, gradient, unit }: StatsCardProps) {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', gradient)}>
        <div className="text-white">{icon}</div>
      </div>
      <div>
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <p className="text-2xl font-bold text-dark-100">
          {value}
          {unit && <span className="text-sm font-normal text-dark-400 ml-1">{unit}</span>}
        </p>
      </div>
    </div>
  )
}

function ItemSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card p-4 flex items-center gap-4 animate-pulse">
            <div className="w-12 h-12 rounded-xl bg-dark-700" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-24 bg-dark-700 rounded" />
              <div className="h-6 w-16 bg-dark-700 rounded" />
            </div>
          </div>
        ))}
      </div>
      <div className="glass-card p-4 animate-pulse">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-9 w-28 bg-dark-700 rounded" />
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

export default function ItemList() {
  const navigate = useNavigate()
  const [items, setItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<InventoryItem>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [inboundModalOpen, setInboundModalOpen] = useState(false)
  const [outboundModalOpen, setOutboundModalOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [alertStats, setAlertStats] = useState({ pending: 0, critical: 0, warning: 0 })

  const {
    register: registerInbound,
    handleSubmit: handleSubmitInbound,
    reset: resetInbound,
    formState: { errors: inboundErrors }
  } = useForm<InboundFormData>({
    resolver: zodResolver(inboundSchema),
    defaultValues: {
      quantity: 1,
      remarks: ''
    }
  })

  const {
    register: registerOutbound,
    handleSubmit: handleSubmitOutbound,
    reset: resetOutbound,
    formState: { errors: outboundErrors }
  } = useForm<OutboundFormData>({
    resolver: zodResolver(outboundSchema),
    defaultValues: {
      quantity: 1,
      remarks: ''
    }
  })

  const fetchItems = useCallback(async (params?: InventoryItemListParams) => {
    setLoading(true)
    try {
      const response = await getInventoryItemList(params)
      if (response.success && response.data) {
        setItems(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取物料列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchAlertStats = useCallback(async () => {
    try {
      const response = await getInventoryAlertsStats()
      if (response.success && response.data) {
        setAlertStats(response.data)
      }
    } catch (error) {
      console.error('获取预警统计失败:', error)
    }
  }, [])

  useEffect(() => {
    fetchItems({ page: 1, pageSize: 10 })
    fetchAlertStats()
  }, [fetchItems, fetchAlertStats])

  const stats = useMemo(() => {
    const totalValue = items.reduce((sum, item) => {
      return sum + item.quantity
    }, 0)

    return {
      totalItems: pagination.total,
      outOfStock: items.filter((i) => i.quantity === 0).length,
      lowStock: items.filter((i) => i.available_quantity > 0 && i.available_quantity <= i.safety_stock).length,
      totalValue
    }
  }, [items, pagination.total])

  const handlePageChange = (params: PaginationParams) => {
    fetchItems({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      category: categoryFilter || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchItems({
      page: 1,
      pageSize: 10,
      category: categoryFilter || undefined,
      status: statusFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleCategoryFilterChange = (value: string) => {
    setCategoryFilter(value)
    fetchItems({
      page: 1,
      pageSize: 10,
      category: value || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchItems({
      page: 1,
      pageSize: 10,
      category: categoryFilter || undefined,
      status: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setCategoryFilter('')
    setStatusFilter('')
    setSearchKeyword('')
    fetchItems({ page: 1, pageSize: 10 })
  }

  const handleView = (record: InventoryItem) => {
    console.log('查看详情:', record)
  }

  const handleEdit = (record: InventoryItem) => {
    navigate(ROUTES.INVENTORY_ITEMS_EDIT.replace(':id', record.id))
  }

  const handleDeleteClick = (record: InventoryItem) => {
    setDeletingItem(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return

    setDeleteLoading(true)
    try {
      const response = await deleteInventoryItem(deletingItem.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingItem(null)
        fetchItems({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
        fetchAlertStats()
      }
    } catch (error) {
      console.error('删除物料失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingItem(null)
  }

  const handleInboundClick = (record: InventoryItem) => {
    setSelectedItem(record)
    resetInbound()
    setInboundModalOpen(true)
  }

  const onInboundSubmit = async (data: InboundFormData) => {
    if (!selectedItem) return

    setActionLoading(true)
    try {
      const response = await inventoryInbound(selectedItem.id, {
        quantity: data.quantity,
        remarks: data.remarks
      })
      if (response.success) {
        setInboundModalOpen(false)
        setSelectedItem(null)
        fetchItems({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
        fetchAlertStats()
      }
    } catch (error) {
      console.error('入库失败:', error)
    } finally {
      setActionLoading(false)
    }
  }

  const handleOutboundClick = (record: InventoryItem) => {
    setSelectedItem(record)
    resetOutbound()
    setOutboundModalOpen(true)
  }

  const onOutboundSubmit = async (data: OutboundFormData) => {
    if (!selectedItem) return

    setActionLoading(true)
    try {
      const response = await inventoryOutbound(selectedItem.id, {
        quantity: data.quantity,
        remarks: data.remarks
      })
      if (response.success) {
        setOutboundModalOpen(false)
        setSelectedItem(null)
        fetchItems({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
        fetchAlertStats()
      }
    } catch (error) {
      console.error('出库失败:', error)
    } finally {
      setActionLoading(false)
    }
  }

  const renderQuantity = (value: unknown, record: InventoryItem) => {
    const quantity = value as number
    if (quantity === 0) {
      return (
        <span className="text-danger-400 font-medium">缺货</span>
      )
    }
    return <span>{quantity}</span>
  }

  const renderAvailableQuantity = (_: unknown, record: InventoryItem) => {
    const available = record.available_quantity
    const isLowStock = available <= record.safety_stock && available > 0
    const isOutOfStock = available === 0

    if (isOutOfStock) {
      return (
        <span className="text-danger-400 font-medium">缺货</span>
      )
    }

    return (
      <span className={cn(
        'font-medium',
        isLowStock && 'text-danger-400'
      )}>
        {available}
      </span>
    )
  }

  const columns: Column<InventoryItem>[] = [
    {
      key: 'sku',
      title: 'SKU',
      dataIndex: 'sku' as keyof InventoryItem,
      sortable: true,
      width: 120,
      ellipsis: true
    },
    {
      key: 'name',
      title: '名称',
      dataIndex: 'name' as keyof InventoryItem,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'category',
      title: '分类',
      dataIndex: 'category' as keyof InventoryItem,
      sortable: true,
      width: 100,
      render: (value) => {
        const category = value as string
        const option = categoryOptions.find((o) => o.value === category)
        return <span>{option?.label || category}</span>
      }
    },
    {
      key: 'quantity',
      title: '库存数量',
      dataIndex: 'quantity' as keyof InventoryItem,
      sortable: true,
      width: 100,
      align: 'right',
      render: renderQuantity
    },
    {
      key: 'available_quantity',
      title: '可用数量',
      dataIndex: 'available_quantity' as keyof InventoryItem,
      sortable: true,
      width: 100,
      align: 'right',
      render: renderAvailableQuantity
    },
    {
      key: 'safety_stock',
      title: '安全库存',
      dataIndex: 'safety_stock' as keyof InventoryItem,
      sortable: true,
      width: 100,
      align: 'right'
    },
    {
      key: 'unit',
      title: '单位',
      dataIndex: 'unit' as keyof InventoryItem,
      sortable: true,
      width: 80,
      align: 'center'
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof InventoryItem,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    }
  ]

  const actions: Action<InventoryItem>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: handleEdit
    },
    {
      key: 'inbound',
      label: '入库',
      icon: <ArrowDownCircle className="w-3.5 h-3.5" />,
      onClick: handleInboundClick
    },
    {
      key: 'outbound',
      label: '出库',
      icon: <ArrowUpCircle className="w-3.5 h-3.5" />,
      onClick: handleOutboundClick
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = categoryFilter || statusFilter || searchKeyword

  if (loading && items.length === 0) {
    return <ItemSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">物料列表</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={() => navigate(ROUTES.INVENTORY_ITEMS_NEW)}
        >
          <Plus className="w-4 h-4" />
          新增物料
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="物料总数"
          value={stats.totalItems}
          icon={<Package className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
        />
        <StatsCard
          title="缺货预警"
          value={stats.outOfStock}
          icon={<PackageOpen className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-danger-500 to-danger-700"
        />
        <StatsCard
          title="低库存预警"
          value={stats.lowStock}
          icon={<TrendingDown className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
        />
        <StatsCard
          title="库存总价值"
          value={stats.totalValue.toLocaleString()}
          icon={<DollarSign className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="元"
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索SKU、名称、供应商..."
                className="input-field pl-9 w-full"
                aria-label="搜索"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'btn-secondary flex items-center gap-2',
                showFilters && 'ring-2 ring-primary-500/30'
              )}
            >
              <Filter className="w-4 h-4" />
              筛选
              {hasActiveFilters && (
                <span className="w-5 h-5 rounded-full bg-primary-600 text-white text-xs flex items-center justify-center">
                  {(categoryFilter ? 1 : 0) + (statusFilter ? 1 : 0)}
                </span>
              )}
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 transition-colors"
                title="清除筛选"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-sm text-dark-400">
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 种物料
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">物料分类</label>
              <select
                value={categoryFilter}
                onChange={(e) => handleCategoryFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部分类</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">状态</label>
              <select
                value={statusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部状态</option>
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <DataTable<InventoryItem>
        columns={columns}
        data={items}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无物料数据"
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
            确定要删除物料 <span className="font-semibold text-primary-400">{deletingItem?.name}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关预警和出入库记录将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>

      <Modal
        open={inboundModalOpen}
        title={`入库 - ${selectedItem?.name}`}
        onClose={() => setInboundModalOpen(false)}
        showConfirm={false}
        showCancel={false}
        width="md"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setInboundModalOpen(false)}
            >
              取消
            </button>
            <button
              type="submit"
              form="inbound-form"
              className="btn-primary"
              disabled={actionLoading}
            >
              {actionLoading ? '操作中...' : '确认入库'}
            </button>
          </div>
        }
      >
        <form id="inbound-form" onSubmit={handleSubmitInbound(onInboundSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">
              入库数量 <span className="text-danger-400">*</span>
            </label>
            <input
              type="number"
              min="1"
              step="1"
              {...registerInbound('quantity', { valueAsNumber: true })}
              className={cn('input-field w-full', inboundErrors.quantity && 'border-danger-500')}
              placeholder="请输入入库数量"
            />
            {inboundErrors.quantity && (
              <p className="mt-1 text-sm text-danger-400">{inboundErrors.quantity.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">备注</label>
            <textarea
              {...registerInbound('remarks')}
              className="input-field w-full"
              rows={3}
              placeholder="请输入备注信息（可选）"
            />
          </div>
          <div className="text-sm text-dark-400">
            当前库存：<span className="text-dark-200 font-medium">{selectedItem?.quantity}</span> {selectedItem?.unit}
          </div>
          {actionLoading && <Loading size="sm" text="" className="py-2" />}
        </form>
      </Modal>

      <Modal
        open={outboundModalOpen}
        title={`出库 - ${selectedItem?.name}`}
        onClose={() => setOutboundModalOpen(false)}
        showConfirm={false}
        showCancel={false}
        width="md"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOutboundModalOpen(false)}
            >
              取消
            </button>
            <button
              type="submit"
              form="outbound-form"
              className="btn-primary"
              disabled={actionLoading}
            >
              {actionLoading ? '操作中...' : '确认出库'}
            </button>
          </div>
        }
      >
        <form id="outbound-form" onSubmit={handleSubmitOutbound(onOutboundSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">
              出库数量 <span className="text-danger-400">*</span>
            </label>
            <input
              type="number"
              min="1"
              step="1"
              max={selectedItem?.available_quantity}
              {...registerOutbound('quantity', { valueAsNumber: true })}
              className={cn('input-field w-full', outboundErrors.quantity && 'border-danger-500')}
              placeholder="请输入出库数量"
            />
            {outboundErrors.quantity && (
              <p className="mt-1 text-sm text-danger-400">{outboundErrors.quantity.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">备注</label>
            <textarea
              {...registerOutbound('remarks')}
              className="input-field w-full"
              rows={3}
              placeholder="请输入备注信息（可选）"
            />
          </div>
          <div className="text-sm text-dark-400">
            可用库存：<span className="text-dark-200 font-medium">{selectedItem?.available_quantity}</span> {selectedItem?.unit}
          </div>
          {actionLoading && <Loading size="sm" text="" className="py-2" />}
        </form>
      </Modal>
    </div>
  )
}
