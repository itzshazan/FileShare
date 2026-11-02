import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface TabDef {
  id: string
  label: ReactNode
  count?: number
  hidden?: boolean
  icon?: ReactNode
}

interface TabsProps {
  tabs: TabDef[]
  value: string
  onChange: (id: string) => void
  label: string
  variant?: 'underline' | 'pill'
  className?: string
  idPrefix?: string
}

/**
 * Accessible tablist (role=tablist/tab, arrow keys, Home/End).
 * Routing is handled by the caller via `onChange`.
 */
export function Tabs({ tabs, value, onChange, label, variant = 'underline', className, idPrefix = 'tab' }: TabsProps) {
  const visible = tabs.filter((t) => !t.hidden)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1
    if (e.key === 'ArrowRight') next = (index + 1) % visible.length
    if (e.key === 'ArrowLeft') next = (index - 1 + visible.length) % visible.length
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = visible.length - 1
    if (next >= 0) {
      e.preventDefault()
      refs.current[next]?.focus()
      onChange(visible[next]!.id)
    }
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'scrollbar-none flex overflow-x-auto',
        variant === 'underline' ? 'gap-6 border-b border-line' : 'gap-1.5 rounded-full border border-line bg-cream p-1.5 w-fit max-w-full',
        className,
      )}
    >
      {visible.map((t, i) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            id={`${idPrefix}-${t.id}`}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors',
              variant === 'underline'
                ? cn('-mb-px border-b-2 pb-3 pt-1 text-[15px]', active ? 'border-brand font-semibold text-ink' : 'border-transparent text-muted hover:text-ink')
                : cn('h-9 rounded-full px-4 text-[14px] font-medium', active ? 'bg-ink text-bg shadow-card' : 'text-ink-soft hover:bg-surface hover:text-ink'),
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-2 py-px text-[12px] font-semibold',
                  active ? (variant === 'pill' ? 'bg-white/15 text-bg' : 'bg-brand-soft text-brand') : 'bg-ink/[0.06] text-muted',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ children, idPrefix = 'tab', activeId, className }: { children: ReactNode; idPrefix?: string; activeId: string; className?: string }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel`} aria-labelledby={`${idPrefix}-${activeId}`} className={className}>
      {children}
    </div>
  )
}
