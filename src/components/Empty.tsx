import React, { forwardRef, ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { cn } from '../lib/utils'

interface EmptyProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: ReactNode
  title?: string
  description?: string
  action?: ReactNode
  iconSize?: 'sm' | 'md' | 'lg'
}

const iconSizeClasses = {
  sm: 'w-12 h-12',
  md: 'w-16 h-16',
  lg: 'w-20 h-20'
}

const Empty = forwardRef<HTMLDivElement, EmptyProps>(
  ({
    icon,
    title = '暂无数据',
    description = '当前没有可显示的数据',
    action,
    iconSize = 'md',
    className,
    ...props
  }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'flex flex-col items-center justify-center py-12 px-4 text-center animate-fade-in',
          className
        )}
        role="status"
        aria-live="polite"
        {...props}
      >
        <div className="mb-4 text-dark-500">
          {icon || (
            <Inbox
              className={cn(
                'mx-auto opacity-50',
                iconSizeClasses[iconSize]
              )}
              aria-hidden="true"
            />
          )}
        </div>
        {title && (
          <h3 className="text-lg font-semibold text-dark-200 mb-2">
            {title}
          </h3>
        )}
        {description && (
          <p className="text-sm text-dark-400 mb-6 max-w-md">
            {description}
          </p>
        )}
        {action && (
          <div className="flex items-center gap-3">
            {action}
          </div>
        )}
      </div>
    )
  }
)

Empty.displayName = 'Empty'

export default Empty
