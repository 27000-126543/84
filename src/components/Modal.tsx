import React, { forwardRef, ReactNode, useEffect, useCallback } from 'react'
import { X } from 'lucide-react'
import { cn } from '../lib/utils'

interface ModalProps {
  open: boolean
  title?: string
  children?: ReactNode
  onClose: () => void
  onConfirm?: () => void
  onCancel?: () => void
  confirmText?: string
  cancelText?: string
  showConfirm?: boolean
  showCancel?: boolean
  closeOnOverlayClick?: boolean
  closeOnEsc?: boolean
  footer?: ReactNode
  width?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  className?: string
}

const widthClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  full: 'max-w-full mx-4'
}

const Modal = forwardRef<HTMLDivElement, ModalProps>(
  (
    {
      open,
      title,
      children,
      onClose,
      onConfirm,
      onCancel,
      confirmText = '确认',
      cancelText = '取消',
      showConfirm = true,
      showCancel = true,
      closeOnOverlayClick = true,
      closeOnEsc = true,
      footer,
      width = 'md',
      className
    },
    ref
  ) => {
    const handleKeyDown = useCallback(
      (e: KeyboardEvent) => {
        if (closeOnEsc && e.key === 'Escape' && open) {
          onClose()
        }
      },
      [closeOnEsc, onClose, open]
    )

    useEffect(() => {
      if (open) {
        document.addEventListener('keydown', handleKeyDown)
        document.body.style.overflow = 'hidden'
      }
      return () => {
        document.removeEventListener('keydown', handleKeyDown)
        document.body.style.overflow = ''
      }
    }, [open, handleKeyDown])

    const handleOverlayClick = (e: React.MouseEvent) => {
      if (closeOnOverlayClick && e.target === e.currentTarget) {
        onClose()
      }
    }

    const handleConfirm = () => {
      onConfirm?.()
      onClose()
    }

    const handleCancel = () => {
      onCancel?.()
      onClose()
    }

    if (!open) return null

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
        onClick={handleOverlayClick}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
      >
        <div className="absolute inset-0 bg-dark-950/80 backdrop-blur-sm" />
        <div
          ref={ref}
          className={cn(
            'glass-card relative w-full animate-slide-up',
            widthClasses[width],
            className
          )}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1 text-dark-400 hover:text-dark-200 transition-colors rounded-lg hover:bg-dark-700"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>

          {title && (
            <div className="px-6 py-4 border-b border-dark-700">
              <h2
                id="modal-title"
                className="text-lg font-semibold text-dark-100"
              >
                {title}
              </h2>
            </div>
          )}

          <div className="px-6 py-4 text-dark-200">
            {children}
          </div>

          {footer !== null && (
            <div className="px-6 py-4 border-t border-dark-700 flex justify-end gap-3">
              {footer || (
                <>
                  {showCancel && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={handleCancel}
                    >
                      {cancelText}
                    </button>
                  )}
                  {showConfirm && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={handleConfirm}
                    >
                      {confirmText}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }
)

Modal.displayName = 'Modal'

export default Modal
