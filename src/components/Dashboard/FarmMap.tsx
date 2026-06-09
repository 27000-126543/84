import React, { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react'
import { Tractor, Maximize, Layers, Eye, EyeOff, Thermometer, Fuel, Gauge, Navigation, MapPin } from 'lucide-react'
import * as d3 from 'd3'
import { getFields, getMachineryList, getRealtimeTelemetry } from '../../services/api'
import { useMachineryTelemetryEvent } from '../../services/websocket'
import type { Field, Machinery, MachineryTelemetry } from '../../types'

interface FarmMapProps {
  className?: string
  width?: number
  height?: number
  showHeatmap?: boolean
  onFieldClick?: (field: Field) => void
  onMachineryClick?: (machinery: Machinery) => void
}

interface Coordinate {
  x: number
  y: number
}

interface HeatmapPoint {
  x: number
  y: number
  weight: number
}

interface MachineryWithTelemetry extends Machinery {
  telemetry?: MachineryTelemetry
  positionHistory?: Array<{ x: number; y: number; timestamp: number }>
}

const MachineryStatusColor: Record<string, string> = {
  running: '#22c55e',
  standby: '#eab308',
  fault: '#ef4444',
  offline: '#6b7280',
}

const parsePolygon = (polygonStr?: string): Array<[number, number]> => {
  if (!polygonStr) return []
  try {
    return JSON.parse(polygonStr)
  } catch {
    return []
  }
}

const calculateGrowthProgress = (field: Field): number => {
  if (!field.planting_date || !field.expected_harvest_date) return 0
  const start = new Date(field.planting_date).getTime()
  const end = new Date(field.expected_harvest_date).getTime()
  const now = Date.now()
  if (now <= start) return 0
  if (now >= end) return 100
  return Math.round(((now - start) / (end - start)) * 100)
}

const getGrowthColor = (progress: number): string => {
  const colorScale = d3.scaleLinear<string>()
    .domain([0, 50, 100])
    .range(['#dcfce7', '#86efac', '#16a34a'])
  return colorScale(progress)
}

const FarmMap: React.FC<FarmMapProps> = ({
  className = '',
  width = 1000,
  height = 600,
  showHeatmap: initialShowHeatmap = true,
  onFieldClick,
  onMachineryClick,
}) => {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const animationRef = useRef<number>()

  const [fields, setFields] = useState<Field[]>([])
  const [machineryList, setMachineryList] = useState<MachineryWithTelemetry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })

  const [showFieldBoundaries, setShowFieldBoundaries] = useState(true)
  const [showMachinery, setShowMachinery] = useState(true)
  const [showHeatmap, setShowHeatmap] = useState(initialShowHeatmap)
  const [showLabels, setShowLabels] = useState(true)
  const [heatmapRadius, setHeatmapRadius] = useState(40)
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.6)

  const [hoveredField, setHoveredField] = useState<Field | null>(null)
  const [hoveredMachinery, setHoveredMachinery] = useState<MachineryWithTelemetry | null>(null)
  const [selectedField, setSelectedField] = useState<Field | null>(null)
  const [selectedMachinery, setSelectedMachinery] = useState<MachineryWithTelemetry | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; content: React.ReactNode } | null>(null)

  const [bounds, setBounds] = useState({ minLng: 0, maxLng: 0, minLat: 0, maxLat: 0 })
  const padding = 60

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      const [fieldsRes, machineryRes, telemetryRes] = await Promise.all([
        getFields(),
        getMachineryList(),
        getRealtimeTelemetry(),
      ])

      if (!fieldsRes.success || !machineryRes.success || !telemetryRes.success) {
        throw new Error(fieldsRes.error || machineryRes.error || telemetryRes.error || '加载数据失败')
      }

      const fieldsData = fieldsRes.data || []
      const machineryData = machineryRes.data || []
      const telemetryData = telemetryRes.data || []

      const telemetryMap = new Map(
        telemetryData.map((t) => [
          t.id,
          {
            id: t.id,
            machinery_id: t.id,
            engine_temp: t.engine_temp,
            fuel_level: t.fuel_level,
            rpm: t.rpm,
            speed: t.speed,
            direction: t.direction,
            lat: t.lat,
            lng: t.lng,
            is_running: t.is_running ? 1 : 0,
            timestamp: t.telemetry_time || new Date().toISOString(),
          } as MachineryTelemetry,
        ])
      )

      const machineryWithTelemetry: MachineryWithTelemetry[] = machineryData.map((m) => ({
        ...m,
        telemetry: telemetryMap.get(m.id),
        positionHistory: m.current_lat && m.current_lng ? [
          {
            x: 0,
            y: 0,
            timestamp: Date.now(),
          },
        ] : [],
      }))

      setFields(fieldsData)
      setMachineryList(machineryWithTelemetry)

      let minLng = Infinity,
        maxLng = -Infinity,
        minLat = Infinity,
        maxLat = -Infinity

      fieldsData.forEach((field) => {
        const polygon = parsePolygon(field.location_polygon)
        polygon.forEach(([lng, lat]) => {
          minLng = Math.min(minLng, lng)
          maxLng = Math.max(maxLng, lng)
          minLat = Math.min(minLat, lat)
          maxLat = Math.max(maxLat, lat)
        })
      })

      machineryWithTelemetry.forEach((m) => {
        if (m.current_lng && m.current_lat) {
          minLng = Math.min(minLng, m.current_lng)
          maxLng = Math.max(maxLng, m.current_lng)
          minLat = Math.min(minLat, m.current_lat)
          maxLat = Math.max(maxLat, m.current_lat)
        }
      })

      if (minLng === Infinity) {
        minLng = 116.0
        maxLng = 116.5
        minLat = 39.0
        maxLat = 39.5
      }

      const lngRange = maxLng - minLng
      const latRange = maxLat - minLat
      const expand = Math.max(lngRange, latRange) * 0.1
      setBounds({
        minLng: minLng - expand,
        maxLng: maxLng + expand,
        minLat: minLat - expand,
        maxLat: maxLat + expand,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载数据失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useMachineryTelemetryEvent(
    useCallback(
      (telemetry: MachineryTelemetry) => {
        setMachineryList((prev) =>
          prev.map((m) => {
            if (m.id === telemetry.machinery_id) {
              const newPos = projectToSvg(telemetry.lng || 0, telemetry.lat || 0)
              const newHistory = [...(m.positionHistory || [])]
                .filter((p) => Date.now() - p.timestamp < 3600000)
                .slice(-10)
              newHistory.push({ ...newPos, timestamp: Date.now() })

              return {
                ...m,
                current_lat: telemetry.lat,
                current_lng: telemetry.lng,
                telemetry: { ...telemetry, id: m.id },
                positionHistory: newHistory,
              }
            }
            return m
          })
        )
      },
      [bounds, width, height, padding]
    )
  )

  const projectToSvg = useCallback(
    (lng: number, lat: number): Coordinate => {
      const { minLng, maxLng, minLat, maxLat } = bounds
      const x = ((lng - minLng) / (maxLng - minLng)) * (width - padding * 2) + padding
      const y = ((maxLat - lat) / (maxLat - minLat)) * (height - padding * 2) + padding
      return { x, y }
    },
    [bounds, width, height, padding]
  )

  const polygonToSvgPoints = useCallback(
    (polygon: Array<[number, number]>): string => {
      return polygon
        .map(([lng, lat]) => {
          const { x, y } = projectToSvg(lng, lat)
          return `${x},${y}`
        })
        .join(' ')
    },
    [projectToSvg]
  )

  const heatmapData = useMemo<HeatmapPoint[]>(() => {
    const points: HeatmapPoint[] = []
    machineryList.forEach((m) => {
      ;(m.positionHistory || []).forEach((pos, index) => {
        const { x, y } = projectToSvg(
          m.current_lng || 0,
          m.current_lat || 0
        )
        points.push({
          x,
          y,
          weight: (index + 1) / (m.positionHistory?.length || 1),
        })
      })
    })
    return points
  }, [machineryList, projectToSvg])

  const heatmapGradient = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 1
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    const gradient = ctx.createLinearGradient(0, 0, 256, 0)
    gradient.addColorStop(0, 'rgba(0, 0, 255, 0)')
    gradient.addColorStop(0.2, 'rgba(0, 255, 255, 0.5)')
    gradient.addColorStop(0.4, 'rgba(0, 255, 0, 0.6)')
    gradient.addColorStop(0.6, 'rgba(255, 255, 0, 0.7)')
    gradient.addColorStop(0.8, 'rgba(255, 128, 0, 0.8)')
    gradient.addColorStop(1, 'rgba(255, 0, 0, 0.9)')

    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 256, 1)

    const imageData = ctx.getImageData(0, 0, 256, 1).data
    const colorStops: string[] = []
    for (let i = 0; i < 256; i++) {
      const r = imageData[i * 4]
      const g = imageData[i * 4 + 1]
      const b = imageData[i * 4 + 2]
      const a = imageData[i * 4 + 3]
      colorStops.push(`rgba(${r},${g},${b},${a / 255})`)
    }
    return colorStops
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const newScale = Math.max(0.5, Math.min(3, transform.scale * delta))

    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return

    const mouseX = e.clientX - rect.left
    const mouseY = e.clientY - rect.top

    const newX = mouseX - ((mouseX - transform.x) * newScale) / transform.scale
    const newY = mouseY - ((mouseY - transform.y) * newScale) / transform.scale

    setTransform({ x: newX, y: newY, scale: newScale })
  }, [transform])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true)
      setDragStart({ x: e.clientX - transform.x, y: e.clientY - transform.y })
    }
  }, [transform])

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (isDragging) {
        setTransform((prev) => ({
          ...prev,
          x: e.clientX - dragStart.x,
          y: e.clientY - dragStart.y,
        }))
      }

      const rect = svgRef.current?.getBoundingClientRect()
      if (rect) {
        setTooltip({
          x: e.clientX - rect.left + 10,
          y: e.clientY - rect.top + 10,
          content: null,
        })
      }
    },
    [isDragging, dragStart]
  )

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false)
    setTooltip(null)
    setHoveredField(null)
    setHoveredMachinery(null)
  }, [])

  const resetView = useCallback(() => {
    setTransform({ x: 0, y: 0, scale: 1 })
  }, [])

  const handleFieldClick = useCallback(
    (field: Field) => {
      if (isDragging) return
      setSelectedField(field)
      setSelectedMachinery(null)
      onFieldClick?.(field)
    },
    [isDragging, onFieldClick]
  )

  const handleMachineryClick = useCallback(
    (machinery: MachineryWithTelemetry) => {
      if (isDragging) return
      setSelectedMachinery(machinery)
      setSelectedField(null)
      onMachineryClick?.(machinery)
    },
    [isDragging, onMachineryClick]
  )

  const getMachineryStatus = (machinery: MachineryWithTelemetry): string => {
    if (machinery.telemetry?.is_running) return 'running'
    switch (machinery.status) {
      case '运行中':
        return 'running'
      case '待机':
        return 'standby'
      case '故障':
        return 'fault'
      default:
        return 'offline'
    }
  }

  const renderHeatmap = () => {
    if (!showHeatmap || heatmapData.length === 0) return null

    return (
      <g className="heatmap-layer">
        {heatmapData.map((point, i) => (
          <circle
            key={`heat-${i}`}
            cx={point.x}
            cy={point.y}
            r={heatmapRadius * point.weight}
            fill="url(#heatmapGradient)"
            opacity={heatmapOpacity * point.weight}
            style={{ pointerEvents: 'none' }}
          />
        ))}
        <defs>
          <radialGradient id="heatmapGradient">
            <stop offset="0%" stopColor="#ff0000" stopOpacity="0.9" />
            <stop offset="30%" stopColor="#ff8800" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#ffff00" stopOpacity="0.5" />
            <stop offset="70%" stopColor="#00ff00" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#00ffff" stopOpacity="0" />
          </radialGradient>
        </defs>
      </g>
    )
  }

  const renderFields = () => {
    if (!showFieldBoundaries) return null

    return (
      <g className="fields-layer">
        {fields.map((field) => {
          const polygon = parsePolygon(field.location_polygon)
          if (polygon.length < 3) return null

          const points = polygonToSvgPoints(polygon)
          const progress = calculateGrowthProgress(field)
          const fillColor = getGrowthColor(progress)
          const isHovered = hoveredField?.id === field.id
          const isSelected = selectedField?.id === field.id
          const centroid = d3.polygonCentroid(polygon.map(([lng, lat]) => [
            projectToSvg(lng, lat).x,
            projectToSvg(lng, lat).y,
          ]))

          return (
            <g key={field.id}>
              <polygon
                points={points}
                fill={fillColor}
                stroke={isSelected ? '#fbbf24' : isHovered ? '#4ade80' : '#15803d'}
                strokeWidth={isSelected ? 3 : isHovered ? 2 : 1}
                className="cursor-pointer transition-all duration-200"
                style={{ filter: isHovered || isSelected ? 'drop-shadow(0 0 8px rgba(34, 197, 94, 0.5))' : 'none' }}
                onClick={() => handleFieldClick(field)}
                onMouseEnter={() => {
                  setHoveredField(field)
                  setTooltip((prev) =>
                    prev
                      ? {
                          ...prev,
                          content: (
                            <div className="bg-gray-900/95 backdrop-blur-sm border border-green-500/30 rounded-lg p-3 text-white text-sm shadow-xl">
                              <div className="font-semibold text-green-400">
                                {field.code} - {field.name}
                              </div>
                              <div className="mt-1 text-gray-300">作物: {field.crop_name || '未种植'}</div>
                              <div className="text-gray-300">面积: {field.area}{field.unit}</div>
                              <div className="text-gray-300">进度: {progress}%</div>
                              <div className="mt-2 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                            </div>
                          ),
                        }
                      : prev
                  )
                }}
                onMouseLeave={() => {
                  setHoveredField(null)
                  setTooltip(null)
                }}
              />
              {showLabels && (
                <g style={{ pointerEvents: 'none' }}>
                  <text
                    x={centroid[0]}
                    y={centroid[1] - 5}
                    textAnchor="middle"
                    className="text-xs font-bold fill-gray-900"
                    style={{ fontSize: 12 / transform.scale }}
                  >
                    {field.code}
                  </text>
                  <text
                    x={centroid[0]}
                    y={centroid[1] + 10}
                    textAnchor="middle"
                    className="text-xs fill-gray-800"
                    style={{ fontSize: 10 / transform.scale }}
                  >
                    {field.crop_name || ''}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </g>
    )
  }

  const renderMachinery = () => {
    if (!showMachinery) return null

    return (
      <g className="machinery-layer">
        {machineryList.map((machinery) => {
          if (!machinery.current_lat || !machinery.current_lng) return null

          const pos = projectToSvg(machinery.current_lng, machinery.current_lat)
          const status = getMachineryStatus(machinery)
          const statusColor = MachineryStatusColor[status]
          const isHovered = hoveredMachinery?.id === machinery.id
          const isSelected = selectedMachinery?.id === machinery.id
          const direction = machinery.telemetry?.direction || 0

          return (
            <g key={machinery.id}>
              {machinery.positionHistory && machinery.positionHistory.length > 1 && (
                <polyline
                  points={machinery.positionHistory
                    .map((p) => `${p.x},${p.y}`)
                    .join(' ')}
                  fill="none"
                  stroke={statusColor}
                  strokeWidth={2}
                  strokeDasharray="4,4"
                  opacity={0.5}
                  style={{ pointerEvents: 'none' }}
                />
              )}

              <g
                transform={`translate(${pos.x}, ${pos.y}) rotate(${direction})`}
                className="cursor-pointer"
                onClick={() => handleMachineryClick(machinery)}
                onMouseEnter={() => {
                  setHoveredMachinery(machinery)
                  setTooltip((prev) =>
                    prev
                      ? {
                          ...prev,
                          content: (
                            <div className="bg-gray-900/95 backdrop-blur-sm border border-gray-600/30 rounded-lg p-3 text-white text-sm shadow-xl min-w-[200px]">
                              <div className="font-semibold text-lg">{machinery.name}</div>
                              <div className="text-gray-400 text-xs mt-0.5">{machinery.code}</div>
                              <div className="mt-2 space-y-1">
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: statusColor }}
                                  />
                                  <span className="text-gray-300">
                                    状态: {status === 'running' ? '运行中' : status === 'standby' ? '待机' : status === 'fault' ? '故障' : '离线'}
                                  </span>
                                </div>
                                {machinery.telemetry && (
                                  <>
                                    <div className="flex items-center gap-2 text-gray-300">
                                      <Gauge size={14} className="text-blue-400" />
                                      <span>速度: {machinery.telemetry.speed?.toFixed(1) || 0} km/h</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-300">
                                      <Thermometer size={14} className="text-red-400" />
                                      <span>温度: {machinery.telemetry.engine_temp?.toFixed(0) || 0}°C</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-300">
                                      <Fuel size={14} className="text-yellow-400" />
                                      <span>油量: {machinery.telemetry.fuel_level?.toFixed(0) || 0}%</span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          ),
                        }
                      : prev
                  )
                }}
                onMouseLeave={() => {
                  setHoveredMachinery(null)
                  setTooltip(null)
                }}
              >
                <circle
                  r={20 / transform.scale}
                  fill={statusColor}
                  fillOpacity={0.2}
                  stroke={statusColor}
                  strokeWidth={2}
                  className={status === 'running' ? 'animate-pulse' : ''}
                />
                <foreignObject
                  x={-12 / transform.scale}
                  y={-12 / transform.scale}
                  width={24 / transform.scale}
                  height={24 / transform.scale}
                >
                  <div
                    className="flex items-center justify-center w-full h-full"
                    style={{ color: statusColor, transform: `rotate(${-direction}deg)` }}
                  >
                    <Tractor size={20 / transform.scale} fill="currentColor" />
                  </div>
                </foreignObject>
                {(isHovered || isSelected) && (
                  <text
                    y={30 / transform.scale}
                    textAnchor="middle"
                    className="text-xs font-semibold fill-white"
                    style={{
                      fontSize: 11 / transform.scale,
                      transform: `rotate(${-direction}deg)`,
                      transformOrigin: 'center',
                    }}
                  >
                    {machinery.name}
                  </text>
                )}
              </g>
            </g>
          )
        })}
      </g>
    )
  }

  const renderScaleBar = () => {
    const { minLng, maxLng, minLat, maxLat } = bounds
    const latRange = maxLat - minLat
    const metersPerPixel = (latRange * 111000) / (height - padding * 2)
    const scaleMeters = Math.pow(10, Math.floor(Math.log10(metersPerPixel * 100)))
    const scalePixels = scaleMeters / metersPerPixel

    return (
      <g className="scale-bar" transform={`translate(${padding}, ${height - 30})`}>
        <line
          x1={0}
          y1={0}
          x2={scalePixels}
          y2={0}
          stroke="#d1d5db"
          strokeWidth={2}
        />
        <line x1={0} y1={-5} x2={0} y2={5} stroke="#d1d5db" strokeWidth={2} />
        <line x1={scalePixels} y1={-5} x2={scalePixels} y2={5} stroke="#d1d5db" strokeWidth={2} />
        <text
          x={scalePixels / 2}
          y={20}
          textAnchor="middle"
          className="text-xs fill-gray-400"
          style={{ fontSize: 10 }}
        >
          {scaleMeters >= 1000 ? `${scaleMeters / 1000} km` : `${scaleMeters} m`}
        </text>
      </g>
    )
  }

  const renderCompass = () => {
    const compassSize = 40
    const x = width - padding - compassSize / 2
    const y = padding + compassSize / 2

    return (
      <g className="compass" transform={`translate(${x}, ${y})`}>
        <circle r={compassSize / 2} fill="#1f2937" fillOpacity={0.9} stroke="#374151" strokeWidth={1} />
        <polygon points="0,-15 -6,5 6,5" fill="#ef4444" />
        <polygon points="0,15 -6,-5 6,-5" fill="#9ca3af" />
        <text y={-20} textAnchor="middle" className="text-xs font-bold fill-red-500" style={{ fontSize: 10 }}>
          N
        </text>
        <Navigation size={16} className="text-gray-400" style={{ transform: 'translate(-8px, -8px)' }} />
      </g>
    )
  }

  const renderControls = () => (
    <div className="absolute top-4 right-4 bg-gray-900/80 backdrop-blur-md border border-gray-700/50 rounded-xl p-4 shadow-xl">
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-700/50">
        <Layers size={16} className="text-green-400" />
        <span className="text-white font-semibold text-sm">图层控制</span>
      </div>
      <div className="space-y-2">
        <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
          <button
            onClick={() => setShowFieldBoundaries(!showFieldBoundaries)}
            className="w-5 h-5 rounded flex items-center justify-center transition-colors"
            style={{ backgroundColor: showFieldBoundaries ? '#22c55e' : '#374151' }}
          >
            {showFieldBoundaries ? <Eye size={12} className="text-white" /> : <EyeOff size={12} className="text-gray-400" />}
          </button>
          地块边界
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
          <button
            onClick={() => setShowMachinery(!showMachinery)}
            className="w-5 h-5 rounded flex items-center justify-center transition-colors"
            style={{ backgroundColor: showMachinery ? '#22c55e' : '#374151' }}
          >
            {showMachinery ? <Eye size={12} className="text-white" /> : <EyeOff size={12} className="text-gray-400" />}
          </button>
          农机位置
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
          <button
            onClick={() => setShowHeatmap(!showHeatmap)}
            className="w-5 h-5 rounded flex items-center justify-center transition-colors"
            style={{ backgroundColor: showHeatmap ? '#22c55e' : '#374151' }}
          >
            {showHeatmap ? <Eye size={12} className="text-white" /> : <EyeOff size={12} className="text-gray-400" />}
          </button>
          热力图
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
          <button
            onClick={() => setShowLabels(!showLabels)}
            className="w-5 h-5 rounded flex items-center justify-center transition-colors"
            style={{ backgroundColor: showLabels ? '#22c55e' : '#374151' }}
          >
            {showLabels ? <Eye size={12} className="text-white" /> : <EyeOff size={12} className="text-gray-400" />}
          </button>
          地块标签
        </label>
      </div>
      {showHeatmap && (
        <div className="mt-4 pt-3 border-t border-gray-700/50 space-y-3">
          <div>
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>热力半径</span>
              <span>{heatmapRadius}px</span>
            </div>
            <input
              type="range"
              min="20"
              max="80"
              value={heatmapRadius}
              onChange={(e) => setHeatmapRadius(Number(e.target.value))}
              className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>透明度</span>
              <span>{Math.round(heatmapOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={heatmapOpacity * 100}
              onChange={(e) => setHeatmapOpacity(Number(e.target.value) / 100)}
              className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
            />
          </div>
        </div>
      )}
      <button
        onClick={resetView}
        className="w-full mt-4 flex items-center justify-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg text-sm font-medium transition-colors"
      >
        <Maximize size={14} />
        重置视图
      </button>
    </div>
  )

  const renderDetailPopup = () => {
    if (!selectedField && !selectedMachinery) return null

    return (
      <div className="absolute bottom-4 left-4 bg-gray-900/95 backdrop-blur-md border border-gray-700/50 rounded-xl p-5 shadow-2xl max-w-md w-full">
        <div className="flex justify-between items-start mb-3">
          <h3 className="text-lg font-semibold text-white">
            {selectedField ? `${selectedField.code} - ${selectedField.name}` : selectedMachinery?.name}
          </h3>
          <button
            onClick={() => {
              setSelectedField(null)
              setSelectedMachinery(null)
            }}
            className="text-gray-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        {selectedField && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">作物</span>
              <span className="text-white">{selectedField.crop_name || '未种植'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">面积</span>
              <span className="text-white">{selectedField.area} {selectedField.unit}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">土壤类型</span>
              <span className="text-white">{selectedField.soil_type || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">肥力等级</span>
              <span className="text-white">{selectedField.soil_fertility || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">种植日期</span>
              <span className="text-white">{selectedField.planting_date || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">预计收获</span>
              <span className="text-white">{selectedField.expected_harvest_date || '-'}</span>
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-400">生长进度</span>
                <span className="text-green-400 font-medium">{calculateGrowthProgress(selectedField)}%</span>
              </div>
              <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-600 to-green-400 transition-all duration-500"
                  style={{ width: `${calculateGrowthProgress(selectedField)}%` }}
                />
              </div>
            </div>
            <button
              onClick={() => onFieldClick?.(selectedField)}
              className="w-full mt-4 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              查看详情
            </button>
          </div>
        )}

        {selectedMachinery && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">编号</span>
              <span className="text-white">{selectedMachinery.code}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">类型</span>
              <span className="text-white">{selectedMachinery.type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">状态</span>
              <span
                className="font-medium"
                style={{ color: MachineryStatusColor[getMachineryStatus(selectedMachinery)] }}
              >
                {getMachineryStatus(selectedMachinery) === 'running'
                  ? '运行中'
                  : getMachineryStatus(selectedMachinery) === 'standby'
                    ? '待机'
                    : getMachineryStatus(selectedMachinery) === 'fault'
                      ? '故障'
                      : '离线'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">累计工时</span>
              <span className="text-white">{selectedMachinery.running_hours} 小时</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">操作员</span>
              <span className="text-white">{selectedMachinery.operator_name || '-'}</span>
            </div>
            {selectedMachinery.telemetry && (
              <div className="mt-3 p-3 bg-gray-800/50 rounded-lg">
                <div className="text-xs text-gray-400 mb-2">实时数据</div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center gap-2">
                    <Gauge size={14} className="text-blue-400" />
                    <span className="text-white">{selectedMachinery.telemetry.speed?.toFixed(1) || 0} km/h</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Thermometer size={14} className="text-red-400" />
                    <span className="text-white">{selectedMachinery.telemetry.engine_temp?.toFixed(0) || 0}°C</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Fuel size={14} className="text-yellow-400" />
                    <span className="text-white">{selectedMachinery.telemetry.fuel_level?.toFixed(0) || 0}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Navigation size={14} className="text-green-400" />
                    <span className="text-white">{selectedMachinery.telemetry.direction?.toFixed(0) || 0}°</span>
                  </div>
                </div>
              </div>
            )}
            <button
              onClick={() => onMachineryClick?.(selectedMachinery)}
              className="w-full mt-4 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              查看详情
            </button>
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div
        ref={containerRef}
        className="relative bg-gray-900 rounded-xl flex items-center justify-center"
        style={{ width, height }}
      >
        <div className="text-gray-400">加载地图数据中...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div
        ref={containerRef}
        className="relative bg-gray-900 rounded-xl flex items-center justify-center"
        style={{ width, height }}
      >
        <div className="text-center">
          <div className="text-red-400 mb-2">加载失败</div>
          <div className="text-gray-400 text-sm mb-4">{error}</div>
          <button
            onClick={loadData}
            className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg text-sm transition-colors"
          >
            重新加载
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`relative bg-gray-900 rounded-xl overflow-hidden ${className}`}
      style={{ width, height }}
    >
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="cursor-grab active:cursor-grabbing"
        style={{ cursor: isDragging ? 'grabbing' : 'grab', background: '#111827' }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1f2937" strokeWidth="0.5" />
          </pattern>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width={width} height={height} fill="url(#grid)" />

        <g
          transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}
          style={{ transition: isDragging ? 'none' : 'transform 0.1s ease-out' }}
        >
          {renderHeatmap()}
          {renderFields()}
          {renderMachinery()}
        </g>

        {renderScaleBar()}
        {renderCompass()}
      </svg>

      {tooltip?.content && (
        <div
          className="absolute pointer-events-none z-10"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translateX(0)',
          }}
        >
          {tooltip.content}
        </div>
      )}

      {renderControls()}
      {renderDetailPopup()}

      <div className="absolute bottom-4 right-4 flex items-center gap-2 bg-gray-900/80 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs text-gray-400">
        <MapPin size={12} className="text-green-400" />
        <span>缩放: {Math.round(transform.scale * 100)}%</span>
      </div>
    </div>
  )
}

export default memo(FarmMap)
