import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button, IconButton, type ButtonVariant } from './Button'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Hide the × and ignore Esc/backdrop (e.g. session-expiring prompt). */
  dismissible?: boolean
  tone?: 'default' | 'danger'
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({ open, onClose, title, description, icon, children, footer, size = 'md', dismissible = true, tone = 'default' }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const trigger = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    // Focus the first form control, else the first focusable element
    const first = panel?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), textarea, select') ?? focusables()[0]
    requestAnimationFrame(() => first?.focus())
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation()
        onCloseRef.current()
      }
      if (e.key === 'Tab') {
        const els = focusables()
        if (!els.length) return
        const firstEl = els[0]!
        const lastEl = els[els.length - 1]!
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault()
          lastEl.focus()
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault()
          firstEl.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = prevOverflow
      trigger?.focus?.()
    }
  }, [open, dismissible])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-night/45 backdrop-blur-[2px] animate-[fade-up_.2s_ease-out_both]" onClick={() => dismissible && onClose()} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={cn(
          'relative w-full overflow-hidden rounded-t-[24px] border border-line bg-surface shadow-modal sm:rounded-[24px] animate-fade-up',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-2xl',
        )}
      >
        <div className="flex items-start gap-4 px-6 pt-6">
          {icon && (
            <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-brand')}>
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} className="display text-[26px] leading-tight">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1.5 text-[15px] text-muted">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <IconButton aria-label="Close dialog" size="sm" onClick={onClose} className="-mr-2 -mt-1">
              <X className="size-[18px]" />
            </IconButton>
          )}
        </div>
        {children && <div className="max-h-[65vh] overflow-y-auto px-6 pb-2 pt-5">{children}</div>}
        {footer && <div className="mt-4 flex flex-col-reverse gap-2 border-t border-line bg-cream/60 px-6 py-4 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

interface ConfirmProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: ReactNode
  description?: ReactNode
  confirmLabel: string
  variant?: ButtonVariant
  loading?: boolean
  icon?: ReactNode
  children?: ReactNode
  confirmDisabled?: boolean
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel, variant = 'danger', loading, icon, children, confirmDisabled }: ConfirmProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      icon={icon}
      size="sm"
      tone={variant === 'danger' ? 'danger' : 'default'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  )
}
