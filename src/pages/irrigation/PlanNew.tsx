import { useState, useEffect } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  MapPin,
  Calendar,
  Droplets,
  Clock,
  Sprout,
  Thermometer,
  Wind,
  CloudRain,
  Droplet,
  Leaf,
  Beaker,
  Plus,
  Trash2,
  Save,
  X,
  AlertCircle,
  Loader2,
  Send,
  FileText,
} from 'lucide-react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getActiveFields,
  getCrops,
  getIrrigationPlan,
  createIrrigationPlan,
  updateIrrigationPlan,
} from '../../services/api'
import type { Field, Crop, IrrigationPlan } from '../../types'
import Loading from '../../components/Loading'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'

const growthStages = [
  '播种期',
  '发芽期',
  '幼苗期',
  '分蘖期',
  '拔节期',
  '抽穗期',
  '开花期',
  '灌浆期',
  '成熟期',
  '收获期',
] as const

const fertilizerUnits = ['千克', '公斤', '吨', '升', '毫升'] as const

const fertilizerSchema = z.object({
  name: z.string().min(1, '请输入肥料名称'),
  amount: z.number({ invalid_type_error: '请输入有效数字' }).min(0, '用量不能小于0'),
  unit: z.enum(fertilizerUnits, { required_error: '请选择单位' }),
})

const weatherDataSchema = z.object({
  temperature: z.number({ invalid_type_error: '请输入有效数字' }).optional(),
  precipitation_probability: z.number({ invalid_type_error: '请输入有效数字' }).min(0).max(100).optional(),
  humidity: z.number({ invalid_type_error: '请输入有效数字' }).min(0).max(100).optional(),
  wind_speed: z.number({ invalid_type_error: '请输入有效数字' }).min(0).optional(),
})

const soilDataSchema = z.object({
  moisture: z.number({ invalid_type_error: '请输入有效数字' }).min(0).max(100).optional(),
  temperature: z.number({ invalid_type_error: '请输入有效数字' }).optional(),
  nitrogen: z.number({ invalid_type_error: '请输入有效数字' }).min(0).optional(),
  phosphorus: z.number({ invalid_type_error: '请输入有效数字' }).min(0).optional(),
  potassium: z.number({ invalid_type_error: '请输入有效数字' }).min(0).optional(),
})

const planSchema = z.object({
  field_id: z.string().min(1, '请选择地块'),
  date: z.string().min(1, '请选择灌溉日期'),
  irrigation_amount: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '灌溉量不能小于0'),
  irrigation_start_time: z.string().optional(),
  irrigation_end_time: z.string().optional(),
  fertilizers: z.array(fertilizerSchema).optional(),
  weather_data: weatherDataSchema.optional(),
  soil_data: soilDataSchema.optional(),
  growth_stage: z.string().optional(),
  notes: z.string().optional(),
})

type PlanFormData = z.infer<typeof planSchema>
type FertilizerItem = z.infer<typeof fertilizerSchema>

interface WeatherData {
  temperature?: number
  precipitation_probability?: number
  humidity?: number
  wind_speed?: number
}

interface SoilData {
  moisture?: number
  temperature?: number
  nitrogen?: number
  phosphorus?: number
  potassium?: number
}

export default function PlanNew() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEditMode = !!id

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Field[]>([])
  const [crops, setCrops] = useState<Crop[]>([])
  const [planData, setPlanData] = useState<IrrigationPlan | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors },
  } = useForm<PlanFormData>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      field_id: '',
      date: '',
      irrigation_amount: 0,
      irrigation_start_time: '',
      irrigation_end_time: '',
      fertilizers: [],
      weather_data: {
        temperature: undefined,
        precipitation_probability: undefined,
        humidity: undefined,
        wind_speed: undefined,
      },
      soil_data: {
        moisture: undefined,
        temperature: undefined,
        nitrogen: undefined,
        phosphorus: undefined,
        potassium: undefined,
      },
      growth_stage: '',
      notes: '',
    },
  })

  const { fields: fertilizerFields, append, remove } = useFieldArray({
    control,
    name: 'fertilizers',
  })

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const [fieldsRes, cropsRes, planRes] = await Promise.all([
          getActiveFields(),
          getCrops(),
          isEditMode && id ? getIrrigationPlan(id) : Promise.resolve(null),
        ])

        if (fieldsRes.success && fieldsRes.data) {
          setFields(fieldsRes.data)
        }

        if (cropsRes.success && cropsRes.data) {
          setCrops(cropsRes.data)
        }

        if (isEditMode && planRes) {
          if (planRes.success && planRes.data) {
            const data = planRes.data
            setPlanData(data)

            let fertilizers: FertilizerItem[] = []
            if (data.fertilizers) {
              try {
                fertilizers = JSON.parse(data.fertilizers)
              } catch {
                fertilizers = []
              }
            }

            let weatherData: WeatherData = {}
            if (data.weather_data) {
              try {
                weatherData = JSON.parse(data.weather_data)
              } catch {
                weatherData = {}
              }
            }

            let soilData: SoilData = {}
            if (data.soil_data) {
              try {
                soilData = JSON.parse(data.soil_data)
              } catch {
                soilData = {}
              }
            }

            reset({
              field_id: data.field_id,
              date: data.date.split('T')[0],
              irrigation_amount: data.irrigation_amount,
              irrigation_start_time: data.irrigation_start_time || '',
              irrigation_end_time: data.irrigation_end_time || '',
              fertilizers,
              weather_data: {
                temperature: weatherData.temperature,
                precipitation_probability: weatherData.precipitation_probability,
                humidity: weatherData.humidity,
                wind_speed: weatherData.wind_speed,
              },
              soil_data: {
                moisture: soilData.moisture,
                temperature: soilData.temperature,
                nitrogen: soilData.nitrogen,
                phosphorus: soilData.phosphorus,
                potassium: soilData.potassium,
              },
              growth_stage: data.growth_stage || '',
              notes: data.notes || '',
            })
          } else {
            setError(planRes.error || '加载灌溉方案数据失败')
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

  const handleAddFertilizer = () => {
    append({
      name: '',
      amount: 0,
      unit: '千克',
    })
  }

  const handleRemoveFertilizer = (index: number) => {
    remove(index)
  }

  const prepareSubmitData = (data: PlanFormData) => {
    const selectedField = fields.find((f) => f.id === data.field_id)

    return {
      field_id: data.field_id,
      field_name: selectedField?.name || '',
      date: data.date,
      irrigation_amount: data.irrigation_amount,
      irrigation_start_time: data.irrigation_start_time || undefined,
      irrigation_end_time: data.irrigation_end_time || undefined,
      fertilizers: data.fertilizers && data.fertilizers.length > 0
        ? JSON.stringify(data.fertilizers)
        : undefined,
      weather_data: data.weather_data
        ? JSON.stringify(data.weather_data)
        : undefined,
      soil_data: data.soil_data
        ? JSON.stringify(data.soil_data)
        : undefined,
      growth_stage: data.growth_stage || undefined,
      notes: data.notes || undefined,
    }
  }

  const onSubmit = async (data: PlanFormData) => {
    setIsSaving(true)
    setError(null)
    try {
      const submitData = prepareSubmitData(data)

      let response
      if (isEditMode && id) {
        response = await updateIrrigationPlan(id, submitData)
      } else {
        response = await createIrrigationPlan(submitData)
      }

      if (response.success) {
        navigate(ROUTES.IRRIGATION_PLANS)
      } else {
        setError(response.error || '保存失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setIsSaving(false)
    }
  }

  const onSubmitAndApprove = async (data: PlanFormData) => {
    setIsSaving(true)
    setError(null)
    try {
      const submitData = prepareSubmitData(data)

      let response
      if (isEditMode && id) {
        response = await updateIrrigationPlan(id, {
          ...submitData,
          status: 'pending',
        })
      } else {
        response = await createIrrigationPlan(submitData)
        if (response.success && response.data) {
          response = await updateIrrigationPlan(response.data.id, {
            status: 'pending',
          })
        }
      }

      if (response.success) {
        navigate(ROUTES.IRRIGATION_PLANS)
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
    navigate(ROUTES.IRRIGATION_PLANS)
  }

  if (isLoading) {
    return <Loading text={isEditMode ? '加载灌溉方案数据...' : '加载中...'} />
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">
            {isEditMode ? '编辑灌溉方案' : '新增灌溉方案'}
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            {isEditMode ? '修改灌溉施肥方案的详细信息' : '创建新的灌溉施肥方案'}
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
            <h2 className="text-lg font-semibold text-dark-100 mb-4 flex items-center gap-2">
              <Droplets className="w-5 h-5 text-primary-400" />
              基本信息
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary-400" />
                  选择地块 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.field_id && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('field_id')}
                >
                  <option value="">请选择地块</option>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name} ({field.area}{field.unit})
                    </option>
                  ))}
                </select>
                {errors.field_id && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.field_id.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  灌溉日期 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.date.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-primary-400" />
                  灌溉量 (立方米/亩) <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入灌溉量"
                    className={cn(
                      'input-field pl-10',
                      errors.irrigation_amount && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('irrigation_amount', { valueAsNumber: true })}
                  />
                  <Droplets className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.irrigation_amount && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.irrigation_amount.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-primary-400" />
                  生长阶段
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.growth_stage && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('growth_stage')}
                >
                  <option value="">请选择生长阶段</option>
                  {growthStages.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
                {errors.growth_stage && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.growth_stage.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary-400" />
                  开始时间
                </label>
                <div className="relative">
                  <input
                    type="time"
                    className={cn(
                      'input-field pl-10',
                      errors.irrigation_start_time && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('irrigation_start_time')}
                  />
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.irrigation_start_time && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.irrigation_start_time.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary-400" />
                  结束时间
                </label>
                <div className="relative">
                  <input
                    type="time"
                    className={cn(
                      'input-field pl-10',
                      errors.irrigation_end_time && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('irrigation_end_time')}
                  />
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.irrigation_end_time && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.irrigation_end_time.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-dark-100 flex items-center gap-2">
                <Beaker className="w-5 h-5 text-primary-400" />
                施肥信息
              </h2>
              <button
                type="button"
                onClick={handleAddFertilizer}
                className="btn-secondary flex items-center gap-2 text-sm py-2"
              >
                <Plus className="w-4 h-4" />
                添加肥料
              </button>
            </div>

            {fertilizerFields.length === 0 ? (
              <div className="text-center py-8 text-dark-500">
                <Beaker className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>暂无施肥信息，点击右上角"添加肥料"按钮添加</p>
              </div>
            ) : (
              <div className="space-y-3">
                {fertilizerFields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end p-4 bg-dark-800/50 rounded-lg"
                  >
                    <div className="md:col-span-5 space-y-2">
                      <label className="text-sm font-medium text-dark-300">
                        肥料名称 <span className="text-danger-400">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="请输入肥料名称"
                        className={cn(
                          'input-field',
                          errors.fertilizers?.[index]?.name &&
                            'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                        )}
                        {...register(`fertilizers.${index}.name`)}
                      />
                      {errors.fertilizers?.[index]?.name && (
                        <p className="text-xs text-danger-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {errors.fertilizers[index]?.name?.message}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-3 space-y-2">
                      <label className="text-sm font-medium text-dark-300">
                        用量 <span className="text-danger-400">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="用量"
                        className={cn(
                          'input-field',
                          errors.fertilizers?.[index]?.amount &&
                            'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                        )}
                        {...register(`fertilizers.${index}.amount`, { valueAsNumber: true })}
                      />
                      {errors.fertilizers?.[index]?.amount && (
                        <p className="text-xs text-danger-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {errors.fertilizers[index]?.amount?.message}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-3 space-y-2">
                      <label className="text-sm font-medium text-dark-300">
                        单位 <span className="text-danger-400">*</span>
                      </label>
                      <select
                        className={cn(
                          'select-field',
                          errors.fertilizers?.[index]?.unit &&
                            'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                        )}
                        {...register(`fertilizers.${index}.unit`)}
                      >
                        {fertilizerUnits.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                      {errors.fertilizers?.[index]?.unit && (
                        <p className="text-xs text-danger-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {errors.fertilizers[index]?.unit?.message}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveFertilizer(index)}
                        className="btn-danger flex items-center gap-2 py-2 px-3"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-dark-100 mb-4 flex items-center gap-2">
              <CloudRain className="w-5 h-5 text-primary-400" />
              气象数据
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-primary-400" />
                  温度 (°C)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="请输入温度"
                    className={cn(
                      'input-field pl-10',
                      errors.weather_data?.temperature &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('weather_data.temperature', { valueAsNumber: true })}
                  />
                  <Thermometer className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.weather_data?.temperature && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.weather_data.temperature?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <CloudRain className="w-4 h-4 text-primary-400" />
                  降水概率 (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    placeholder="0-100"
                    className={cn(
                      'input-field pl-10',
                      errors.weather_data?.precipitation_probability &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('weather_data.precipitation_probability', { valueAsNumber: true })}
                  />
                  <CloudRain className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.weather_data?.precipitation_probability && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.weather_data.precipitation_probability?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-primary-400" />
                  湿度 (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    placeholder="0-100"
                    className={cn(
                      'input-field pl-10',
                      errors.weather_data?.humidity &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('weather_data.humidity', { valueAsNumber: true })}
                  />
                  <Droplet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.weather_data?.humidity && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.weather_data.humidity?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Wind className="w-4 h-4 text-primary-400" />
                  风速 (m/s)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="请输入风速"
                    className={cn(
                      'input-field pl-10',
                      errors.weather_data?.wind_speed &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('weather_data.wind_speed', { valueAsNumber: true })}
                  />
                  <Wind className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.weather_data?.wind_speed && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.weather_data.wind_speed?.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-dark-100 mb-4 flex items-center gap-2">
              <Leaf className="w-5 h-5 text-primary-400" />
              土壤数据
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-primary-400" />
                  土壤湿度 (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    placeholder="0-100"
                    className={cn(
                      'input-field pl-10',
                      errors.soil_data?.moisture &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('soil_data.moisture', { valueAsNumber: true })}
                  />
                  <Droplet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.soil_data?.moisture && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_data.moisture?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-primary-400" />
                  土壤温度 (°C)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="请输入土壤温度"
                    className={cn(
                      'input-field pl-10',
                      errors.soil_data?.temperature &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('soil_data.temperature', { valueAsNumber: true })}
                  />
                  <Thermometer className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.soil_data?.temperature && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_data.temperature?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Beaker className="w-4 h-4 text-primary-400" />
                  氮含量 (mg/kg)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入氮含量"
                    className={cn(
                      'input-field pl-10',
                      errors.soil_data?.nitrogen &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('soil_data.nitrogen', { valueAsNumber: true })}
                  />
                  <Beaker className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.soil_data?.nitrogen && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_data.nitrogen?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Beaker className="w-4 h-4 text-primary-400" />
                  磷含量 (mg/kg)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入磷含量"
                    className={cn(
                      'input-field pl-10',
                      errors.soil_data?.phosphorus &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('soil_data.phosphorus', { valueAsNumber: true })}
                  />
                  <Beaker className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.soil_data?.phosphorus && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_data.phosphorus?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2 lg:col-span-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Beaker className="w-4 h-4 text-primary-400" />
                  钾含量 (mg/kg)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="请输入钾含量"
                    className={cn(
                      'input-field pl-10',
                      errors.soil_data?.potassium &&
                        'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('soil_data.potassium', { valueAsNumber: true })}
                  />
                  <Beaker className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.soil_data?.potassium && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.soil_data.potassium?.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-dark-100 mb-4 flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary-400" />
              备注
            </h2>
            <div className="space-y-2">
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
            onClick={handleSubmit(onSubmit)}
            disabled={isSaving}
            className="btn-secondary flex items-center gap-2"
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
          <button
            type="button"
            onClick={handleSubmit(onSubmitAndApprove)}
            disabled={isSaving}
            className="btn-primary flex items-center gap-2"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                提交中...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                保存并提交审批
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
