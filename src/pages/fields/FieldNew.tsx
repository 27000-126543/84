import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  MapPin,
  Ruler,
  Droplets,
  Thermometer,
  Sprout,
  Calendar,
  Navigation,
  FileText,
  Save,
  X,
  AlertCircle,
  Loader2,
  Hash,
  Tag,
} from 'lucide-react'
import { useParams, useNavigate } from 'react-router-dom'
import { getCrops, getField, createField, updateField } from '../../services/api'
import type { Field, Crop } from '../../types'
import Loading from '../../components/Loading'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'

const areaUnits = ['亩', '公顷', '平方米'] as const
const soilFertilityLevels = ['优', '良', '中', '差'] as const
const soilTypes = ['壤土', '砂土', '粘土', '砂壤土', '粘壤土', '粉砂土', '其他'] as const

const fieldSchema = z.object({
  code: z.string().min(1, '请输入地块编号'),
  name: z.string().min(1, '请输入地块名称'),
  area: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0.01, '面积必须大于0'),
  unit: z.enum(areaUnits, { required_error: '请选择面积单位' }),
  soil_fertility: z.enum(soilFertilityLevels, {
    required_error: '请选择土壤肥力',
  }),
  soil_type: z.enum(soilTypes, { required_error: '请选择土壤类型' }),
  ph_value: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(4, 'pH值不能小于4')
    .max(10, 'pH值不能大于10'),
  crop_id: z.string().optional(),
  planting_date: z.string().optional(),
  expected_harvest_date: z.string().optional(),
  location_lat: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(-90, '纬度范围-90到90')
    .max(90, '纬度范围-90到90')
    .optional()
    .nullable(),
  location_lng: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(-180, '经度范围-180到180')
    .max(180, '经度范围-180到180')
    .optional()
    .nullable(),
  notes: z.string().optional(),
})

type FieldFormData = z.infer<typeof fieldSchema>

export default function FieldNew() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEditMode = !!id

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [crops, setCrops] = useState<Crop[]>([])
  const [fieldData, setFieldData] = useState<Field | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FieldFormData>({
    resolver: zodResolver(fieldSchema),
    defaultValues: {
      code: '',
      name: '',
      area: 0,
      unit: '亩',
      soil_fertility: '良',
      soil_type: '壤土',
      ph_value: 7,
      crop_id: '',
      planting_date: '',
      expected_harvest_date: '',
      location_lat: null,
      location_lng: null,
      notes: '',
    },
  })

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const [cropsRes, fieldRes] = await Promise.all([
          getCrops(),
          isEditMode && id ? getField(id) : Promise.resolve(null),
        ])

        if (cropsRes.success && cropsRes.data) {
          setCrops(cropsRes.data)
        }

        if (isEditMode && fieldRes) {
          if (fieldRes.success && fieldRes.data) {
            const data = fieldRes.data
            setFieldData(data)
            reset({
              code: data.code,
              name: data.name,
              area: data.area,
              unit: data.unit as (typeof areaUnits)[number],
              soil_fertility: data.soil_fertility as (typeof soilFertilityLevels)[number],
              soil_type: (data.soil_type as (typeof soilTypes)[number]) || '壤土',
              ph_value: data.ph_value || 7,
              crop_id: data.crop_id || '',
              planting_date: data.planting_date?.split('T')[0] || '',
              expected_harvest_date: data.expected_harvest_date?.split('T')[0] || '',
              location_lat: data.location_lat ?? null,
              location_lng: data.location_lng ?? null,
              notes: data.notes || '',
            })
          } else {
            setError(fieldRes.error || '加载地块数据失败')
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

  const onSubmit = async (data: FieldFormData) => {
    setIsSaving(true)
    setError(null)
    try {
      const submitData = {
        code: data.code,
        name: data.name,
        area: data.area,
        unit: data.unit,
        soil_fertility: data.soil_fertility,
        soil_type: data.soil_type,
        ph_value: data.ph_value,
        crop_id: data.crop_id || undefined,
        crop_name:
          data.crop_id && crops.length > 0
            ? crops.find((c) => c.id === data.crop_id)?.name
            : undefined,
        planting_date: data.planting_date || undefined,
        expected_harvest_date: data.expected_harvest_date || undefined,
        status: fieldData?.status || 'active',
        location_lat: data.location_lat ?? undefined,
        location_lng: data.location_lng ?? undefined,
        notes: data.notes || undefined,
      }

      let response
      if (isEditMode && id) {
        response = await updateField(id, submitData)
      } else {
        response = await createField(submitData)
      }

      if (response.success) {
        navigate(ROUTES.FIELDS_LIST)
      } else {
        setError(response.error || '保存失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    navigate(ROUTES.FIELDS_LIST)
  }

  if (isLoading) {
    return <Loading text={isEditMode ? '加载地块数据...' : '加载中...'} />
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">
            {isEditMode ? '编辑地块' : '新增地块'}
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            {isEditMode ? '修改地块的基本信息和属性' : '创建新的地块记录'}
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-6 status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="flex-1 flex flex-col">
        <div className="flex-1 overflow-y-auto scrollbar-thin pr-2">
          <div className="glass-card p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  地块编号 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入地块编号"
                    className={cn(
                      'input-field pl-10',
                      errors.code && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('code')}
                  />
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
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
                  地块名称 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入地块名称"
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
                  <Ruler className="w-4 h-4 text-primary-400" />
                  面积 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入面积"
                    className={cn(
                      'input-field pl-10',
                      errors.area && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('area', { valueAsNumber: true })}
                  />
                  <Ruler className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.area && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.area.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-primary-400" />
                  面积单位 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.unit && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('unit')}
                >
                  {areaUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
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
                  <Droplets className="w-4 h-4 text-primary-400" />
                  土壤肥力 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.soil_fertility && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('soil_fertility')}
                >
                  {soilFertilityLevels.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
                {errors.soil_fertility && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_fertility.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary-400" />
                  土壤类型 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.soil_type && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('soil_type')}
                >
                  {soilTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                {errors.soil_type && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_type.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-primary-400" />
                  pH值 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="4"
                    max="10"
                    placeholder="请输入pH值 (4-10)"
                    className={cn(
                      'input-field pl-10',
                      errors.ph_value && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('ph_value', { valueAsNumber: true })}
                  />
                  <Thermometer className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.ph_value && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.ph_value.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-primary-400" />
                  种植作物
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.crop_id && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('crop_id')}
                >
                  <option value="">请选择作物</option>
                  {crops.map((crop) => (
                    <option key={crop.id} value={crop.id}>
                      {crop.name}
                    </option>
                  ))}
                </select>
                {errors.crop_id && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.crop_id.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  种植日期
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.planting_date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('planting_date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.planting_date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.planting_date.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  预计收获日期
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.expected_harvest_date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('expected_harvest_date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.expected_harvest_date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.expected_harvest_date.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-primary-400" />
                  纬度
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.000001"
                    min="-90"
                    max="90"
                    placeholder="请输入纬度 (-90 ~ 90)"
                    className={cn(
                      'input-field pl-10',
                      errors.location_lat && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('location_lat', { valueAsNumber: true })}
                  />
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.location_lat && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.location_lat.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-primary-400" />
                  经度
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.000001"
                    min="-180"
                    max="180"
                    placeholder="请输入经度 (-180 ~ 180)"
                    className={cn(
                      'input-field pl-10',
                      errors.location_lng && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('location_lng', { valueAsNumber: true })}
                  />
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.location_lng && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.location_lng.message}
                  </p>
                )}
              </div>

              <div className="space-y-2 lg:col-span-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary-400" />
                  备注
                </label>
                <div className="relative">
                  <textarea
                    rows={4}
                    placeholder="请输入备注信息"
                    className={cn(
                      'input-field pl-10 resize-none',
                      errors.notes && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('notes')}
                  />
                  <FileText className="absolute left-3 top-3 w-4 h-4 text-dark-500" />
                </div>
                {errors.notes && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.notes.message}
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
            type="submit"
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
