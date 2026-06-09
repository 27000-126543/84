import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Package,
  Leaf,
  Apple,
  Factory,
  Search,
  Filter,
  X,
  Save,
  AlertCircle,
  Loader2,
  Hash,
  Tag,
  Layers,
  Ruler,
  DollarSign,
  ListChecks,
  Workflow,
  ShieldCheck
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getProducts,
  createProduct,
  updateProduct,
  type ProductQueryParams
} from '../../services/api'
import { cn } from '../../lib/utils'
import type { Product, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const categoryOptions = [
  { value: 'vegetable', label: '蔬菜', type: 'success' as const, icon: <Leaf className="w-4 h-4" /> },
  { value: 'fruit', label: '水果', type: 'warning' as const, icon: <Apple className="w-4 h-4" /> },
  { value: 'processed', label: '加工品', type: 'info' as const, icon: <Factory className="w-4 h-4" /> }
] as const

const categoryMap: Record<string, { type: 'success' | 'warning' | 'info' | 'danger' | 'pending' | 'active' | 'inactive'; text: string; icon: React.ReactNode }> = {
  vegetable: { type: 'success', text: '蔬菜', icon: <Leaf className="w-3.5 h-3.5" /> },
  fruit: { type: 'warning', text: '水果', icon: <Apple className="w-3.5 h-3.5" /> },
  processed: { type: 'info', text: '加工品', icon: <Factory className="w-3.5 h-3.5" /> }
}

const productSchema = z.object({
  code: z.string().min(1, '请输入产品编号'),
  name: z.string().min(1, '请输入产品名称'),
  category: z.enum(categoryOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择分类'
  }),
  spec: z.string().min(1, '请输入规格'),
  unit: z.string().min(1, '请输入单位'),
  price: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '参考单价不能小于0'),
  raw_material_requirements: z.string().optional(),
  process_flow: z.string().optional(),
  quality_standard: z.string().optional()
})

type ProductFormData = z.infer<typeof productSchema>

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

function EllipsisText({ text, maxLength = 20 }: { text?: string; maxLength?: number }) {
  if (!text) return <span className="text-dark-500">-</span>
  const displayText = text.length > maxLength ? text.slice(0, maxLength) + '...' : text
  return (
    <span className="text-dark-300" title={text}>
      {displayText}
    </span>
  )
}

function ProductSkeleton() {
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

export default function ProductList() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<Product>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null)

  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      code: '',
      name: '',
      category: 'vegetable',
      spec: '',
      unit: '',
      price: 0,
      raw_material_requirements: '',
      process_flow: '',
      quality_standard: ''
    }
  })

  const fetchProducts = useCallback(async (params?: ProductQueryParams) => {
    setLoading(true)
    try {
      const response = await getProducts(params)
      if (response.success && response.data) {
        setProducts(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取产品列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchProducts({ page: 1, pageSize: 10 })
  }, [fetchProducts])

  const stats = useMemo(() => {
    return {
      total: products.length,
      vegetable: products.filter((p) => p.category === 'vegetable').length,
      fruit: products.filter((p) => p.category === 'fruit').length,
      processed: products.filter((p) => p.category === 'processed').length
    }
  }, [products])

  const handlePageChange = (params: PaginationParams) => {
    fetchProducts({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      category: categoryFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchProducts({
      page: 1,
      pageSize: 10,
      category: categoryFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleCategoryFilterChange = (value: string) => {
    setCategoryFilter(value)
    fetchProducts({
      page: 1,
      pageSize: 10,
      category: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setCategoryFilter('')
    setSearchKeyword('')
    fetchProducts({ page: 1, pageSize: 10 })
  }

  const handleView = (record: Product) => {
    setViewingProduct(record)
    setDetailModalOpen(true)
  }

  const handleEdit = (record: Product) => {
    setEditingProduct(record)
    reset({
      code: record.code,
      name: record.name,
      category: record.category as (typeof categoryOptions)[number]['value'],
      spec: record.spec || '',
      unit: record.unit || '',
      price: record.price || 0,
      raw_material_requirements: record.raw_material_requirements || '',
      process_flow: record.process_flow || '',
      quality_standard: record.quality_standard || ''
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleAdd = () => {
    setEditingProduct(null)
    reset({
      code: '',
      name: '',
      category: 'vegetable',
      spec: '',
      unit: '',
      price: 0,
      raw_material_requirements: '',
      process_flow: '',
      quality_standard: ''
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleDeleteClick = (record: Product) => {
    setDeletingProduct(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = () => {
    if (!deletingProduct) return

    setDeleteLoading(true)
    setTimeout(() => {
      const filteredProducts = products.filter((p) => p.id !== deletingProduct.id)
      setProducts(filteredProducts)
      setPagination((prev) => ({
        ...prev,
        list: prev.list.filter((p) => p.id !== deletingProduct.id),
        total: filteredProducts.length
      }))
      setDeleteModalOpen(false)
      setDeletingProduct(null)
      setDeleteLoading(false)
    }, 500)
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingProduct(null)
  }

  const onSubmit = async (data: ProductFormData) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const submitData = {
        code: data.code,
        name: data.name,
        category: data.category,
        spec: data.spec,
        unit: data.unit,
        price: data.price,
        raw_material_requirements: data.raw_material_requirements || undefined,
        process_flow: data.process_flow || undefined,
        quality_standard: data.quality_standard || undefined
      }

      let response
      if (editingProduct) {
        response = await updateProduct(editingProduct.id, submitData)
      } else {
        response = await createProduct(submitData as Omit<Product, 'id' | 'created_at'>)
      }

      if (response.success && response.data) {
        setFormModalOpen(false)
        setEditingProduct(null)
        fetchProducts({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          keyword: searchKeyword || undefined
        })
      } else {
        setFormError(response.error || '保存失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '保存失败')
    } finally {
      setFormLoading(false)
    }
  }

  const columns: Column<Product>[] = [
    {
      key: 'code',
      title: '产品编号',
      dataIndex: 'code' as keyof Product,
      sortable: true,
      width: 120
    },
    {
      key: 'name',
      title: '产品名称',
      dataIndex: 'name' as keyof Product,
      sortable: true,
      width: 140
    },
    {
      key: 'category',
      title: '分类',
      dataIndex: 'category' as keyof Product,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const category = value as string
        const config = categoryMap[category] || { type: 'info' as const, text: category, icon: null }
        return (
          <StatusBadge type={config.type} text={config.text} dot>
            {config.icon}
          </StatusBadge>
        )
      }
    },
    {
      key: 'spec',
      title: '规格',
      dataIndex: 'spec' as keyof Product,
      sortable: true,
      width: 100,
      render: (value) => <span className="text-dark-300">{String(value || '-')}</span>
    },
    {
      key: 'unit',
      title: '单位',
      dataIndex: 'unit' as keyof Product,
      sortable: true,
      width: 80,
      align: 'center',
      render: (value) => <span className="text-dark-300">{String(value || '-')}</span>
    },
    {
      key: 'price',
      title: '参考单价',
      dataIndex: 'price' as keyof Product,
      sortable: true,
      width: 100,
      align: 'right',
      render: (value) => (
        <span className="font-medium text-primary-400">
          ¥{typeof value === 'number' ? value.toFixed(2) : '0.00'}
        </span>
      )
    },
    {
      key: 'raw_material_requirements',
      title: '原料需求',
      dataIndex: 'raw_material_requirements' as keyof Product,
      width: 150,
      ellipsis: true,
      render: (value) => <EllipsisText text={value as string} maxLength={15} />
    },
    {
      key: 'process_flow',
      title: '工艺流程',
      dataIndex: 'process_flow' as keyof Product,
      width: 150,
      ellipsis: true,
      render: (value) => <EllipsisText text={value as string} maxLength={15} />
    },
    {
      key: 'quality_standard',
      title: '质量标准',
      dataIndex: 'quality_standard' as keyof Product,
      width: 150,
      ellipsis: true,
      render: (value) => <EllipsisText text={value as string} maxLength={15} />
    }
  ]

  const actions: Action<Product>[] = [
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
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = categoryFilter || searchKeyword

  if (loading && products.length === 0) {
    return <ProductSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">产品管理</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={handleAdd}
        >
          <Plus className="w-4 h-4" />
          新增产品
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="产品总数"
          value={stats.total}
          icon={<Package className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
          unit="个"
        />
        <StatsCard
          title="蔬菜类"
          value={stats.vegetable}
          icon={<Leaf className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-green-500 to-green-700"
          unit="个"
        />
        <StatsCard
          title="水果类"
          value={stats.fruit}
          icon={<Apple className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
          unit="个"
        />
        <StatsCard
          title="加工类"
          value={stats.processed}
          icon={<Factory className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="个"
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
                placeholder="搜索产品编号、名称..."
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
                  {categoryFilter ? 1 : 0}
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
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 个产品
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">分类</label>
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
          </div>
        )}
      </div>

      <DataTable<Product>
        columns={columns}
        data={products}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无产品数据"
        stripe
        bordered
      />

      <Modal
        open={formModalOpen}
        title={editingProduct ? '编辑产品' : '新增产品'}
        onClose={() => setFormModalOpen(false)}
        onConfirm={handleSubmit(onSubmit)}
        confirmText={formLoading ? '保存中...' : '保存'}
        cancelText="取消"
        width="xl"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              disabled={formLoading}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={formLoading}
              className="btn-primary flex items-center gap-2"
            >
              {formLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  保存
                </>
              )}
            </button>
          </div>
        }
      >
        {formLoading && !editingProduct ? (
          <Loading size="md" text="加载中..." />
        ) : (
          <div className="space-y-4">
            {formError && (
              <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  产品编号 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入产品编号"
                  className={cn(
                    'input-field pl-10',
                    errors.code && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('code')}
                />
                {errors.code && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.code.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-primary-400" />
                  产品名称 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入产品名称"
                  className={cn(
                    'input-field pl-10',
                    errors.name && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('name')}
                />
                {errors.name && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary-400" />
                  分类 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.category && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('category')}
                >
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.category.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-primary-400" />
                  规格 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入规格"
                  className={cn(
                    'input-field pl-10',
                    errors.spec && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('spec')}
                />
                {errors.spec && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.spec.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary-400" />
                  单位 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入单位"
                  className={cn(
                    'input-field pl-10',
                    errors.unit && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('unit')}
                />
                {errors.unit && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.unit.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary-400" />
                  参考单价 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="请输入参考单价"
                  className={cn(
                    'input-field pl-10',
                    errors.price && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('price', { valueAsNumber: true })}
                />
                {errors.price && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.price.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-primary-400" />
                原料需求
              </label>
              <textarea
                rows={3}
                placeholder="请输入原料需求"
                className={cn(
                  'input-field pl-10 resize-none',
                  errors.raw_material_requirements && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('raw_material_requirements')}
              />
              {errors.raw_material_requirements && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.raw_material_requirements.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <Workflow className="w-4 h-4 text-primary-400" />
                工艺流程
              </label>
              <textarea
                rows={3}
                placeholder="请输入工艺流程"
                className={cn(
                  'input-field pl-10 resize-none',
                  errors.process_flow && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('process_flow')}
              />
              {errors.process_flow && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.process_flow.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary-400" />
                质量标准
              </label>
              <textarea
                rows={3}
                placeholder="请输入质量标准"
                className={cn(
                  'input-field pl-10 resize-none',
                  errors.quality_standard && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                )}
                {...register('quality_standard')}
              />
              {errors.quality_standard && (
                <p className="text-xs text-danger-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.quality_standard.message}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="产品详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="xl"
      >
        {viewingProduct ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <Package className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-dark-100">{viewingProduct.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge
                    type={categoryMap[viewingProduct.category || '']?.type || 'info'}
                    text={categoryMap[viewingProduct.category || '']?.text || viewingProduct.category}
                    dot
                  />
                  <span className="text-dark-400 text-sm">编号：{viewingProduct.code}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">规格</p>
                <p className="text-dark-100 font-medium">{viewingProduct.spec || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">单位</p>
                <p className="text-dark-100 font-medium">{viewingProduct.unit || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">参考单价</p>
                <p className="text-primary-400 font-semibold">
                  ¥{typeof viewingProduct.price === 'number' ? viewingProduct.price.toFixed(2) : '0.00'}
                </p>
              </div>
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <ListChecks className="w-4 h-4 text-primary-400" />
                <p className="text-sm font-medium text-dark-300">原料需求</p>
              </div>
              <p className="text-dark-200 whitespace-pre-wrap leading-relaxed">
                {viewingProduct.raw_material_requirements || '暂无'}
              </p>
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <Workflow className="w-4 h-4 text-primary-400" />
                <p className="text-sm font-medium text-dark-300">工艺流程</p>
              </div>
              <p className="text-dark-200 whitespace-pre-wrap leading-relaxed">
                {viewingProduct.process_flow || '暂无'}
              </p>
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4 text-primary-400" />
                <p className="text-sm font-medium text-dark-300">质量标准</p>
              </div>
              <p className="text-dark-200 whitespace-pre-wrap leading-relaxed">
                {viewingProduct.quality_standard || '暂无'}
              </p>
            </div>

            <div className="text-sm text-dark-400">
              创建时间：{new Date(viewingProduct.created_at).toLocaleString('zh-CN')}
            </div>
          </div>
        ) : null}
      </Modal>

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
            确定要删除产品 <span className="font-semibold text-primary-400">{deletingProduct?.name}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
