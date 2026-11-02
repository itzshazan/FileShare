import { useState, type ReactNode } from 'react'
import { AlertCircle, Check, ChevronLeft, ChevronRight, Copy, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'
import { Button } from './Button'
import { Logo } from './Logo'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-brand', className)} aria-label="Loading" />
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-cream">
      <Logo />
      <Spinner />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-ink/[0.07]', className)} aria-hidden />
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="hidden h-3.5 w-16 sm:block" />
          <Skeleton className="hidden h-3.5 w-20 md:block" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, description, action, className }: { icon: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-brand-soft blur-xl" aria-hidden />
        <div className="relative flex size-16 items-center justify-center rounded-[20px] border border-line bg-surface text-brand shadow-card [&>svg]:size-7">{icon}</div>
      </div>
      <h3 className="display text-[24px]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[15px] text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong.', onRetry, className }: { message?: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)} role="alert">
      <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-danger-soft text-danger">
        <AlertCircle className="size-6" />
      </div>
      <p className="font-semibold text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" icon={<RefreshCw className="size-4" />} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

const AVATAR_TINTS = ['bg-[#FA5D00]', 'bg-[#2A59C1]', 'bg-[#188433]', 'bg-[#7C5CD6]', 'bg-[#C2410C]', 'bg-[#0F766E]', 'bg-[#B4235A]']

export function avatarTint(seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TINTS[h % AVATAR_TINTS.length]!
}

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const sizes = { xs: 'size-6 text-[10px]', sm: 'size-8 text-[12px]', md: 'size-10 text-[14px]', lg: 'size-14 text-[18px]', xl: 'size-24 text-[30px]' }
  return (
    <span
      className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', sizes[size], avatarTint(name), className)}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ emails, max = 3 }: { emails: string[]; max?: number }) {
  const shown = emails.slice(0, max)
  const extra = emails.length - shown.length
  return (
    <div className="flex items-center -space-x-2" title={emails.join(', ')}>
      {shown.map((e) => (
        <Avatar key={e} name={e.split('@')[0]!.replace(/[._]/g, ' ')} size="xs" className="ring-2 ring-surface" />
      ))}
      {extra > 0 && <span className="flex size-6 items-center justify-center rounded-full bg-sand text-[10px] font-semibold text-ink-soft ring-2 ring-surface">+{extra}</span>}
    </div>
  )
}

export function ProgressBar({ value, tone = 'brand', className, label }: { value: number; tone?: 'brand' | 'success' | 'danger' | 'warning'; className?: string; label?: string }) {
  const color = { brand: 'bg-brand', success: 'bg-success', danger: 'bg-danger', warning: 'bg-warning' }[tone]
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-ink/[0.08]', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', color)} style={{ width: `${v}%` }} />
    </div>
  )
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copied to clipboard')
  } catch {
    toast.error('Could not copy. Select the text and copy it manually.')
  }
}

export function CopyButton({ value, label = 'Copy', className, compact }: { value: string; label?: string; className?: string; compact?: boolean }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await copyText(value)
        setDone(true)
        setTimeout(() => setDone(false), 1600)
      }}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-surface font-medium text-ink-soft transition-colors hover:border-ink/40 hover:text-ink',
        compact ? 'size-8 justify-center' : 'h-8 px-3 text-[13px]',
        className,
      )}
      aria-label={label}
    >
      {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {!compact && (done ? 'Copied' : label)}
    </button>
  )
}

export function HexValue({ value, label }: { value: string; label?: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-cream p-1.5 pl-3.5">
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink-soft" title={value}>
        {value}
      </code>
      <CopyButton value={value} label={label ?? 'Copy'} />
    </div>
  )
}

export function Pagination({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1)
  return (
    <nav className="flex flex-col items-center justify-between gap-3 border-t border-line px-5 py-4 sm:flex-row" aria-label="Pagination">
      <p className="text-[14px] text-muted">
        Showing <span className="font-semibold text-ink">{from}–{to}</span> of <span className="font-semibold text-ink">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft className="size-4" />}>
          Prev
        </Button>
        {nums.map((n, i) => (
          <span key={n} className="flex items-center">
            {i > 0 && n - nums[i - 1]! > 1 && <span className="px-1 text-muted">…</span>}
            <button
              type="button"
              onClick={() => onPage(n)}
              aria-current={n === page ? 'page' : undefined}
              className={cn('size-8 rounded-full text-[14px] font-medium', n === page ? 'bg-ink text-bg' : 'text-ink-soft hover:bg-ink/5')}
            >
              {n}
            </button>
          </span>
        ))}
        <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} iconRight={<ChevronRight className="size-4" />}>
          Next
        </Button>
      </div>
    </nav>
  )
}

export function Card({ children, className, title, action, description, padded = true }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode; description?: ReactNode; padded?: boolean }) {
  return (
    <section className={cn('card shadow-card', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            {title && <h2 className="text-[16px] font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[14px] text-muted">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn(padded && 'p-5 sm:p-6')}>{children}</div>
    </section>
  )
}

export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map((it) => (
        <div key={it.label} className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[180px_1fr] sm:gap-6">
          <dt className="text-[14px] text-muted">{it.label}</dt>
          <dd className="min-w-0 text-[15px] font-medium text-ink">{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}
