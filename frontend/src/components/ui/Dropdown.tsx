import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

interface DropdownProps {
  trigger: (props: { open: boolean; toggle: () => void; ref: (el: HTMLElement | null) => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu' }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'start' | 'end'
  width?: number
  className?: string
}

/** Menu rendered in a portal and positioned under its trigger. Closes on Esc, outside click and scroll. */
export function Dropdown({ trigger, children, align = 'end', width = 224, className }: DropdownProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLElement | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const close = useCallback(() => setOpen(false), [])

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const r = triggerRef.current.getBoundingClientRect()
    const menuH = menuRef.current?.offsetHeight ?? 0
    const below = r.bottom + 8 + menuH < window.innerHeight
    const left = align === 'end' ? r.right - width : r.left
    setPos({
      top: below ? r.bottom + 8 : Math.max(8, r.top - menuH - 8),
      left: Math.min(Math.max(8, left), window.innerWidth - width - 8),
    })
  }, [open, align, width])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!menuRef.current?.contains(t) && !triggerRef.current?.contains(t)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        triggerRef.current?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])
        const i = items.indexOf(document.activeElement as HTMLElement)
        const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length
        items[next]?.focus()
      }
    }
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus())
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  return (
    <>
      {trigger({
        open,
        toggle: () => setOpen((o) => !o),
        ref: (el) => {
          triggerRef.current = el
        },
        'aria-expanded': open,
        'aria-haspopup': 'menu',
      })}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            // React events bubble through portals; keep menu clicks away from clickable rows
            onClick={(e) => e.stopPropagation()}
            style={{ top: pos.top, left: pos.left, width }}
            className={cn('fixed z-[90] overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift animate-[fade-up_.15s_ease-out_both]', className)}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  )
}

const itemClass = (danger?: boolean) =>
  cn(
    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[14px] outline-none transition-colors [&>svg]:size-4 [&>svg]:shrink-0',
    danger ? 'text-danger hover:bg-danger-soft focus:bg-danger-soft' : 'text-ink-soft hover:bg-cream hover:text-ink focus:bg-cream focus:text-ink',
  )

export function MenuItem({ children, onClick, to, danger, close }: { children: ReactNode; onClick?: () => void; to?: string; danger?: boolean; close?: () => void }) {
  if (to) {
    return (
      <Link role="menuitem" to={to} className={itemClass(danger)} onClick={close}>
        {children}
      </Link>
    )
  }
  return (
    <button
      role="menuitem"
      type="button"
      className={itemClass(danger)}
      onClick={() => {
        close?.()
        onClick?.()
      }}
    >
      {children}
    </button>
  )
}

export const MenuSeparator = () => <div className="my-1.5 h-px bg-line" role="separator" />
