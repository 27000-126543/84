import React, { forwardRef, HTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'

interface LoadingProps extends HTMLAttributes<HTMLDivElement> {
  text?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  fullscreen?: boolean
  overlay?: boolean
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-12 h-12'
}

const textSizeClasses = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
  xl: 'text-lg'
}

const Loading = forwardRef<HTMLDivElement, LoadingProps>(
  ({ text = '加载中...', size = 'md', fullscreen = false, overlay = false, className, ...props }, ref) => {
    const wrapperClasses = cn(
      'flex flex-col items-center justify-center gap-3',
      fullscreen ? 'fixed inset-0 z-50' : 'w-full h-full min-h-[200px]',
      overlay && 'bg-dark-900/80 backdrop-blur-sm',
      className
    )

    return (
      <div
        ref={ref}
        className={wrapperClasses}
        role="status"
        aria-live="polite"
        aria-busy="true"
        {...props}
      >
        <Loader2
          className={cn(
            'text-primary-500 animate-spin',
            sizeClasses[size]
          )}
        />
        {text && (
          <span
            className={cn(
              'text-dark-300 font-medium',
              textSizeClasses[size]
            )}
          >
            {text}
          </span>
        )}
        <span className="sr-only">Loading...</span>
      </div>
    )
  }
)

Loading.displayName = 'Loading'

export default Loading
