import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Hash,
  Tag,
  Package,
  Scale,
  MapPin,
  Calendar,
  Building2,
  Activity,
  Save,
  X,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Layers,
  AlertTriangle,
  Clock,
  Truck,
} from 'lucide-react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getInventoryItem,
  createInventoryItem,
  updateInventoryItem,
} from '../../services/api'
import type { InventoryItem } from '../../types'
import Loading from '../../components/Loading'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'

const categoryOptions = [
  { value: 'seed', label: '种子' },
  { value: 'fertilizer', label: '肥料' },
  { value: 'pesticide', label: '农药' },
  { value: 'feed', label: '饲料' },
  { value: 'fuel', label: '燃油' },
  { value: 'raw_material', label: '原料' },
  { value: 'finished_goods', label: '成品' },
  { value: 'spare_parts', label: '备件' },
  { value: 'other', label: '其他' },
] as const

const unitOptions = [
  { value: 'kg', label: '公斤 (kg)' },
  { value: 'g', label: '克 (g)' },
  { value: 'ton', label: '吨 (ton)' },
  { value: 'm³', label: '立方米 (m³)' },
  { value: 'L', label: '升 (L)' },
  { value: 'piece', label: '件' },
  { value: 'bag', label: '袋' },
  { value: 'box', label: '箱' },
  { value: 'bottle', label: '瓶' },
  { value: 'other', label: '其他' },
] as const

const statusOptions = [
  { value: 'normal', label: '正常' },
  { value: 'low_stock', label: '库存不足' },
  { value: 'out_of_stock', label: '缺货' },
  { value: 'expired', label: '过期' },
] as const

const itemSchema = z.object({
  sku: z.string().min(1, '请输入SKU编码'),
  name: z.string().min(1, '请输入物料名称'),
  category: z.enum(categoryOptions.map((c) => c.value) as [string, ...string[]], {
    required_error: '请选择分类',
  }),
  unit: z.enum(unitOptions.map((u) => u.value) as [string, ...string[]], {
    required_error: '请选择单位',
  }),
  quantity: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '当前库存不能为负数')
    .optional(),
  reserved_quantity: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '预留库存不能为负数')
    .optional(),
  safety_stock: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '安全库存不能为负数'),
  location: z.string().optional(),
  batch_no: z.string().optional(),
  production_date: z.string().optional(),
  expiry_date: z.string().optional(),
  supplier: z.string().optional(),
  status: z.enum(statusOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择状态',
  }),
})

type ItemFormData = z.infer<typeof itemSchema>

export default function ItemNew() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEditMode = !!id

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [itemData, setItemData] = useState<InventoryItem | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ItemFormData>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      sku: '',
      name: '',
      category: 'seed',
      unit: 'kg',
      quantity: 0,
      reserved_quantity: 0,
      safety_stock: 0,
      location: '',
      batch_no: '',
      production_date: '',
      expiry_date: '',
      supplier: '',
      status: 'normal',
    },
  })

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        if (isEditMode && id) {
          const response = await getInventoryItem(id)
          if (response.success && response.data) {
            const data = response.data
            setItemData(data)
            reset({
              sku: data.sku,
              name: data.name,
              category: data.category as (typeof categoryOptions)[number]['value'],
              unit: data.unit as (typeof unitOptions)[number]['value'],
              quantity: data.quantity || 0,
              reserved_quantity: data.reserved_quantity || 0,
              safety_stock: data.safety_stock || 0,
              location: data.location || '',
              batch_no: data.batch_no || '',
              production_date: data.production_date?.split('T')[0] || '',
              expiry_date: data.expiry_date?.split('T')[0] || '',
              supplier: data.supplier || '',
              status: data.status as (typeof statusOptions)[number]['value'],
            })
          } else {
            setError(response.error || '加载物料数据失败')
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载数据失败')
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [id, isEditMode, reset])

  const buildSubmitData = (data: ItemFormData) => {
    return {
      sku: data.sku,
      name: data.name,
      category: data.category,
      unit: data.unit,
      quantity: data.quantity ?? 0,
      reserved_quantity: data.reserved_quantity ?? 0,
      safety_stock: data.safety_stock,
      location: data.location || undefined,
      batch_no: data.batch_no || undefined,
      production_date: data.production_date || undefined,
      expiry_date: data.expiry_date || undefined,
      supplier: data.supplier || undefined,
      status: data.status,
    }
  }

  const onSubmit = async (data: ItemFormData, saveAndReturn: boolean = true) => {
    setIsSaving(true)
    setError(null)
    try {
      const submitData = buildSubmitData(data)

      let response
      if (isEditMode && id) {
        response = await updateInventoryItem(id, submitData)
      } else {
        response = await createInventoryItem(submitData)
      }

      if (response.success) {
        if (saveAndReturn || !isEditMode) {
          navigate(ROUTES.INVENTORY_ITEMS)
        }
      } else {
        setError(response.error || '保存失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setIsSaving(false)
    }
  }

  const handleSave = handleSubmit((data) => onSubmit(data, false))
  const handleSaveAndReturn = handleSubmit((data) => onSubmit(data, true))

  const handleCancel = () => {
    navigate(ROUTES.INVENTORY_ITEMS)
  }

  if (isLoading) {
    return <Loading text={isEditMode ? '加载物料数据...' : '加载中...'} />
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <div>
          <button
            onClick={handleCancel}
            className="flex items-center gap-1 text-sm text-dark-400 hover:text-primary-400 transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回</span>
          </button>
          <h1 className="text-2xl font-bold text-dark-100">
            {isEditMode ? '编辑物料' : '新增物料'}
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            {isEditMode ? '修改物料的基本信息和属性' : '创建新的物料记录'}
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-6 status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form className="flex-1 flex flex-col">
        <div className="flex-1 overflow-y-auto scrollbar-thin pr-2 space-y-6">
          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <Package className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">基本信息</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  SKU编码 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入SKU编码"
                    className={cn(
                      'input-field pl-10',
                      errors.sku && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('sku')}
                  />
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.sku && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.sku.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-primary-400" />
                  物料名称 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入物料名称"
                    className={cn(
                      'input-field pl-10',
                      errors.name && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('name')}
                  />
                  <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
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
                  <Scale className="w-4 h-4 text-primary-400" />
                  单位 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.unit && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('unit')}
                >
                  {unitOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.unit && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.unit.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary-400" />
                  当前库存
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入当前库存"
                    className={cn(
                      'input-field pl-10',
                      errors.quantity && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('quantity', { valueAsNumber: true })}
                  />
                  <Package className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.quantity && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.quantity.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary-400" />
                  预留库存
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入预留库存"
                    className={cn(
                      'input-field pl-10',
                      errors.reserved_quantity && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('reserved_quantity', { valueAsNumber: true })}
                  />
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.reserved_quantity && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.reserved_quantity.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-primary-400" />
                  安全库存 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入安全库存"
                    className={cn(
                      'input-field pl-10',
                      errors.safety_stock && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('safety_stock', { valueAsNumber: true })}
                  />
                  <AlertTriangle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.safety_stock && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.safety_stock.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary-400" />
                  状态
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.status && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('status')}
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.status && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.status.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <MapPin className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">位置信息</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary-400" />
                  仓库位置
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入仓库位置"
                    className={cn(
                      'input-field pl-10',
                      errors.location && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('location')}
                  />
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.location && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.location.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  批次号
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入批次号"
                    className={cn(
                      'input-field pl-10',
                      errors.batch_no && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('batch_no')}
                  />
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.batch_no && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.batch_no.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  生产日期
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.production_date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('production_date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.production_date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.production_date.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  有效期
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.expiry_date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('expiry_date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.expiry_date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.expiry_date.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <Building2 className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">供应商信息</h2>
            </div>
            <div className="grid grid-cols-1 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-primary-400" />
                  供应商名称
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入供应商名称"
                    className={cn(
                      'input-field pl-10',
                      errors.supplier && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('supplier')}
                  />
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.supplier && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.supplier.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-dark-700 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isSaving}
            className="btn-secondary flex items-center gap-2"
          >
            <X className="w-4 h-4" />
            取消
          </button>
          <button
            type="button"
            onClick={handleSaveAndReturn}
            disabled={isSaving}
            className="btn-secondary flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            保存并返回
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="btn-primary flex items-center gap-2"
          >
            {isSaving ? (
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
      </form>
    </div>
  )
}
