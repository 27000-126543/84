import React, { forwardRef, ReactNode } from 'react'
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Clock,
  Power,
  Ban
} from 'lucide-react'
import { cn } from '../lib/utils'

type StatusType = 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'

interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  type?: StatusType
  text?: string
  icon?: ReactNode | boolean
  color?: string
  backgroundColor?: string
  size?: 'sm' | 'md' | 'lg'
  dot?: boolean
}

const statusConfig: Record<StatusType, {
  icon: ReactNode
  classes: string
  dotClasses: string
}> = {
  success: {
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    classes: 'bg-primary-500/20 text-primary-400 border-primary-500/30',
    dotClasses: 'bg-primary-500'
  },
  warning: {
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
    classes: 'bg-warning-500/20 text-warning-400 border-warning-500/30',
    dotClasses: 'bg-warning-500'
  },
  danger: {
    icon: <XCircle className="w-3.5 h-3.5" />,
    classes: 'bg-danger-500/20 text-danger-400 border-danger-500/30',
    dotClasses: 'bg-danger-500'
  },
  info: {
    icon: <Info className="w-3.5 h-3.5" />,
    classes: 'bg-secondary-500/20 text-secondary-400 border-secondary-500/30',
    dotClasses: 'bg-secondary-500'
  },
  pending: {
    icon: <Clock className="w-3.5 h-3.5" />,
    classes: 'bg-warning-500/20 text-warning-400 border-warning-500/30',
    dotClasses: 'bg-warning-500'
  },
  active: {
    icon: <Power className="w-3.5 h-3.5" />,
    classes: 'bg-primary-500/20 text-primary-400 border-primary-500/30',
    dotClasses: 'bg-primary-500'
  },
  inactive: {
    icon: <Ban className="w-3.5 h-3.5" />,
    classes: 'bg-dark-500/20 text-dark-400 border-dark-500/30',
    dotClasses: 'bg-dark-500'
  }
}

const sizeClasses = {
  sm: 'px-2 py-0.5 text-xs gap-1',
  md: 'px-2.5 py-0.5 text-xs gap-1.5',
  lg: 'px-3 py-1 text-sm gap-2'
}

const dotSizeClasses = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5'
}

const StatusBadge = forwardRef<HTMLSpanElement, StatusBadgeProps>(
  (
    {
      type = 'info',
      text,
      icon,
      color,
      backgroundColor,
      size = 'md',
      dot = false,
      className,
      style,
      ...props
    },
    ref
  ) => {
    const config = statusConfig[type]
    const customStyle = color || backgroundColor
      ? {
          ...(color && { color }),
          ...(backgroundColor && { backgroundColor }),
          ...style
        }
      : style

    const renderIcon = () => {
      if (icon === false) return null
      if (icon === true || icon === undefined) {
        return dot ? (
          <span
            className={cn(
              'rounded-full flex-shrink-0',
              dotSizeClasses[size],
              config.dotClasses
            )}
            style={color ? { backgroundColor: color } : undefined}
          />
        ) : (
          <span className="flex-shrink-0">{config.icon}</span>
        )
      }
      return <span className="flex-shrink-0">{icon}</span>
    }

    return (
      <span
        ref={ref}
        className={cn(
          'status-badge inline-flex items-center border',
          config.classes,
          sizeClasses[size],
          className
        )}
        style={customStyle}
        role="status"
        {...props}
      >
        {renderIcon()}
        {text && <span>{text}</span>}
      </span>
    )
  }
)

StatusBadge.displayName = 'StatusBadge'

export default StatusBadge
