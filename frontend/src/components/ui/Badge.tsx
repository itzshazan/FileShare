import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { AccessLevel, ShareStatus } from '@/api/types'

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

const tones: Record<Tone, string> = {
  neutral: 'bg-ink/[0.06] text-ink-soft',
  brand: 'bg-brand-soft text-brand',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
}

export function Badge({ tone = 'neutral', children, className, dot, icon }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean; icon?: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {icon}
      {children}
    </span>
  )
}

export function AccessBadge({ level }: { level: AccessLevel }) {
  if (level === 'owner') return <Badge tone="success">Owner</Badge>
  if (level === 'download') return <Badge tone="info">Can download</Badge>
  return <Badge tone="warning">View only</Badge>
}

export function StatusBadge({ status }: { status: ShareStatus }) {
  const map = { active: ['success', 'Active'], expired: ['neutral', 'Expired'], revoked: ['danger', 'Revoked'] } as const
  const [tone, label] = map[status]
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  )
}

export function EncryptedBadge() {
  return (
    <Badge tone="success" icon={<Lock className="size-3" strokeWidth={2.5} />}>
      Encrypted
    </Badge>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line-strong border-b-2 bg-surface px-1.5 font-mono text-[12px] text-ink-soft">
      {children}
    </kbd>
  )
}
