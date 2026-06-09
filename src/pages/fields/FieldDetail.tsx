import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  useParams,
  useNavigate,
} from 'react-router-dom'
import {
  Edit,
  Trash2,
  Droplets,
  MapPin,
  Sprout,
  Calendar,
  Ruler,
  Leaf,
  Thermometer,
  Droplet,
  Beaker,
  Navigation,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react'
import {
  LineChart,
  Line,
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
import {
  getField,
  getFieldSoilData,
  deleteField,
  generateIrrigationPlans,
} from '../../services/api'
import type { Field, SoilData } from '../../types'

function FieldDetailSkeleton(): JSX.Element {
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

      <div className="h-10 w-80 bg-dark-700 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-6" />
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-4 w-16 bg-dark-700 rounded" />
                  <div className="h-5 w-32 bg-dark-700 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="h-6 w-32 bg-dark-700 rounded mb-4" />
            <div className="space-y-3">
              <div className="flex justify-between">
                <div className="h-4 w-24 bg-dark-700 rounded" />
                <div className="h-4 w-12 bg-dark-700 rounded" />
              </div>
              <div className="h-3 w-full bg-dark-700 rounded-full" />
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
            <div className="h-48 bg-dark-700 rounded-lg" />
            <div className="mt-4 space-y-2">
              <div className="h-4 w-full bg-dark-700 rounded" />
              <div className="h-4 w-3/4 bg-dark-700 rounded" />
            </div>
          </div>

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

function GrowthProgressBar({
  plantingDate,
  expectedHarvestDate,
}: {
  plantingDate: string
  expectedHarvestDate: string
}): JSX.Element {
  const { progress, daysElapsed, daysRemaining, growthStage } = useMemo(() => {
    const start = new Date(plantingDate).getTime()
    const end = new Date(expectedHarvestDate).getTime()
    const now = Date.now()
    const total = end - start
    const elapsed = now - start

    const progress = total > 0 ? Math.min(100, Math.max(0, (elapsed / total) * 100)) : 0
    const daysElapsed = Math.floor(elapsed / (1000 * 60 * 60 * 24))
    const daysRemaining = Math.max(0, Math.ceil((end - now) / (1000 * 60 * 60 * 24)))

    let growthStage = '幼苗期'
    if (progress >= 80) growthStage = '成熟期'
    else if (progress >= 60) growthStage = '结果期'
    else if (progress >= 40) growthStage = '开花期'
    else if (progress >= 20) growthStage = '生长期'

    return { progress, daysElapsed, daysRemaining, growthStage }
  }, [plantingDate, expectedHarvestDate])

  const getProgressColor = (): string => {
    if (progress >= 80) return 'bg-warning-500'
    if (progress >= 60) return 'bg-secondary-500'
    if (progress >= 40) return 'bg-primary-500'
    return 'bg-primary-400'
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <Sprout className="w-5 h-5 text-primary-400" />
        <h3 className="text-lg font-semibold">生长进度</h3>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-dark-400">当前阶段</span>
          <StatusBadge type="success" text={growthStage} size="md" />
        </div>

        <div className="relative">
          <div className="h-3 bg-dark-700 rounded-full overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                getProgressColor()
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div
            className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg border-2 border-primary-500"
            style={{ left: `calc(${progress}% - 8px)` }}
          />
        </div>

        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-1 text-dark-400">
            <Calendar className="w-4 h-4" />
            <span>已种植 {daysElapsed} 天</span>
          </div>
          <div className="flex items-center gap-1 text-dark-400">
            <CheckCircle className="w-4 h-4" />
            <span>预计 {daysRemaining} 天后收获</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-dark-500">
          <span>{plantingDate}</span>
          <span>{expectedHarvestDate}</span>
        </div>
      </div>
    </div>
  )
}

function SoilChart({ data }: { data: SoilData[] }): JSX.Element {
  const chartData = useMemo(() => {
    return data
      .slice()
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime())
      .map((item) => ({
        time: new Date(item.measured_at).toLocaleDateString('zh-CN', {
          month: 'short',
          day: 'numeric',
        }),
        湿度: item.moisture,
        温度: item.temperature ?? 0,
        氮: item.nitrogen ?? 0,
        磷: item.phosphorus ?? 0,
        钾: item.potassium ?? 0,
      }))
  }, [data])

  if (chartData.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Beaker className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">土壤墒情趋势</h3>
        </div>
        <div className="h-64 flex items-center justify-center text-dark-400">
          暂无土壤数据
        </div>
      </div>
    )
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Beaker className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">土壤墒情趋势</h3>
        </div>
        <span className="text-sm text-dark-400">
          共 {data.length} 条记录
        </span>
      </div>

      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="time" stroke="#6b7280" fontSize={12} />
            <YAxis stroke="#6b7280" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#1f2937',
                border: '1px solid #374151',
                borderRadius: '8px',
                color: '#e5e7eb',
              }}
              labelStyle={{ color: '#9ca3af' }}
            />
            <Legend
              wrapperStyle={{
                paddingTop: '20px',
              }}
            />
            <Line
              type="monotone"
              dataKey="湿度"
              stroke="#22d3ee"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="温度"
              stroke="#f97316"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="氮"
              stroke="#22c55e"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="磷"
              stroke="#eab308"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="钾"
              stroke="#a855f7"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function LocationMap({
  lat,
  lng,
  fieldName,
}: {
  lat?: number
  lng?: number
  fieldName: string
}): JSX.Element {
  const mapUrl = useMemo(() => {
    if (lat === undefined || lng === undefined) return null
    return `https://picsum.photos/seed/map-${lat}-${lng}/600/400`
  }, [lat, lng])

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <MapPin className="w-5 h-5 text-danger-400" />
        <h3 className="text-lg font-semibold">位置信息</h3>
      </div>

      {lat !== undefined && lng !== undefined ? (
        <>
          <div className="relative h-48 rounded-lg overflow-hidden bg-dark-700">
            {mapUrl ? (
              <img
                src={mapUrl}
                alt={`${fieldName}位置地图`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <MapPin className="w-12 h-12 text-dark-500" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-dark-900/60 to-transparent pointer-events-none" />
            <div className="absolute bottom-3 left-3 right-3">
              <div className="flex items-center gap-2 text-white text-sm">
                <Navigation className="w-4 h-4" />
                <span>{fieldName}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-dark-400">纬度 (Latitude)</span>
              <span className="font-mono">{lat.toFixed(6)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-dark-400">经度 (Longitude)</span>
              <span className="font-mono">{lng.toFixed(6)}</span>
            </div>
          </div>
        </>
      ) : (
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <MapPin className="w-12 h-12 mb-2" />
          <span>暂无位置信息</span>
        </div>
      )}
    </div>
  )
}

function SoilLatestData({ data }: { data: SoilData[] }): JSX.Element {
  const latestData = useMemo(() => {
    if (data.length === 0) return null
    return data.reduce((latest, item) =>
      new Date(item.measured_at) > new Date(latest.measured_at) ? item : latest
    )
  }, [data])

  if (!latestData) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Beaker className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">最新土壤数据</h3>
        </div>
        <div className="text-center text-dark-400 py-4">
          暂无数据
        </div>
      </div>
    )
  }

  const dataItems = [
    {
      label: '土壤湿度',
      value: `${latestData.moisture}%`,
      icon: <Droplet className="w-4 h-4 text-cyan-400" />,
      status: latestData.moisture >= 40 && latestData.moisture <= 70 ? 'success' : 'warning',
    },
    {
      label: '土壤温度',
      value: latestData.temperature ? `${latestData.temperature}°C` : '--',
      icon: <Thermometer className="w-4 h-4 text-orange-400" />,
      status: latestData.temperature && latestData.temperature >= 15 && latestData.temperature <= 30 ? 'success' : 'warning',
    },
    {
      label: '氮含量',
      value: latestData.nitrogen ? `${latestData.nitrogen} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-green-400" />,
      status: latestData.nitrogen && latestData.nitrogen >= 50 ? 'success' : 'warning',
    },
    {
      label: '磷含量',
      value: latestData.phosphorus ? `${latestData.phosphorus} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-yellow-400" />,
      status: latestData.phosphorus && latestData.phosphorus >= 30 ? 'success' : 'warning',
    },
    {
      label: '钾含量',
      value: latestData.potassium ? `${latestData.potassium} mg/kg` : '--',
      icon: <Leaf className="w-4 h-4 text-purple-400" />,
      status: latestData.potassium && latestData.potassium >= 80 ? 'success' : 'warning',
    },
    {
      label: '电导率',
      value: latestData.conductivity ? `${latestData.conductivity} μS/cm` : '--',
      icon: <Beaker className="w-4 h-4 text-blue-400" />,
      status: 'info',
    },
  ]

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Beaker className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">最新土壤数据</h3>
        </div>
        <span className="text-xs text-dark-400">
          更新于 {new Date(latestData.measured_at).toLocaleString('zh-CN')}
        </span>
      </div>

      <div className="space-y-3">
        {dataItems.map((item, index) => (
          <div
            key={index}
            className="flex items-center justify-between p-3 bg-dark-800/50 rounded-lg"
          >
            <div className="flex items-center gap-2">
              {item.icon}
              <span className="text-dark-300">{item.label}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-medium">{item.value}</span>
              <StatusBadge type={item.status as 'success' | 'warning' | 'info'} dot size="sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function BasicInfoTab({ field }: { field: Field }): JSX.Element {
  const infoItems = [
    {
      label: '地块编号',
      value: field.code,
      icon: <Ruler className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '地块面积',
      value: `${field.area} ${field.unit}`,
      icon: <MapPin className="w-4 h-4 text-danger-400" />,
    },
    {
      label: '土壤肥力',
      value: field.soil_fertility,
      icon: <Leaf className="w-4 h-4 text-success-400" />,
    },
    {
      label: '种植作物',
      value: field.crop_name || '未种植',
      icon: <Sprout className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '种植日期',
      value: field.planting_date || '未种植',
      icon: <Calendar className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '预计收获',
      value: field.expected_harvest_date || '--',
      icon: <Calendar className="w-4 h-4 text-warning-400" />,
    },
    {
      label: '土壤类型',
      value: field.soil_type || '--',
      icon: <Beaker className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: 'pH值',
      value: field.ph_value?.toString() || '--',
      icon: <Beaker className="w-4 h-4 text-purple-400" />,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <MapPin className="w-5 h-5 text-primary-400" />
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

      {field.planting_date && field.expected_harvest_date && (
        <GrowthProgressBar
          plantingDate={field.planting_date}
          expectedHarvestDate={field.expected_harvest_date}
        />
      )}

      {field.notes && (
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-warning-400" />
            <h3 className="text-lg font-semibold">备注信息</h3>
          </div>
          <p className="text-dark-300">{field.notes}</p>
        </div>
      )}
    </div>
  )
}

function SoilDataTab({ soilData }: { soilData: SoilData[] }): JSX.Element {
  return (
    <div className="space-y-6">
      <SoilChart data={soilData} />
      <SoilLatestData data={soilData} />
    </div>
  )
}

export default function FieldDetail(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [field, setField] = useState<Field | null>(null)
  const [soilData, setSoilData] = useState<SoilData[]>([])
  const [activeTab, setActiveTab] = useState<'basic' | 'soil'>('basic')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async (fieldId: string): Promise<void> => {
    setLoading(true)
    setError(null)

    try {
      const [fieldRes, soilRes] = await Promise.all([
        getField(fieldId),
        getFieldSoilData(fieldId),
      ])

      if (fieldRes.success && fieldRes.data) {
        setField(fieldRes.data)
      } else {
        setError(fieldRes.error || '获取地块信息失败')
      }

      if (soilRes.success && soilRes.data) {
        setSoilData(soilRes.data)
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

  const handleEdit = useCallback((): void => {
    if (id) {
      navigate(`/fields/new?id=${id}`)
    }
  }, [id, navigate])

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!id) return

    try {
      const res = await deleteField(id)
      if (res.success) {
        navigate('/fields/list')
      } else {
        setError(res.error || '删除失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    }
  }, [id, navigate])

  const handleGenerateIrrigation = useCallback(async (): Promise<void> => {
    try {
      const res = await generateIrrigationPlans()
      if (res.success && res.data) {
        const fieldPlan = res.data.find((p) => p.field_id === id)
        if (fieldPlan) {
          navigate(`/irrigation/plans/${fieldPlan.id}`)
        } else {
          navigate('/irrigation/plans')
        }
      } else {
        setError(res.error || '生成方案失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成方案失败')
    }
  }, [id, navigate])

  const handleBack = useCallback((): void => {
    navigate('/fields/list')
  }, [navigate])

  const getStatusBadgeType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'inactive' => {
    switch (status) {
      case 'active':
      case 'planting':
        return 'success'
      case 'idle':
        return 'info'
      case 'harvesting':
        return 'warning'
      case 'inactive':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'active':
        return '使用中'
      case 'planting':
        return '种植中'
      case 'idle':
        return '空闲'
      case 'harvesting':
        return '收获中'
      case 'inactive':
        return '已停用'
      default:
        return status
    }
  }

  if (loading) {
    return (
      <div className="h-full p-6 overflow-auto">
        <Breadcrumb className="mb-6" />
        <FieldDetailSkeleton />
      </div>
    )
  }

  if (error && !field) {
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

  if (!field) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <MapPin className="w-16 h-16 text-dark-500 mb-4" />
        <h2 className="text-xl font-semibold mb-2">地块不存在</h2>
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
    { key: 'basic' as const, label: '基本信息', icon: <MapPin className="w-4 h-4" /> },
    { key: 'soil' as const, label: '土壤数据', icon: <Beaker className="w-4 h-4" /> },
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
            <h1 className="text-2xl font-bold">{field.name}</h1>
            <StatusBadge
              type={getStatusBadgeType(field.status)}
              text={getStatusText(field.status)}
              size="md"
            />
          </div>
          <p className="text-dark-400 mt-1">地块编号：{field.code}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={handleGenerateIrrigation}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors"
          >
            <Droplets className="w-4 h-4" />
            <span>生成灌溉方案</span>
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
            {tab.key === 'soil' && soilData.length > 0 && (
              <span className="px-1.5 py-0.5 text-xs bg-dark-700 rounded-full">
                {soilData.length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {activeTab === 'basic' && <BasicInfoTab field={field} />}
          {activeTab === 'soil' && <SoilDataTab soilData={soilData} />}
        </div>

        <div className="space-y-6">
          <LocationMap
            lat={field.location_lat}
            lng={field.location_lng}
            fieldName={field.name}
          />

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Sprout className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">种植概览</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">种植作物</span>
                <span className="font-medium">{field.crop_name || '未种植'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">种植面积</span>
                <span className="font-medium">{field.area} {field.unit}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">土壤肥力</span>
                <span className="font-medium">{field.soil_fertility}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">土壤数据</span>
                <span className="font-medium">{soilData.length} 条</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-950/80 backdrop-blur-sm">
          <div className="glass-card p-6 w-full max-w-md mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-danger-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-danger-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">确认删除</h3>
                <p className="text-sm text-dark-400">此操作不可恢复</p>
              </div>
            </div>

            <p className="text-dark-300 mb-6">
              您确定要删除地块 <span className="font-semibold text-white">{field.name}</span> 吗？
              删除后相关数据将永久丢失。
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-danger-600 hover:bg-danger-500 text-white rounded-lg transition-colors"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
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
