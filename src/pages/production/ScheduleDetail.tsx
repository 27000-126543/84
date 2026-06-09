import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  useParams,
  useNavigate,
} from 'react-router-dom'
import {
  Edit,
  Trash2,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Star,
  Calendar,
  Clock,
  Package,
  Factory,
  ListChecks,
  Cpu,
  FileCheck,
  ChevronRight,
  User,
  MessageSquare,
  Play,
  Square,
  ThumbsUp,
  XCircle,
  AlertCircle,
  FlaskConical,
  Settings,
  Wrench,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import Breadcrumb from '../../components/Breadcrumb'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getProductionSchedule,
  approveProductionSchedule,
  startProduction,
  completeProduction,
  updateProductionSchedule,
  deleteProductionSchedule,
} from '../../services/api'
import type { ProductionSchedule } from '../../types'

interface RawMaterial {
  id: string
  name: string
  required_quantity: number
  unit: string
  current_stock: number
  is_sufficient: boolean
}

interface ProcessStep {
  step_order: number
  step_name: string
  estimated_time: number
  equipment_required: string
  description?: string
}

interface EquipmentAssignment {
  id: string
  name: string
  code: string
  status: string
  estimated_start_time: string
  estimated_end_time: string
  estimated_hours: number
}

interface ApprovalRecord {
  status: string
  approver_name?: string
  approval_comments?: string
  timestamp: string
}

function ScheduleDetailSkeleton(): JSX.Element {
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

      <div className="h-10 w-96 bg-dark-700 rounded-lg" />

      <div className="glass-card p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-4 w-16 bg-dark-700 rounded" />
              <div className="h-5 w-32 bg-dark-700 rounded" />
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
        <div className="space-y-3">
          <div className="flex justify-between">
            <div className="h-4 w-24 bg-dark-700 rounded" />
            <div className="h-4 w-12 bg-dark-700 rounded" />
          </div>
          <div className="h-3 w-full bg-dark-700 rounded-full" />
          <div className="flex justify-between">
            <div className="h-4 w-24 bg-dark-700 rounded" />
            <div className="h-4 w-12 bg-dark-700 rounded" />
          </div>
          <div className="h-3 w-full bg-dark-700 rounded-full" />
        </div>
      </div>

      <div className="h-10 w-[500px] bg-dark-700 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="glass-card p-6">
            <div className="h-64 bg-dark-700 rounded-lg" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="h-6 w-24 bg-dark-700 rounded mb-4" />
            <div className="h-48 bg-dark-700 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  )
}

function ProductionProgressBar({
  plannedStartDate,
  plannedEndDate,
  actualStartDate,
  actualEndDate,
  status,
}: {
  plannedStartDate?: string
  plannedEndDate?: string
  actualStartDate?: string
  actualEndDate?: string
  status: string
}): JSX.Element {
  const { plannedProgress, actualProgress, plannedDaysElapsed, plannedDaysRemaining, actualDaysElapsed } = useMemo(() => {
    const now = Date.now()
    let plannedProgress = 0
    let actualProgress = 0
    let plannedDaysElapsed = 0
    let plannedDaysRemaining = 0
    let actualDaysElapsed = 0

    if (plannedStartDate && plannedEndDate) {
      const pStart = new Date(plannedStartDate).getTime()
      const pEnd = new Date(plannedEndDate).getTime()
      const pTotal = pEnd - pStart
      const pElapsed = now - pStart

      plannedProgress = pTotal > 0 ? Math.min(100, Math.max(0, (pElapsed / pTotal) * 100)) : 0
      plannedDaysElapsed = Math.max(0, Math.floor(pElapsed / (1000 * 60 * 60 * 24)))
      plannedDaysRemaining = Math.max(0, Math.ceil((pEnd - now) / (1000 * 60 * 60 * 24)))
    }

    if (actualStartDate) {
      const aStart = new Date(actualStartDate).getTime()
      const aElapsed = now - aStart
      actualDaysElapsed = Math.max(0, Math.floor(aElapsed / (1000 * 60 * 60 * 24)))

      if (actualEndDate) {
        const aEnd = new Date(actualEndDate).getTime()
        const aTotal = aEnd - aStart
        const aElapsed2 = aEnd - aStart
        actualProgress = aTotal > 0 ? Math.min(100, Math.max(0, (aElapsed2 / aTotal) * 100)) : 100
      } else if (status === 'completed') {
        actualProgress = 100
      } else if (status === 'in_production') {
        if (plannedStartDate && plannedEndDate) {
          const pTotal = new Date(plannedEndDate).getTime() - new Date(plannedStartDate).getTime()
          actualProgress = pTotal > 0 ? Math.min(100, Math.max(0, (aElapsed / pTotal) * 100)) : 50
        } else {
          actualProgress = 50
        }
      }
    }

    return { plannedProgress, actualProgress, plannedDaysElapsed, plannedDaysRemaining, actualDaysElapsed }
  }, [plannedStartDate, plannedEndDate, actualStartDate, actualEndDate, status])

  const getProgressColor = (progress: number): string => {
    if (progress >= 100) return 'bg-success-500'
    if (progress >= 60) return 'bg-primary-500'
    if (progress >= 30) return 'bg-warning-500'
    return 'bg-primary-400'
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-6">
        <Clock className="w-5 h-5 text-primary-400" />
        <h3 className="text-lg font-semibold">生产进度</h3>
      </div>

      <div className="space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-secondary-500" />
              <span className="text-dark-400">计划进度</span>
            </div>
            <span className="font-medium">{plannedProgress.toFixed(1)}%</span>
          </div>
          <div className="relative">
            <div className="h-3 bg-dark-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-secondary-500/60 rounded-full transition-all duration-500"
                style={{ width: `${plannedProgress}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-dark-500">
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{plannedStartDate || '--'}</span>
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{plannedEndDate || '--'}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-primary-500" />
              <span className="text-dark-400">实际进度</span>
            </div>
            <span className="font-medium">{actualProgress.toFixed(1)}%</span>
          </div>
          <div className="relative">
            <div className="h-3 bg-dark-700 rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  getProgressColor(actualProgress)
                )}
                style={{ width: `${actualProgress}%` }}
              />
            </div>
            <div
              className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg border-2 border-primary-500"
              style={{ left: `calc(${actualProgress}% - 8px)` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-dark-500">
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{actualStartDate || '未开始'}</span>
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{actualEndDate || '未完成'}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-dark-700">
          <div className="text-center">
            <p className="text-2xl font-bold text-primary-400">{plannedDaysElapsed}</p>
            <p className="text-xs text-dark-400 mt-1">计划已过天数</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-warning-400">{plannedDaysRemaining}</p>
            <p className="text-xs text-dark-400 mt-1">计划剩余天数</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-success-400">{actualDaysElapsed}</p>
            <p className="text-xs text-dark-400 mt-1">实际生产天数</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function PriorityStars({ priority }: { priority: number }): JSX.Element {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={cn(
            'w-4 h-4',
            i < priority ? 'text-warning-400 fill-warning-400' : 'text-dark-600'
          )}
        />
      ))}
    </div>
  )
}

function BasicInfoTab({ schedule }: { schedule: ProductionSchedule }): JSX.Element {
  const infoItems = [
    {
      label: '排产编号',
      value: schedule.id,
      icon: <ListChecks className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '订单编号',
      value: schedule.order_no,
      icon: <FileCheck className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '产品名称',
      value: schedule.product_name,
      icon: <Package className="w-4 h-4 text-success-400" />,
    },
    {
      label: '批次号',
      value: schedule.batch_no,
      icon: <FlaskConical className="w-4 h-4 text-warning-400" />,
    },
    {
      label: '生产数量',
      value: `${schedule.quantity} ${schedule.unit}`,
      icon: <Settings className="w-4 h-4 text-danger-400" />,
    },
    {
      label: '计量单位',
      value: schedule.unit,
      icon: <Package className="w-4 h-4 text-primary-400" />,
    },
    {
      label: '清洗切换时间',
      value: `${schedule.cleaning_switch_time} 分钟`,
      icon: <Clock className="w-4 h-4 text-secondary-400" />,
    },
    {
      label: '预估总工时',
      value: schedule.total_estimated_time ? `${schedule.total_estimated_time} 小时` : '--',
      icon: <Calendar className="w-4 h-4 text-success-400" />,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileCheck className="w-5 h-5 text-primary-400" />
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
                <p className="text-base font-medium mt-0.5 font-mono">{item.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <Calendar className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">时间信息</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-4 h-4 text-secondary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">计划开始时间</p>
              <p className="text-base font-medium mt-0.5">{schedule.planned_start_date || '--'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-4 h-4 text-warning-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">计划完成时间</p>
              <p className="text-base font-medium mt-0.5">{schedule.planned_end_date || '--'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Play className="w-4 h-4 text-success-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">实际开始时间</p>
              <p className="text-base font-medium mt-0.5">{schedule.actual_start_date || '--'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <CheckCircle className="w-4 h-4 text-primary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">实际完成时间</p>
              <p className="text-base font-medium mt-0.5">{schedule.actual_end_date || '--'}</p>
            </div>
          </div>
        </div>
      </div>

      {schedule.resource_conflicts && (
        <div className="glass-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-warning-400" />
            <h3 className="text-lg font-semibold">资源冲突提示</h3>
          </div>
          <p className="text-dark-300">{schedule.resource_conflicts}</p>
        </div>
      )}
    </div>
  )
}

function RawMaterialsTab({ schedule }: { schedule: ProductionSchedule }): JSX.Element {
  const materials = useMemo((): RawMaterial[] => {
    if (schedule.raw_material_required) {
      try {
        return JSON.parse(schedule.raw_material_required)
      } catch {
        return []
      }
    }
    return []
  }, [schedule.raw_material_required])

  if (materials.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Package className="w-5 h-5 text-secondary-400" />
          <h3 className="text-lg font-semibold">原料需求</h3>
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <Package className="w-12 h-12 mb-2" />
          <span>暂无原料需求数据</span>
        </div>
      </div>
    )
  }

  const sufficientCount = materials.filter(m => m.is_sufficient).length

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-secondary-400" />
            <h3 className="text-lg font-semibold">原料需求</h3>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge type="success" text={`充足 ${sufficientCount}/${materials.length}`} size="sm" />
            {sufficientCount < materials.length && (
              <StatusBadge type="warning" text={`不足 ${materials.length - sufficientCount}`} size="sm" />
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-dark-700">
                <th className="text-left py-3 px-4 text-sm font-medium text-dark-400">原料名称</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">需求数量</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">当前库存</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">差额</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-dark-400">状态</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((material, index) => {
                const diff = material.current_stock - material.required_quantity
                return (
                  <tr key={index} className="border-b border-dark-800 hover:bg-dark-800/50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-primary-400" />
                        <span className="font-medium">{material.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      {material.required_quantity} {material.unit}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      {material.current_stock} {material.unit}
                    </td>
                    <td className={cn(
                      'py-3 px-4 text-center font-mono',
                      diff >= 0 ? 'text-success-400' : 'text-danger-400'
                    )}>
                      {diff >= 0 ? '+' : ''}{diff} {material.unit}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge
                        type={material.is_sufficient ? 'success' : 'danger'}
                        text={material.is_sufficient ? '充足' : '不足'}
                        size="sm"
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function ProcessFlowTab({ schedule }: { schedule: ProductionSchedule }): JSX.Element {
  const steps = useMemo((): ProcessStep[] => {
    if (schedule.process_steps) {
      try {
        return JSON.parse(schedule.process_steps)
      } catch {
        return []
      }
    }
    return []
  }, [schedule.process_steps])

  if (steps.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <ListChecks className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">工艺流程</h3>
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <ListChecks className="w-12 h-12 mb-2" />
          <span>暂无工艺流程数据</span>
        </div>
      </div>
    )
  }

  const totalTime = steps.reduce((sum, step) => sum + step.estimated_time, 0)

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-primary-400" />
            <h3 className="text-lg font-semibold">工艺流程</h3>
          </div>
          <span className="text-sm text-dark-400">
            共 {steps.length} 步，预计总时长 {totalTime} 分钟
          </span>
        </div>

        <div className="relative">
          {steps.map((step, index) => (
            <div key={index} className="relative flex gap-4 pb-8 last:pb-0">
              {index < steps.length - 1 && (
                <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-dark-700" />
              )}
              <div className="flex-shrink-0">
                <div className="w-10 h-10 rounded-full bg-primary-600 flex items-center justify-center text-white font-bold z-10 relative">
                  {step.step_order}
                </div>
              </div>
              <div className="flex-1 bg-dark-800/50 rounded-lg p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="font-semibold text-lg">{step.step_name}</h4>
                    {step.description && (
                      <p className="text-sm text-dark-400 mt-1">{step.description}</p>
                    )}
                  </div>
                  <StatusBadge
                    type="info"
                    text={`${step.estimated_time} 分钟`}
                    size="sm"
                  />
                </div>
                <div className="flex items-center gap-2 text-sm text-dark-400">
                  <Wrench className="w-4 h-4" />
                  <span>设备要求：{step.equipment_required}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function EquipmentTab({ schedule }: { schedule: ProductionSchedule }): JSX.Element {
  const equipment = useMemo((): EquipmentAssignment[] => {
    if (schedule.process_steps) {
      try {
        const steps = JSON.parse(schedule.process_steps) as ProcessStep[]
        return steps.map((step, index) => ({
          id: `eq-${index}`,
          name: step.equipment_required,
          code: `EQ-${String(index + 1).padStart(3, '0')}`,
          status: 'available',
          estimated_start_time: schedule.planned_start_date || '',
          estimated_end_time: schedule.planned_end_date || '',
          estimated_hours: Math.ceil(step.estimated_time / 60),
        }))
      } catch {
        return []
      }
    }
    return []
  }, [schedule.process_steps, schedule.planned_start_date, schedule.planned_end_date])

  if (equipment.length === 0) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Cpu className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">设备分配</h3>
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-dark-400">
          <Cpu className="w-12 h-12 mb-2" />
          <span>暂无设备分配数据</span>
        </div>
      </div>
    )
  }

  const getEquipmentStatus = (status: string): 'success' | 'warning' | 'danger' | 'info' => {
    switch (status) {
      case 'available':
        return 'success'
      case 'in_use':
        return 'warning'
      case 'maintenance':
        return 'danger'
      default:
        return 'info'
    }
  }

  const getEquipmentStatusText = (status: string): string => {
    switch (status) {
      case 'available':
        return '可用'
      case 'in_use':
        return '使用中'
      case 'maintenance':
        return '维修中'
      default:
        return status
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-primary-400" />
            <h3 className="text-lg font-semibold">设备分配</h3>
          </div>
          <span className="text-sm text-dark-400">
            共 {equipment.length} 台设备
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {equipment.map((eq, index) => (
            <div key={index} className="bg-dark-800/50 rounded-lg p-4">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
                    <Factory className="w-5 h-5 text-primary-400" />
                  </div>
                  <div>
                    <h4 className="font-semibold">{eq.name}</h4>
                    <p className="text-xs text-dark-400 font-mono">{eq.code}</p>
                  </div>
                </div>
                <StatusBadge
                  type={getEquipmentStatus(eq.status)}
                  text={getEquipmentStatusText(eq.status)}
                  size="sm"
                />
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-dark-400">预计使用时间</span>
                  <span className="font-mono">{eq.estimated_hours} 小时</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-dark-400">预计开始</span>
                  <span className="font-mono">{eq.estimated_start_time || '--'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-dark-400">预计结束</span>
                  <span className="font-mono">{eq.estimated_end_time || '--'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ApprovalTimelineTab({ schedule }: { schedule: ProductionSchedule }): JSX.Element {
  const timeline = useMemo((): ApprovalRecord[] => {
    const records: ApprovalRecord[] = [
      {
        status: 'submitted',
        timestamp: schedule.created_at,
      },
    ]

    if (schedule.approver_name || schedule.approved_at) {
      records.push({
        status: schedule.status === 'rejected' ? 'rejected' : 'approved',
        approver_name: schedule.approver_name,
        approval_comments: schedule.approval_comments,
        timestamp: schedule.approved_at || schedule.created_at,
      })
    }

    if (schedule.actual_start_date) {
      records.push({
        status: 'in_production',
        timestamp: schedule.actual_start_date,
      })
    }

    if (schedule.actual_end_date || schedule.status === 'completed') {
      records.push({
        status: 'completed',
        timestamp: schedule.actual_end_date || schedule.created_at,
      })
    }

    return records
  }, [schedule])

  const getStepIcon = (status: string) => {
    switch (status) {
      case 'submitted':
        return <FileCheck className="w-5 h-5" />
      case 'approved':
        return <ThumbsUp className="w-5 h-5" />
      case 'rejected':
        return <XCircle className="w-5 h-5" />
      case 'in_production':
        return <Play className="w-5 h-5" />
      case 'completed':
        return <CheckCircle className="w-5 h-5" />
      default:
        return <AlertCircle className="w-5 h-5" />
    }
  }

  const getStepColor = (status: string): string => {
    switch (status) {
      case 'submitted':
        return 'bg-secondary-500 border-secondary-500'
      case 'approved':
        return 'bg-success-500 border-success-500'
      case 'rejected':
        return 'bg-danger-500 border-danger-500'
      case 'in_production':
        return 'bg-primary-500 border-primary-500'
      case 'completed':
        return 'bg-success-500 border-success-500'
      default:
        return 'bg-dark-500 border-dark-500'
    }
  }

  const getStepText = (status: string): string => {
    switch (status) {
      case 'submitted':
        return '提交排产'
      case 'approved':
        return '审批通过'
      case 'rejected':
        return '审批拒绝'
      case 'in_production':
        return '开始生产'
      case 'completed':
        return '生产完成'
      default:
        return status
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileCheck className="w-5 h-5 text-primary-400" />
          <h3 className="text-lg font-semibold">审批记录</h3>
        </div>

        <div className="relative pl-8">
          {timeline.map((record, index) => (
            <div key={index} className="relative pb-8 last:pb-0">
              {index < timeline.length - 1 && (
                <div className="absolute left-[-24px] top-8 bottom-0 w-0.5 bg-dark-700" />
              )}
              <div className="absolute left-[-32px] top-0">
                <div className={cn(
                  'w-8 h-8 rounded-full border-4 flex items-center justify-center text-white z-10 relative',
                  getStepColor(record.status)
                )}>
                  {getStepIcon(record.status)}
                </div>
              </div>
              <div className="bg-dark-800/50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold">{getStepText(record.status)}</h4>
                  <span className="text-xs text-dark-400">
                    {new Date(record.timestamp).toLocaleString('zh-CN')}
                  </span>
                </div>
                {record.approver_name && (
                  <div className="flex items-center gap-2 text-sm text-dark-300 mb-2">
                    <User className="w-4 h-4 text-primary-400" />
                    <span>审批人：{record.approver_name}</span>
                  </div>
                )}
                {record.approval_comments && (
                  <div className="flex items-start gap-2 text-sm text-dark-300">
                    <MessageSquare className="w-4 h-4 text-secondary-400 flex-shrink-0 mt-0.5" />
                    <span>审批意见：{record.approval_comments}</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {timeline.length < 4 && (
            <>
              {timeline.length === 1 && (
                <div className="relative pb-8">
                  <div className="absolute left-[-24px] top-8 bottom-0 w-0.5 bg-dark-700" />
                  <div className="absolute left-[-32px] top-0">
                    <div className="w-8 h-8 rounded-full border-4 border-dark-600 bg-dark-800 flex items-center justify-center text-dark-500 z-10 relative">
                      <ThumbsUp className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="bg-dark-800/30 rounded-lg p-4 border border-dashed border-dark-700">
                    <h4 className="font-semibold text-dark-500">待审批</h4>
                  </div>
                </div>
              )}
              {(timeline.length === 1 || timeline.length === 2) && (
                <div className="relative pb-8">
                  <div className="absolute left-[-24px] top-8 bottom-0 w-0.5 bg-dark-700" />
                  <div className="absolute left-[-32px] top-0">
                    <div className="w-8 h-8 rounded-full border-4 border-dark-600 bg-dark-800 flex items-center justify-center text-dark-500 z-10 relative">
                      <Play className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="bg-dark-800/30 rounded-lg p-4 border border-dashed border-dark-700">
                    <h4 className="font-semibold text-dark-500">待生产</h4>
                  </div>
                </div>
              )}
              {(timeline.length === 1 || timeline.length === 2 || timeline.length === 3) && (
                <div className="relative">
                  <div className="absolute left-[-32px] top-0">
                    <div className="w-8 h-8 rounded-full border-4 border-dark-600 bg-dark-800 flex items-center justify-center text-dark-500 z-10 relative">
                      <CheckCircle className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="bg-dark-800/30 rounded-lg p-4 border border-dashed border-dark-700">
                    <h4 className="font-semibold text-dark-500">待完成</h4>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ScheduleDetail(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [schedule, setSchedule] = useState<ProductionSchedule | null>(null)
  const [activeTab, setActiveTab] = useState<'basic' | 'materials' | 'process' | 'equipment' | 'approval'>('basic')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showApproveModal, setShowApproveModal] = useState(false)
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject'>('approve')
  const [approvalComments, setApprovalComments] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const fetchData = useCallback(async (scheduleId: string): Promise<void> => {
    setLoading(true)
    setError(null)

    try {
      const res = await getProductionSchedule(scheduleId)

      if (res.success && res.data) {
        setSchedule(res.data)
      } else {
        setError(res.error || '获取排产详情失败')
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
      navigate(`/production/schedules/new?id=${id}`)
    }
  }, [id, navigate])

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await deleteProductionSchedule(id)
      if (res.success) {
        navigate('/production/schedules')
      } else {
        setError(res.error || '删除失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setActionLoading(false)
      setShowDeleteConfirm(false)
    }
  }, [id, navigate])

  const handleApprove = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await approveProductionSchedule(id, {
        action: approvalAction,
        comments: approvalComments,
      })
      if (res.success && res.data) {
        setSchedule(res.data)
        setShowApproveModal(false)
        setApprovalComments('')
      } else {
        setError(res.error || '审批失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '审批失败')
    } finally {
      setActionLoading(false)
    }
  }, [id, approvalAction, approvalComments])

  const handleStartProduction = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await startProduction(id)
      if (res.success && res.data) {
        setSchedule(res.data)
      } else {
        setError(res.error || '开始生产失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '开始生产失败')
    } finally {
      setActionLoading(false)
    }
  }, [id])

  const handleCompleteProduction = useCallback(async (): Promise<void> => {
    if (!id) return

    setActionLoading(true)
    try {
      const res = await completeProduction(id)
      if (res.success && res.data) {
        setSchedule(res.data)
      } else {
        setError(res.error || '完成生产失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '完成生产失败')
    } finally {
      setActionLoading(false)
    }
  }, [id])

  const handleBack = useCallback((): void => {
    navigate('/production/schedules')
  }, [navigate])

  const getStatusBadgeType = (status: string): 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'inactive' => {
    switch (status) {
      case 'pending':
        return 'pending'
      case 'approved':
        return 'info'
      case 'in_production':
        return 'success'
      case 'completed':
        return 'success'
      case 'rejected':
        return 'danger'
      case 'cancelled':
        return 'inactive'
      default:
        return 'info'
    }
  }

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'pending':
        return '待审批'
      case 'approved':
        return '已审批'
      case 'in_production':
        return '生产中'
      case 'completed':
        return '已完成'
      case 'rejected':
        return '已拒绝'
      case 'cancelled':
        return '已取消'
      default:
        return status
    }
  }

  const canEdit = schedule && ['pending', 'rejected'].includes(schedule.status)
  const canDelete = schedule && ['pending', 'rejected'].includes(schedule.status)
  const canApprove = schedule && schedule.status === 'pending'
  const canStart = schedule && schedule.status === 'approved'
  const canComplete = schedule && schedule.status === 'in_production'

  if (loading) {
    return (
      <div className="h-full p-6 overflow-auto">
        <Breadcrumb className="mb-6" />
        <ScheduleDetailSkeleton />
      </div>
    )
  }

  if (error && !schedule) {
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

  if (!schedule) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center">
        <ListChecks className="w-16 h-16 text-dark-500 mb-4" />
        <h2 className="text-xl font-semibold mb-2">排产不存在</h2>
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
    { key: 'basic' as const, label: '基本信息', icon: <FileCheck className="w-4 h-4" /> },
    { key: 'materials' as const, label: '原料需求', icon: <Package className="w-4 h-4" /> },
    { key: 'process' as const, label: '工艺流程', icon: <ListChecks className="w-4 h-4" /> },
    { key: 'equipment' as const, label: '设备分配', icon: <Cpu className="w-4 h-4" /> },
    { key: 'approval' as const, label: '审批记录', icon: <CheckCircle className="w-4 h-4" /> },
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
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold">排产详情</h1>
            <StatusBadge
              type={getStatusBadgeType(schedule.status)}
              text={getStatusText(schedule.status)}
              size="md"
            />
            <PriorityStars priority={schedule.priority} />
          </div>
          <p className="text-dark-400 mt-1">排产编号：{schedule.id}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回列表</span>
          </button>
          {canEdit && (
            <button
              onClick={handleEdit}
              className="flex items-center gap-2 px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg transition-colors"
            >
              <Edit className="w-4 h-4" />
              <span>编辑</span>
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-danger-600/20 hover:bg-danger-600/30 text-danger-400 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>删除</span>
            </button>
          )}
          {canApprove && (
            <>
              <button
                onClick={() => {
                  setApprovalAction('approve')
                  setShowApproveModal(true)
                }}
                className="flex items-center gap-2 px-4 py-2 bg-success-600 hover:bg-success-500 text-white rounded-lg transition-colors"
              >
                <ThumbsUp className="w-4 h-4" />
                <span>审批通过</span>
              </button>
              <button
                onClick={() => {
                  setApprovalAction('reject')
                  setShowApproveModal(true)
                }}
                className="flex items-center gap-2 px-4 py-2 bg-danger-600 hover:bg-danger-500 text-white rounded-lg transition-colors"
              >
                <XCircle className="w-4 h-4" />
                <span>审批拒绝</span>
              </button>
            </>
          )}
          {canStart && (
            <button
              onClick={handleStartProduction}
              disabled={actionLoading}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>开始生产</span>
            </button>
          )}
          {canComplete && (
            <button
              onClick={handleCompleteProduction}
              disabled={actionLoading}
              className="flex items-center gap-2 px-4 py-2 bg-success-600 hover:bg-success-500 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              <Square className="w-4 h-4" />
              <span>完成生产</span>
            </button>
          )}
        </div>
      </div>

      <div className="glass-card p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <ListChecks className="w-4 h-4 text-primary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">排产编号</p>
              <p className="text-base font-medium mt-0.5 font-mono">{schedule.id}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <FileCheck className="w-4 h-4 text-secondary-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">订单编号</p>
              <p className="text-base font-medium mt-0.5 font-mono">{schedule.order_no}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <Package className="w-4 h-4 text-success-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">产品名称</p>
              <p className="text-base font-medium mt-0.5">{schedule.product_name}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dark-700 flex items-center justify-center flex-shrink-0">
              <FlaskConical className="w-4 h-4 text-warning-400" />
            </div>
            <div>
              <p className="text-sm text-dark-400">批次号</p>
              <p className="text-base font-medium mt-0.5 font-mono">{schedule.batch_no}</p>
            </div>
          </div>
        </div>
      </div>

      <ProductionProgressBar
        plannedStartDate={schedule.planned_start_date}
        plannedEndDate={schedule.planned_end_date}
        actualStartDate={schedule.actual_start_date}
        actualEndDate={schedule.actual_end_date}
        status={schedule.status}
      />

      <div className="flex gap-1 mb-6 bg-dark-800/50 p-1 rounded-lg w-fit overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200 whitespace-nowrap',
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
          {activeTab === 'basic' && <BasicInfoTab schedule={schedule} />}
          {activeTab === 'materials' && <RawMaterialsTab schedule={schedule} />}
          {activeTab === 'process' && <ProcessFlowTab schedule={schedule} />}
          {activeTab === 'equipment' && <EquipmentTab schedule={schedule} />}
          {activeTab === 'approval' && <ApprovalTimelineTab schedule={schedule} />}
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Star className="w-5 h-5 text-warning-400" />
              <h3 className="text-lg font-semibold">优先级</h3>
            </div>
            <div className="flex items-center gap-3">
              <PriorityStars priority={schedule.priority} />
              <span className="text-dark-400">
                {schedule.priority === 1 ? '最低' :
                 schedule.priority === 2 ? '较低' :
                 schedule.priority === 3 ? '普通' :
                 schedule.priority === 4 ? '较高' : '最高'}
              </span>
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <ListChecks className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold">排产概览</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">订单编号</span>
                <span className="font-medium font-mono">{schedule.order_no}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">产品名称</span>
                <span className="font-medium">{schedule.product_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">生产数量</span>
                <span className="font-medium">{schedule.quantity} {schedule.unit}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">批次号</span>
                <span className="font-medium font-mono">{schedule.batch_no}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">当前状态</span>
                <StatusBadge
                  type={getStatusBadgeType(schedule.status)}
                  text={getStatusText(schedule.status)}
                  size="sm"
                />
              </div>
              {schedule.approver_name && (
                <div className="flex justify-between text-sm">
                  <span className="text-dark-400">审批人</span>
                  <span className="font-medium">{schedule.approver_name}</span>
                </div>
              )}
            </div>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Calendar className="w-5 h-5 text-secondary-400" />
              <h3 className="text-lg font-semibold">创建信息</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">创建时间</span>
                <span className="font-mono text-xs">
                  {new Date(schedule.created_at).toLocaleString('zh-CN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showDeleteConfirm && (
        <Modal
          open={showDeleteConfirm}
          title="确认删除"
          onClose={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
          confirmText={actionLoading ? '删除中...' : '确认删除'}
          cancelText="取消"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-danger-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-danger-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">确认删除</h3>
                <p className="text-sm text-dark-400">此操作不可恢复</p>
              </div>
            </div>
            <p className="text-dark-300">
              您确定要删除排产 <span className="font-semibold text-white font-mono">{schedule.id}</span> 吗？
              删除后相关数据将永久丢失。
            </p>
          </div>
        </Modal>
      )}

      {showApproveModal && (
        <Modal
          open={showApproveModal}
          title={approvalAction === 'approve' ? '审批通过' : '审批拒绝'}
          onClose={() => {
            setShowApproveModal(false)
            setApprovalComments('')
          }}
          onConfirm={handleApprove}
          confirmText={actionLoading ? '提交中...' : '确认提交'}
          cancelText="取消"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className={cn(
                'w-12 h-12 rounded-full flex items-center justify-center',
                approvalAction === 'approve' ? 'bg-success-500/20' : 'bg-danger-500/20'
              )}>
                {approvalAction === 'approve' ? (
                  <ThumbsUp className="w-6 h-6 text-success-400" />
                ) : (
                  <XCircle className="w-6 h-6 text-danger-400" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold">
                  {approvalAction === 'approve' ? '审批通过' : '审批拒绝'}
                </h3>
                <p className="text-sm text-dark-400">排产编号：{schedule.id}</p>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">
                审批意见 {approvalAction === 'reject' && <span className="text-danger-400">*</span>}
              </label>
              <textarea
                value={approvalComments}
                onChange={(e) => setApprovalComments(e.target.value)}
                placeholder={approvalAction === 'approve' ? '请输入审批意见（可选）' : '请输入拒绝原因'}
                className="w-full px-4 py-3 bg-dark-700 border border-dark-600 rounded-lg text-white placeholder-dark-500 focus:outline-none focus:border-primary-500 resize-none"
                rows={4}
                required={approvalAction === 'reject'}
              />
            </div>
          </div>
        </Modal>
      )}

      {actionLoading && (
        <Loading text="操作中..." overlay fullscreen />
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
