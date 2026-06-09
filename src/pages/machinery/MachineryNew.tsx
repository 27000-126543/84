import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Hash,
  Tag,
  Settings,
  Calendar,
  Navigation,
  MapPin,
  Clock,
  User as UserIcon,
  Thermometer,
  Fuel,
  Gauge,
  Activity,
  Save,
  X,
  AlertCircle,
  Loader2,
  RotateCcw,
  Wrench,
  ArrowLeft,
} from 'lucide-react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getActiveFields,
  getMachineryDetail,
  createMachinery,
  updateMachinery,
  getUsersByRole,
} from '../../services/api'
import type { Field, Machinery, User } from '../../types'
import Loading from '../../components/Loading'
import { ROUTES } from '../../routes'
import { cn } from '../../lib/utils'

const machineryTypes = [
  { value: 'tractor', label: '拖拉机' },
  { value: 'harvester', label: '收割机' },
  { value: 'planter', label: '播种机' },
  { value: 'sprayer', label: '喷雾机' },
  { value: 'irrigation', label: '灌溉设备' },
  { value: 'transport', label: '运输车' },
  { value: 'other', label: '其他' },
] as const

const statusOptions = [
  { value: 'idle', label: '待机' },
  { value: 'running', label: '运行中' },
  { value: 'maintenance', label: '维保中' },
  { value: 'offline', label: '离线' },
] as const

const machinerySchema = z.object({
  code: z.string().min(1, '请输入农机编号'),
  name: z.string().min(1, '请输入农机名称'),
  type: z.enum(machineryTypes.map((t) => t.value) as [string, ...string[]], {
    required_error: '请选择农机类型',
  }),
  model: z.string().optional(),
  manufacturer: z.string().optional(),
  purchase_date: z.string().optional(),
  status: z.enum(statusOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择状态',
  }),
  current_lat: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(-90, '纬度范围-90到90')
    .max(90, '纬度范围-90到90')
    .optional()
    .nullable(),
  current_lng: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(-180, '经度范围-180到180')
    .max(180, '经度范围-180到180')
    .optional()
    .nullable(),
  current_field_id: z.string().optional(),
  running_hours: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '运行时长不能为负数')
    .optional(),
  last_maintenance_hours: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '上次维保时长不能为负数')
    .optional(),
  maintenance_interval: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(1, '维保间隔必须大于0'),
  operator_id: z.string().optional(),
  water_temp: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(-40, '水温不能低于-40°C')
    .max(150, '水温不能高于150°C')
    .optional()
    .nullable(),
  fuel_level: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '油量不能低于0%')
    .max(100, '油量不能高于100%')
    .optional()
    .nullable(),
  rpm: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '转速不能为负数')
    .max(10000, '转速不能超过10000 RPM')
    .optional()
    .nullable(),
  speed: z
    .number({ invalid_type_error: '请输入有效数字' })
    .min(0, '速度不能为负数')
    .max(200, '速度不能超过200 km/h')
    .optional()
    .nullable(),
})

type MachineryFormData = z.infer<typeof machinerySchema>

interface TelemetryParams {
  water_temp?: number
  fuel_level?: number
  rpm?: number
  speed?: number
}

export default function MachineryNew() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryId = searchParams.get('id')
  const machineryId = id || queryId
  const isEditMode = !!machineryId

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Field[]>([])
  const [operators, setOperators] = useState<Pick<User, 'id' | 'username' | 'real_name' | 'role'>[]>([])
  const [machineryData, setMachineryData] = useState<Machinery | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<MachineryFormData>({
    resolver: zodResolver(machinerySchema),
    defaultValues: {
      code: '',
      name: '',
      type: 'tractor',
      model: '',
      manufacturer: '',
      purchase_date: '',
      status: 'idle',
      current_lat: null,
      current_lng: null,
      current_field_id: '',
      running_hours: 0,
      last_maintenance_hours: 0,
      maintenance_interval: 100,
      operator_id: '',
      water_temp: null,
      fuel_level: null,
      rpm: null,
      speed: null,
    },
  })

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const [fieldsRes, operatorsRes, machineryRes] = await Promise.all([
          getActiveFields(),
          getUsersByRole('machinery_operator' as unknown as import('../../types').RoleType),
          isEditMode && machineryId ? getMachineryDetail(machineryId) : Promise.resolve(null),
        ])

        if (fieldsRes.success && fieldsRes.data) {
          setFields(fieldsRes.data)
        }

        if (operatorsRes.success && operatorsRes.data) {
          setOperators(operatorsRes.data)
        }

        if (isEditMode && machineryRes) {
          if (machineryRes.success && machineryRes.data) {
            const data = machineryRes.data
            setMachineryData(data)

            let telemetry: TelemetryParams = {}
            if (data.current_params) {
              try {
                telemetry = JSON.parse(data.current_params)
              } catch {
                telemetry = {}
              }
            }

            reset({
              code: data.code,
              name: data.name,
              type: data.type as (typeof machineryTypes)[number]['value'],
              model: data.model || '',
              manufacturer: data.manufacturer || '',
              purchase_date: data.purchase_date?.split('T')[0] || '',
              status: data.status as (typeof statusOptions)[number]['value'],
              current_lat: data.current_lat ?? null,
              current_lng: data.current_lng ?? null,
              current_field_id: data.current_field_id || '',
              running_hours: data.running_hours || 0,
              last_maintenance_hours: data.last_maintenance_hours || 0,
              maintenance_interval: data.maintenance_interval || 100,
              operator_id: data.operator_id || '',
              water_temp: telemetry.water_temp ?? null,
              fuel_level: telemetry.fuel_level ?? null,
              rpm: telemetry.rpm ?? null,
              speed: telemetry.speed ?? null,
            })
          } else {
            setError(machineryRes.error || '加载农机数据失败')
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载数据失败')
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [machineryId, isEditMode, reset])

  const buildSubmitData = (data: MachineryFormData) => {
    const telemetry: TelemetryParams = {}
    if (data.water_temp !== null && data.water_temp !== undefined) {
      telemetry.water_temp = data.water_temp
    }
    if (data.fuel_level !== null && data.fuel_level !== undefined) {
      telemetry.fuel_level = data.fuel_level
    }
    if (data.rpm !== null && data.rpm !== undefined) {
      telemetry.rpm = data.rpm
    }
    if (data.speed !== null && data.speed !== undefined) {
      telemetry.speed = data.speed
    }

    const currentParams = Object.keys(telemetry).length > 0 ? JSON.stringify(telemetry) : undefined

    const operator = operators.find((o) => o.id === data.operator_id)

    return {
      code: data.code,
      name: data.name,
      type: data.type,
      model: data.model || undefined,
      manufacturer: data.manufacturer || undefined,
      purchase_date: data.purchase_date || undefined,
      status: data.status,
      current_lat: data.current_lat ?? undefined,
      current_lng: data.current_lng ?? undefined,
      current_field_id: data.current_field_id || undefined,
      running_hours: data.running_hours ?? 0,
      last_maintenance_hours: data.last_maintenance_hours ?? 0,
      maintenance_interval: data.maintenance_interval,
      current_params: currentParams,
      operator_id: data.operator_id || undefined,
      operator_name: operator?.real_name || operator?.username || undefined,
      next_maintenance_hours:
        (data.last_maintenance_hours ?? 0) + data.maintenance_interval,
    }
  }

  const onSubmit = async (data: MachineryFormData, saveAndReturn: boolean = false) => {
    setIsSaving(true)
    setError(null)
    try {
      const submitData = buildSubmitData(data)

      let response
      if (isEditMode && machineryId) {
        response = await updateMachinery(machineryId, submitData)
      } else {
        response = await createMachinery(submitData as Omit<Machinery, 'id' | 'created_at' | 'updated_at'>)
      }

      if (response.success && response.data) {
        if (saveAndReturn) {
          navigate(ROUTES.MACHINERY_LIST)
        } else if (isEditMode) {
          navigate(ROUTES.MACHINERY_DETAIL.replace(':id', response.data.id))
        } else {
          navigate(ROUTES.MACHINERY_LIST)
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
    if (isEditMode && machineryId) {
      navigate(ROUTES.MACHINERY_DETAIL.replace(':id', machineryId))
    } else {
      navigate(ROUTES.MACHINERY_LIST)
    }
  }

  if (isLoading) {
    return <Loading text={isEditMode ? '加载农机数据...' : '加载中...'} />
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
            {isEditMode ? '编辑农机' : '新增农机'}
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            {isEditMode ? '修改农机的基本信息和属性' : '创建新的农机记录'}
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
              <Settings className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">基本信息</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  农机编号 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入农机编号"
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
                  农机名称 <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入农机名称"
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
                  <Settings className="w-4 h-4 text-primary-400" />
                  农机类型 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.type && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('type')}
                >
                  {machineryTypes.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
                {errors.type && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.type.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-primary-400" />
                  型号
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入型号"
                    className={cn(
                      'input-field pl-10',
                      errors.model && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('model')}
                  />
                  <Settings className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.model && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.model.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-primary-400" />
                  生产厂家
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入生产厂家"
                    className={cn(
                      'input-field pl-10',
                      errors.manufacturer && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('manufacturer')}
                  />
                  <Settings className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.manufacturer && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.manufacturer.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-400" />
                  购买日期
                </label>
                <div className="relative">
                  <input
                    type="date"
                    className={cn(
                      'input-field pl-10',
                      errors.purchase_date && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('purchase_date')}
                  />
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.purchase_date && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.purchase_date.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-primary-400" />
                  维保间隔（小时） <span className="text-danger-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="1"
                    min="1"
                    placeholder="请输入维保间隔"
                    className={cn(
                      'input-field pl-10',
                      errors.maintenance_interval && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('maintenance_interval', { valueAsNumber: true })}
                  />
                  <Wrench className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.maintenance_interval && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.maintenance_interval.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <Activity className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">状态信息</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary-400" />
                  当前状态
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.status && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('status')}
                >
                  {statusOptions.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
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

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary-400" />
                  当前地块
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.current_field_id && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('current_field_id')}
                >
                  <option value="">请选择地块</option>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name}
                    </option>
                  ))}
                </select>
                {errors.current_field_id && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.current_field_id.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-primary-400" />
                  当前纬度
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
                      errors.current_lat && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('current_lat', { valueAsNumber: true })}
                  />
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.current_lat && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.current_lat.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-primary-400" />
                  当前经度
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
                      errors.current_lng && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('current_lng', { valueAsNumber: true })}
                  />
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.current_lng && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.current_lng.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <Clock className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">运行信息</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary-400" />
                  运行时长（小时）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="请输入运行时长"
                    className={cn(
                      'input-field pl-10',
                      errors.running_hours && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('running_hours', { valueAsNumber: true })}
                  />
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.running_hours && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.running_hours.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-primary-400" />
                  上次维保时长（小时）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="请输入上次维保时长"
                    className={cn(
                      'input-field pl-10',
                      errors.last_maintenance_hours && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('last_maintenance_hours', { valueAsNumber: true })}
                  />
                  <Wrench className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.last_maintenance_hours && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.last_maintenance_hours.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <UserIcon className="w-4 h-4 text-primary-400" />
                  操作员
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.operator_id && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('operator_id')}
                >
                  <option value="">请选择操作员</option>
                  {operators.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.real_name || op.username}
                    </option>
                  ))}
                </select>
                {errors.operator_id && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.operator_id.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-6">
              <Activity className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold text-dark-100">实时遥测参数（可选）</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-danger-400" />
                  水温（°C）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="-40"
                    max="150"
                    placeholder="请输入水温"
                    className={cn(
                      'input-field pl-10',
                      errors.water_temp && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('water_temp', { valueAsNumber: true })}
                  />
                  <Thermometer className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.water_temp && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.water_temp.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Fuel className="w-4 h-4 text-warning-400" />
                  油量（%）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    placeholder="请输入油量"
                    className={cn(
                      'input-field pl-10',
                      errors.fuel_level && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('fuel_level', { valueAsNumber: true })}
                  />
                  <Fuel className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.fuel_level && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.fuel_level.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-primary-400" />
                  转速（RPM）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="10000"
                    placeholder="请输入转速"
                    className={cn(
                      'input-field pl-10',
                      errors.rpm && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('rpm', { valueAsNumber: true })}
                  />
                  <Gauge className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.rpm && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.rpm.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-secondary-400" />
                  速度（km/h）
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="200"
                    placeholder="请输入速度"
                    className={cn(
                      'input-field pl-10',
                      errors.speed && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('speed', { valueAsNumber: true })}
                  />
                  <Activity className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.speed && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.speed.message}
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
