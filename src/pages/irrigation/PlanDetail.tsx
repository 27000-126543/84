import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  useParams,
  useNavigate,
} from 'react-router-dom'
import {
  Edit,
  Trash2,
  Droplets,
  Calendar,
  Clock,
  MapPin,
  Sprout,
  Thermometer,
  Wind,
  CloudRain,
  Sun,
  Cloud,
  Beaker,
  Leaf,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Check,
  X,
  FileText,
  BarChart3,
  User,
  MessageSquare,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { cn } from '../../lib/utils'
import Breadcrumb from '../../components/Breadcrumb'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import Modal from '../../components/Modal'
import {
  getIrrigationPlan,
  approveIrrigationPlan,
  deleteIrrigationPlan,
  generateIrrigationPlans,
} from '../../services/api'
import type { IrrigationPlan } from '../../types'

interface WeatherData {
  temperature?: number
  humidity?: number
  wind_speed?: number
  precipitation?: number
  condition?: string
  irrigation_suitability?: number
  forecast?: Array<{
    date: string
    high_temp: number
    low_temp: number
    precipitation_probability: number
    condition: string
  }>
}

interface SoilData {
  moisture?: number
  temperature?: number
  conductivity?: number
  nitrogen?: number
  phosphorus?: number
  potassium?: number
  ph?: number
  measured_at?: string
}

interface FertilizerInfo {
  name: string
  amount: number
  unit: string
  type?: string
}

interface ApprovalLog {
  status: string
  operator: string
  timestamp: string
  comments?: string
}

function PlanDetailSkeleton(): JSX.Element {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-4 w-48 bg-dark-700 rounded" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-20 bg-dark-700 rounded-lg" />
          <div className="h-10 w-20 bg-dark-700 rounded-lg" />
          <div className="h-10 w-24 bg-dark-700 rounded-lg" />
          <div className="h-10 w-32 bg-dark-700 rounded-lg" />
        </div>
      </div>

      <div className="h-10 w-96 bg-dark-700 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-6" />
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-4 w-16 bg-dark-700 rounded" />
                  <div className="h-5 w-32 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-32 bg-dark-700 rounded mb-4" />
            <div className="h-64 bg-dark-700 rounded-lg" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-8 h-8 bg-dark-700 rounded-full flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-20 bg-dark-700 rounded" />
                    <div className="h-3 w-full bg-dark-700 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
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

function ApprovalTimeline({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const timeline = useMemo(() => {
    const steps = [
      {
        status: 'generated',
        label: '方案生成',
        icon: <FileText className="w-4 h-4" />,
        operator: plan.generated_by || '系统',
        timestamp: plan.created_at,
        completed: true,
        color: 'bg-primary-500',
      },
      {
        status: 'submitted',
        label: '提交审批',
        icon: <MessageSquare className="w-4 h-4" />,
        operator: plan.generated_by || '系统',
        timestamp: plan.created_at,
        completed: plan.status !== 'generated',
        color: 'bg-secondary-500',
      },
      {
        status: 'approved',
        label: '审批通过',
        icon: <CheckCircle className="w-4 h-4" />,
        operator: plan.approver_name || '--',
        timestamp: plan.approved_at,
        completed: plan.status === 'approved' || plan.status === 'executed',
        color: 'bg-success-500',
      },
      {
        status: 'executed',
        label: '执行完成',
        icon: <Check className="w-4 h-4" />,
        operator: '--',
        timestamp: undefined,
        completed: plan.status === 'executed',
        color: 'bg-success-600',
      },
    ]

    if (plan.status === 'rejected') {
      steps[2] = {
        status: 'rejected',
        label: '已拒绝',
        icon: <XCircle className="w-4 h-4" />,
        operator: plan.approver_name || '--',
        timestamp: plan.approved_at,
        completed: true,
        color: 'bg-danger-500',
      }
      steps[3].completed = false
    }

    return steps
  }, [plan])

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-6">
        <CheckCircle className="w-5 h-5 text-primary-400" />
        <h3 className="text-lg font-semibold">审批流程</h3>
      </div>

      <div className="relative">
        <div className="absolute left-4 top-8 bottom-8 w-0.5 bg-dark-700" />

        <div className="space-y-6">
          {timeline.map((step, index) => (
            <div key={step.status} className="relative flex gap-4">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 z-10',
                  step.completed ? step.color : 'bg-dark-700',
                  !step.completed && 'opacity-50'
                )}
              >
                {step.completed ? (
                  React.cloneElement(step.icon as React.ReactElement, {
                    className: 'w-4 h-4 text-white',
                  })
                ) : (
                  <Clock className="w-4 h-4 text-dark-400" />
                )}
              </div>

              <div className="flex-1 pt-1">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'font-medium',
                      step.completed ? 'text-white' : 'text-dark-500'
                    )}
                  >
                    {step.label}
                  </span>
                  {step.completed && <StatusBadge type="success" dot size="sm" />}
                </div>
                <div className="flex items-center gap-2 text-sm text-dark-400 mt-1">
                  <User className="w-3.5 h-3.5" />
                  <span>{step.operator}</span>
                </div>
                {step.timestamp && (
                  <div className="flex items-center gap-2 text-xs text-dark-500 mt-0.5">
                    <Calendar className="w-3 h-3" />
                    <span>
                      {new Date(step.timestamp).toLocaleString('zh-CN')}
                    </span>
                  </div>
                )}
                {index < timeline.length - 1 && (
                  <div
                    className={cn(
                      'absolute left-4 top-8 w-0.5 h-full -ml-px',
                      step.completed ? step.color : 'bg-dark-700'
                    )}
                    style={{ height: 'calc(100% - 24px)' }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {plan.approval_comments && (
        <div className="mt-6 p-4 bg-dark-800/50 rounded-lg">
          <div className="flex items-center gap-2 text-sm text-dark-400 mb-2">
            <MessageSquare className="w-4 h-4" />
            <span>审批意见</span>
          </div>
          <p className="text-dark-200">{plan.approval_comments}</p>
        </div>
      )}
    </div>
  )
}

function IrrigationFertilizerChart({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const chartData = useMemo(() => {
    const fertilizers: FertilizerInfo[] = plan.fertilizers
      ? JSON.parse(plan.fertilizers)
      : []

    return [
      {
        name: '灌溉量',
        水量: plan.irrigation_amount,
        单位: 'm³',
      },
      ...fertilizers.map((f) => ({
        name: f.name,
        施肥量: f.amount,
        单位: f.unit,
      })),
    ]
  }, [plan])

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="w-5 h-5 text-primary-400" />
        <h3 className="text-lg font-semibold">灌溉施肥量对比</h3>
      </div>

      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="name" stroke="#6b7280" fontSize={12} />
            <YAxis stroke="#6b7280" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#1f2937',
                border: '1px solid #374151',
                borderRadius: '8px',
                color: '#e5e7eb',
              }}
              labelStyle={{ color: '#9ca3af' }}
              formatter={(value: number, name: string, props: { payload: { 单位: string } }) => [
                `${value} ${props.payload.单位}`,
                name,
              ]}
            />
            <Legend
              wrapperStyle={{
                paddingTop: '20px',
              }}
            />
            <Bar
              dataKey="水量"
              fill="#22d3ee"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="施肥量"
              fill="#22c55e"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function WeatherIcon({ condition }: { condition?: string }): JSX.Element {
  const conditionLower = (condition || '').toLowerCase()
  if (conditionLower.includes('雨') || conditionLower.includes('rain')) {
    return <CloudRain className="w-10 h-10 text-blue-400" />
  }
  if (conditionLower.includes('云') || conditionLower.includes('cloud')) {
    return <Cloud className="w-10 h-10 text-gray-400" />
  }
  return <Sun className="w-10 h-10 text-yellow-400" />
}

function BasicInfoTab({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const weatherData: WeatherData = plan.weather_data
    ? JSON.parse(plan.weather_data)
    : {}
  const fertilizers: FertilizerInfo[] = plan.fertilizers
    ? JSON.parse(plan.fertilizers)
    : []

  const infoItems = [
    {
      label: '方案日期',
      value: plan.date,
      icon: <Calendar className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '地块名称',
      value: plan.field_name,
      icon: <MapPin className="w-4 h-4 text-danger-400" />,
    },
    {
      label: '灌溉水量',
      value: `${plan.irrigation_amount} m³`,
      icon: <Droplets className="w-4 h-4 text-cyan-400" />,
    },
    {
      label: '开始时间',
      value: plan.irrigation_start_time || '--',
      icon: <Clock className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '结束时间',
      value: plan.irrigation_end_time || '--',
      icon: <Clock className="w-4 h-4 text-warning-400" />,
    },
    {
      label: '生长阶段',
      value: plan.growth_stage || '--',
      icon: <Sprout className="w-4 h-4 text-success-400" />,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileText className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">基本信息</h3>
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

      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Beaker className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">施肥信息</h3>
        </div>

        {fertilizers.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fertilizers.map((fert, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-4 bg-dark-800/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-success-500/20 flex items-center justify-center">
                    <Leaf className="w-5 h-5 text-success-400" />
                  </div>
                  <div>
                    <p className="font-medium">{fert.name}</p>
                    {fert.type && (
                      <p className="text-sm text-dark-400">{fert.type}</p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold text-lg">
                    {fert.amount}
                  </p>
                  <p className="text-sm text-dark-400">{fert.unit}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-dark-400 py-8">
            本次方案不包含施肥
          </div>
        )}
      </div>

      {weatherData.forecast && weatherData.forecast.length > 0 && (
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Cloud className="w-5 h-5 text-blue-400" />
            <h3 className="text-lg font-semibold">未来天气预报</h3>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {weatherData.forecast.map((day, index) => (
              <div
                key={index}
                className="p-4 bg-dark-800/50 rounded-lg text-center"
              >
                <p className="text-sm text-dark-400 mb-2">
                  {new Date(day.date).toLocaleDateString('zh-CN', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
                <div className="flex justify-center mb-2">
                  <WeatherIcon condition={day.condition} />
                </div>
                <p className="text-xs text-dark-300 mb-2">{day.condition}</p>
                <div className="flex items-center justify-center gap-2 text-sm">
                  <span className="text-danger-400">{day.high_temp}°</span>
                  <span className="text-dark-500">/</span>
                  <span className="text-primary-400">{day.low_temp}°</span>
                </div>
                <div className="flex items-center justify-center gap-1 text-xs text-dark-400 mt-1">
                  <CloudRain className="w-3 h-3" />
                  <span>{day.precipitation_probability}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <IrrigationFertilizerChart plan={plan} />
    </div>
  )
}

function WeatherDataTab({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const weatherData: WeatherData = plan.weather_data
    ? JSON.parse(plan.weather_data)
    : {}

  const weatherItems = [
    {
      label: '当前温度',
      value: weatherData.temperature !== undefined ? `${weatherData.temperature}°C` : '--',
      icon: <Thermometer className="w-5 h-5 text-orange-400" />,
      status:
        weatherData.temperature !== undefined &&
        weatherData.temperature >= 15 &&
        weatherData.temperature <= 30
          ? 'success'
          : 'warning',
    },
    {
      label: '空气湿度',
      value: weatherData.humidity !== undefined ? `${weatherData.humidity}%` : '--',
      icon: <Droplets className="w-5 h-5 text-cyan-400" />,
      status:
        weatherData.humidity !== undefined &&
        weatherData.humidity >= 40 &&
        weatherData.humidity <= 80
          ? 'success'
          : 'warning',
    },
    {
      label: '风速',
      value: weatherData.wind_speed !== undefined ? `${weatherData.wind_speed} m/s` : '--',
      icon: <Wind className="w-5 h-5 text-blue-400" />,
      status:
        weatherData.wind_speed !== undefined && weatherData.wind_speed < 5
          ? 'success'
          : 'warning',
    },
    {
      label: '降水量',
      value: weatherData.precipitation !== undefined ? `${weatherData.precipitation} mm` : '--',
      icon: <CloudRain className="w-5 h-5 text-blue-500" />,
      status:
        weatherData.precipitation !== undefined && weatherData.precipitation < 10
          ? 'success'
          : 'warning',
    },
    {
      label: '天气状况',
      value: weatherData.condition || '--',
      icon: <WeatherIcon condition={weatherData.condition} />,
      status: 'info',
    },
    {
      label: '灌溉适宜度',
      value:
        weatherData.irrigation_suitability !== undefined
          ? `${weatherData.irrigation_suitability}%`
          : '--',
      icon: <CheckCircle className="w-5 h-5 text-green-400" />,
      status:
        weatherData.irrigation_suitability !== undefined &&
        weatherData.irrigation_suitability >= 60
          ? 'success'
          : weatherData.irrigation_suitability !== undefined &&
            weatherData.irrigation_suitability >= 40
          ? 'warning'
          : 'danger',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <Cloud className="w-5 h-5 text-blue-400" />
          <h3 className="text-lg font-semibold">气象数据</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {weatherItems.map((item, index) => (
            <div
              key={index}
              className="p-4 bg-dark-800/50 rounded-lg"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-xl bg-dark-700 flex items-center justify-center">
                  {item.icon}
                </div>
                <div>
                  <p className="text-sm text-dark-400">{item.label}</p>
                  <p className="text-2xl font-bold">{item.value}</p>
                </div>
              </div>
              <StatusBadge
                type={item.status as 'success' | 'warning' | 'danger' | 'info'}
                text={
                  item.status === 'success'
                    ? '正常'
                    : item.status === 'warning'
                    ? '注意'
                    : item.status === 'danger'
                    ? '不宜'
                    : '--'
                }
                size="sm"
                className="w-full justify-center"
              />
            </div>
          ))}
        </div>
      </div>

      {weatherData.forecast && weatherData.forecast.length > 0 && (
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-5 h-5 text-primary-400" />
            <h3 className="text-lg font-semibold">预报详情</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-sm text-dark-400 border-b border-dark-700">
                  <th className="pb-3 font-medium">日期</th>
                  <th className="pb-3 font-medium">天气</th>
                  <th className="pb-3 font-medium">最高温</th>
                  <th className="pb-3 font-medium">最低温</th>
                  <th className="pb-3 font-medium">降水概率</th>
                </tr>
              </thead>
              <tbody>
                {weatherData.forecast.map((day, index) => (
                  <tr
                    key={index}
                    className="border-b border-dark-700/50 last:border-0"
                  >
                    <td className="py-3 text-sm">
                      {new Date(day.date).toLocaleDateString('zh-CN', {
                        month: 'long',
                        day: 'numeric',
                        weekday: 'short',
                      })}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <WeatherIcon condition={day.condition} />
                        <span>{day.condition}</span>
                      </div>
                    </td>
                    <td className="py-3 text-danger-400 font-mono">
                      {day.high_temp}°C
                    </td>
                    <td className="py-3 text-primary-400 font-mono">
                      {day.low_temp}°C
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-dark-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full"
                            style={{ width: `${day.precipitation_probability}%` }}
                          />
                        </div>
                        <span className="text-sm font-mono">
                          {day.precipitation_probability}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function SoilDataTab({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const soilData: SoilData = plan.soil_data
    ? JSON.parse(plan.soil_data)
    : {}

  const soilItems = [
    {
      label: '土壤湿度',
      value: soilData.moisture !== undefined ? `${soilData.moisture}%` : '--',
      icon: <Droplets className="w-4 h-4 text-cyan-400" />,
      status:
        soilData.moisture !== undefined &&
        soilData.moisture >= 40 &&
        soilData.moisture <= 70
          ? 'success'
          : 'warning',
      description: '适宜范围：40%-70%',
    },
    {
      label: '土壤温度',
      value: soilData.temperature !== undefined ? `${soilData.temperature}°C` : '--',
      icon: <Thermometer className="w-4 h-4 text-orange-400" />,
      status:
        soilData.temperature !== undefined &&
        soilData.temperature >= 15 &&
        soilData.temperature <= 30
          ? 'success'
          : 'warning',
      description: '适宜范围：15°C-30°C',
    },
    {
      label: '氮含量',
      value: soilData.nitrogen !== undefined ? `${soilData.nitrogen} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-green-400" />,
      status: soilData.nitrogen !== undefined && soilData.nitrogen >= 50 ? 'success' : 'warning',
      description: '建议值：≥50 mg/kg',
    },
    {
      label: '磷含量',
      value: soilData.phosphorus !== undefined ? `${soilData.phosphorus} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-yellow-400" />,
      status: soilData.phosphorus !== undefined && soilData.phosphorus >= 30 ? 'success' : 'warning',
      description: '建议值：≥30 mg/kg',
    },
    {
      label: '钾含量',
      value: soilData.potassium !== undefined ? `${soilData.potassium} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-purple-400" />,
      status: soilData.potassium !== undefined && soilData.potassium >= 80 ? 'success' : 'warning',
      description: '建议值：≥80 mg/kg',
    },
    {
      label: 'pH值',
      value: soilData.ph !== undefined ? soilData.ph.toString() : '--',
      icon: <Beaker className="w-4 h-4 text-blue-400" />,
      status:
        soilData.ph !== undefined && soilData.ph >= 6 && soilData.ph <= 7.5
          ? 'success'
          : 'warning',
      description: '适宜范围：6.0-7.5',
    },
    {
      label: '电导率',
      value: soilData.conductivity !== undefined ? `${soilData.conductivity} μS/cm` : '--',
      icon: <Beaker className="w-4 h-4 text-indigo-400" />,
      status: 'info',
      description: '反映土壤盐分状况',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Beaker className="w-5 h-5 text-secondary-400" />
            <h3 className="text-lg font-semibold">土壤数据</h3>
          </div>
          {soilData.measured_at && (
            <span className="text-xs text-dark-400">
              检测时间：{new Date(soilData.measured_at).toLocaleString('zh-CN')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {soilItems.map((item, index) => (
            <div
              key={index}
              className="flex items-start justify-between p-4 bg-dark-800/50 rounded-lg"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
                  {item.icon}
                </div>
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-xs text-dark-500 mt-0.5">{item.description}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono font-semibold text-lg">{item.value}</p>
                <StatusBadge
                  type={item.status as 'success' | 'warning' | 'info'}
                  text={
                    item.status === 'success'
                      ? '正常'
                      : item.status === 'warning'
                      ? '偏低'
                      : '--'
                  }
                  dot
                  size="sm"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ApprovalLogTab({ plan }: { plan: IrrigationPlan }): JSX.Element {
  const logs: ApprovalLog[] = useMemo(() => {
    const result: ApprovalLog[] = [
      {
        status: 'generated',
        operator: plan.generated_by || '系统',
        timestamp: plan.created_at,
        comments: '方案自动生成',
      },
      {
        status: 'submitted',
        operator: plan.generated_by || '系统',
        timestamp: plan.created_at,
        comments: '提交审批',
      },
    ]

    if (plan.approved_at) {
      result.push({
        status: plan.status === 'rejected' ? 'rejected' : 'approved',
        operator: plan.approver_name || '--',
        timestamp: plan.approved_at,
        comments: plan.approval_comments || (plan.status === 'rejected' ? '拒绝' : '批准'),
      })
    }

    return result
  }, [plan])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'generated':
        return <StatusBadge type="info" text="已生成" size="sm" />
      case 'submitted':
        return <StatusBadge type="warning" text="已提交" size="sm" />
      case 'approved':
        return <StatusBadge type="success" text="已批准" size="sm" />
      case 'rejected':
        return <StatusBadge type="danger" text="已拒绝" size="sm" />
      default:
        return <StatusBadge type="info" text={status} size="sm" />
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileText className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">审批日志</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-sm text-dark-400 border-b border-dark-700">
                <th className="pb-3 font-medium">状态</th>
                <th className="pb-3 font-medium">操作人</th>
                <th className="pb-3 font-medium">时间</th>
                <th className="pb-3 font-medium">备注</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log, index) => (
                <tr
                  key={index}
                  className="border-b border-dark-700/50 last:border-0"
                >
                  <td className="py-4">{getStatusBadge(log.status)}</td>
                  <td className="py-4">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-dark-400" />
                      <span>{log.operator}</span>
                    </div>
                  </td>
                  <td className="py-4 text-dark-300 font-mono text-sm">
                    {new Date(log.timestamp).toLocaleString('zh-CN')}
                  </td>
                  <td className="py-4 text-dark-400">{log.comments || '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default function PlanDetail(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [plan, setPlan] = useState<IrrigationPlan | null>(null)
  const [activeTab, setActiveTab] = useState<'basic' | 'weather' | 'soil' | 'approval'>('basic')
  const [showApproveModal, setShowApproveModal] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject'>('approve')
  const [approvalComments, setApprovalComments] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async (planId: string): Promise<void> => {
    setLoading(true)
    setError(null)

    try {
      const res = await getIrrigationPlan(planId)
      if (res.success && res.data) {
        setPlan(res.data)
      } else {
        setError(res.error || '获取方案信息失败')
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

  const handleApprove = useCallback(async (): Promise<void> => {
    if (!id || submitting) return

    setSubmitting(true)
    try {
      const res = await approveIrrigationPlan(id, approvalAction, approvalComments)
      if (res.success && res.data) {
        setPlan(res.data)
        setShowApproveModal(false)
        setApprovalComments('')
      } else {
        setError(res.error || '审批失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '审批失败')
    } finally {
      setSubmitting(false)
    }
  }, [id, approvalAction, approvalComments, submitting])

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!id) return

    try {
      const res = await deleteIrrigationPlan(id)
      if (res.success) {
        navigate('/irrigation/plans')
      } else {
        setError(res.error || '删除失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    }
  }, [id, navigate])

  const handleGenerateNext = useCallback(async (): Promise<void> => {
    try {
      const res = await generateIrrigationPlans()
      if (res.success && res.data && res.data.length > 0) {
        const nextPlan = res.data.find((p) => p.field_id === plan?.field_id)
        if (nextPlan) {
          navigate(`/irrigation/plans/${nextPlan.id}`)
        } else {
          navigate('/irrigation/plans')
        }
      } else {
        setError(res.error || '生成下一次方案失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成下一次方案失败')
    }
  }, [plan?.field_id, navigate])

  const handleEdit = useCallback((): void => {
    if (id) {
      navigate(`/irrigation/plans/new?id=${id}`)
    }
  }, [id, navigate])

  const handleBack = useCallback((): void => {
    navigate('/irrigation/plans')
  }, [navigate])

  const getStatusBadgeType = (
    status: string
  ): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive' => {
    switch (status) {
      case 'generated':
        return 'info'
      case 'pending':
      case 'submitted':
        return 'pending'
      case 'approved':
        return 'success'
      case 'rejected':
        return 'danger'
      case 'executed':
        return 'success'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'generated':
        return '已生成'
      case 'pending':
      case 'submitted':
        return '待审批'
      case 'approved':
        return '已批准'
      case 'rejected':
        return '已拒绝'
      case 'executed':
        return '已执行'
      default:
        return status
    }
  }

  if (loading) {
    return (
      <div className="h-full p-6 overflow-auto">
        <Breadcrumb className="mb-6" />
        <PlanDetailSkeleton />
      </div>
    )
  }

  if (error && !plan) {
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

  if (!plan) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <FileText className="w-16 h-16 text-dark-500 mb-4" />
        <h2 className="text-xl font-semibold mb-2">方案不存在</h2>
        <button
          onClick={handleBack}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
        >
          返回列表
        </button>
      </div>
    )
  }

  const tabs = [
    { key: 'basic' as const, label: '基本信息', icon: <FileText className="w-4 h-4" /> },
    { key: 'weather' as const, label: '气象数据', icon: <Cloud className="w-4 h-4" /> },
    { key: 'soil' as const, label: '土壤数据', icon: <Beaker className="w-4 h-4" /> },
    { key: 'approval' as const, label: '审批日志', icon: <CheckCircle className="w-4 h-4" /> },
  ]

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
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">灌溉施肥方案</h1>
            <StatusBadge
              type={getStatusBadgeType(plan.status)}
              text={getStatusText(plan.status)}
              size="md"
            />
          </div>
          <p className="text-dark-400 mt-1">
            {plan.field_name} · {plan.date}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {plan.status === 'pending' || plan.status === 'submitted' || plan.status === 'generated' ? (
            <button
              onClick={() => setShowApproveModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-success-600 hover:bg-success-500 text-white rounded-lg transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>审批</span>
            </button>
          ) : null}
          <button
            onClick={handleEdit}
            className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
          >
            <Edit className="w-4 h-4" />
            <span>编辑</span>
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-danger-600/20 hover:bg-danger-600/30 text-danger-400 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>删除</span>
          </button>
          <button
            onClick={handleGenerateNext}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>生成下一次方案</span>
          </button>
        </div>
      </div>

      <div className="flex gap-1 mb-6 bg-dark-800/50 p-1 rounded-lg w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200',
              activeTab === tab.key
                ? 'bg-primary-600 text-white'
                : 'text-dark-400 hover:text-white hover:bg-dark-700'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {activeTab === 'basic' && <BasicInfoTab plan={plan} />}
          {activeTab === 'weather' && <WeatherDataTab plan={plan} />}
          {activeTab === 'soil' && <SoilDataTab plan={plan} />}
          {activeTab === 'approval' && <ApprovalLogTab plan={plan} />}
        </div>

        <div className="space-y-6">
          <ApprovalTimeline plan={plan} />

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Sprout className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">生长阶段</h3>
            </div>
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-primary-500/20 flex items-center justify-center mx-auto mb-3">
                <Sprout className="w-8 h-8 text-primary-400" />
              </div>
              <p className="text-xl font-semibold">{plan.growth_stage || '未设置'}</p>
              <p className="text-sm text-dark-400 mt-1">当前作物生长阶段</p>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="w-5 h-5 text-secondary-400" />
              <h3 className="text-lg font-semibold">方案概览</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">地块名称</span>
                <span className="font-medium">{plan.field_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">灌溉日期</span>
                <span className="font-medium">{plan.date}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">灌溉水量</span>
                <span className="font-medium">{plan.irrigation_amount} m³</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">生成时间</span>
                <span className="font-medium">
                  {new Date(plan.created_at).toLocaleDateString('zh-CN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={showApproveModal}
        title="方案审批"
        width="md"
        onClose={() => setShowApproveModal(false)}
        footer={
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setShowApproveModal(false)}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              onClick={handleApprove}
              disabled={submitting}
              className={cn(
                'px-4 py-2 rounded-lg transition-colors',
                approvalAction === 'approve'
                  ? 'bg-success-600 hover:bg-success-500 text-white'
                  : 'bg-danger-600 hover:bg-danger-500 text-white',
                submitting && 'opacity-50 cursor-not-allowed'
              )}
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  处理中...
                </span>
              ) : approvalAction === 'approve' ? (
                '批准'
              ) : (
                '拒绝'
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="p-4 bg-dark-800/50 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-primary-400" />
              <span className="font-medium">审批方案</span>
            </div>
            <p className="text-dark-300">
              {plan.field_name} - {plan.date} 灌溉施肥方案
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-3">审批意见</label>
            <div className="flex gap-3 mb-4">
              <button
                onClick={() => setApprovalAction('approve')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition-colors',
                  approvalAction === 'approve'
                    ? 'border-success-500 bg-success-500/20 text-success-400'
                    : 'border-dark-700 hover:border-dark-600 text-dark-400'
                )}
              >
                <CheckCircle className="w-5 h-5" />
                <span className="font-medium">批准</span>
              </button>
              <button
                onClick={() => setApprovalAction('reject')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition-colors',
                  approvalAction === 'reject'
                    ? 'border-danger-500 bg-danger-500/20 text-danger-400'
                    : 'border-dark-700 hover:border-dark-600 text-dark-400'
                )}
              >
                <XCircle className="w-5 h-5" />
                <span className="font-medium">拒绝</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">备注说明</label>
            <textarea
              value={approvalComments}
              onChange={(e) => setApprovalComments(e.target.value)}
              placeholder="请输入审批意见（可选）"
              className="w-full px-4 py-3 bg-dark-800 border border-dark-700 rounded-lg text-white placeholder-dark-500 focus:outline-none focus:border-primary-500 resize-none"
              rows={4}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={showDeleteConfirm}
        title="确认删除"
        width="md"
        onClose={() => setShowDeleteConfirm(false)}
        footer={
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setShowDeleteConfirm(false)}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              onClick={handleDelete}
              className="btn-danger"
            >
              确认删除
            </button>
          </div>
        }
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-danger-500/20 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-danger-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold">确认删除</h3>
            <p className="text-sm text-dark-400">此操作不可恢复</p>
          </div>
        </div>
        <p className="text-dark-300">
          您确定要删除 <span className="font-semibold text-white">{plan.field_name}</span> 的{' '}
          <span className="font-semibold text-white">{plan.date}</span> 灌溉施肥方案吗？
          删除后相关数据将永久丢失。
        </p>
      </Modal>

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
