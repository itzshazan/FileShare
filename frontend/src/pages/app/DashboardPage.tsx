import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Download,
  Fingerprint,
  Folder,
  HardDrive,
  Inbox,
  KeyRound,
  Plus,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Sparkles,
  X,
} from 'lucide-react'
import { useRef } from 'react'
import { cn } from '@/lib/cn'
import { useReadyStagger } from '@/lib/motion'
import { CountUp } from '@/components/ui/CountUp'
import { formatBytes, formatDate, formatDateTime, formatExpiry, formatWhen, greeting, isExpiringSoon } from '@/lib/format'
import { useDocumentTitle, useLocalStorage } from '@/hooks'
import { useAuth } from '@/auth/AuthContext'
import { useSessionTimer } from '@/auth/useSessionTimer'
import { useUI } from '@/state/ui'
import { useDashboardSummary } from '@/components/nav/AppNav'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button, IconButton, LinkButton } from '@/components/ui/Button'
import { AccessBadge } from '@/components/ui/Badge'
import { Card, EmptyState, ErrorState, ProgressBar, Skeleton, SkeletonRows } from '@/components/ui/Misc'
import { FileIcon } from '@/components/files/FileIcon'
import { useDownload } from '@/components/files/useFileActions'

function StatCard({ to, icon, label, value, children, tint }: { to: string; icon: ReactNode; label: string; value: ReactNode; children?: ReactNode; tint: string }) {
  return (
    <Link to={to} data-stat className="group card relative overflow-hidden p-4 shadow-card sm:p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-start justify-between">
        <span className={cn('flex size-11 items-center justify-center rounded-2xl [&>svg]:size-5', tint)}>{icon}</span>
        <ArrowUpRight className="size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <p className="mt-4 text-[14px] font-medium text-muted">{label}</p>
      <p className="display mt-0.5 text-[28px] leading-none sm:text-[36px]">{value}</p>
      {children}
    </Link>
  )
}

function Onboarding({ fileCount, onDismiss }: { fileCount: number; onDismiss: () => void }) {
  const { openUpload } = useUI()
  const navigate = useNavigate()
  const steps = [
    { label: 'Upload your first file', done: fileCount > 0, action: openUpload },
    { label: 'Share it with a teammate', done: false, action: () => navigate('/app/files/mine') },
    { label: 'View its encryption details', done: false, action: () => navigate('/how-it-works?tab=upload') },
    { label: 'Check your activity log', done: false, action: () => navigate('/app/activity/all') },
  ]
  return (
    <section className="relative mb-6 overflow-hidden rounded-[24px] bg-[#1d1e1c] p-6 text-white sm:p-8">
      <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-brand/40 blur-[90px]" aria-hidden />
      <IconButton aria-label="Dismiss onboarding" onClick={onDismiss} className="absolute right-3 top-3 text-white/60 hover:bg-white/10 hover:text-white">
        <X className="size-5" />
      </IconButton>
      <div className="relative grid gap-6 lg:grid-cols-[1fr_1.3fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-apricot">
            <Sparkles className="size-4" /> Get started
          </p>
          <h2 className="display mt-2 text-[30px] text-white">Welcome to your encrypted space</h2>
          <p className="mt-1 text-white/65">Four quick steps to see every layer of protection in action.</p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2">
          {steps.map((s, i) => (
            <li key={s.label}>
              <button
                type="button"
                onClick={s.action}
                className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left text-[14.5px] transition-colors hover:bg-white/10"
              >
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', s.done ? 'bg-success text-white' : 'border border-white/30 text-white/70')}>
                  {s.done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn(s.done && 'text-white/50 line-through')}>{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function DashboardPage() {
  useDocumentTitle('Dashboard')
  const { user } = useAuth()
  const { openUpload } = useUI()
  const navigate = useNavigate()
  const { minutesLeft } = useSessionTimer()
  const { data, isLoading, isError, refetch } = useDashboardSummary()
  const { download, busyId } = useDownload()
  const [dismissed, setDismissed] = useLocalStorage('ss.onboardingDismissed', false)
  const [now] = useState(() => new Date())
  const statsRef = useRef<HTMLDivElement>(null)
  const recentRef = useRef<HTMLDivElement>(null)
  useReadyStagger(statsRef, '[data-stat]', !!data, { y: 22, stagger: 0.09, duration: 0.7 })
  useReadyStagger(recentRef, 'li', !isLoading && !!data)

  const firstName = (data?.user.full_name ?? user?.full_name ?? '').split(' ')[0]
  const s = data?.stats
  const storagePct = s ? (s.storage_used_bytes / s.storage_quota_bytes) * 100 : 0

  const alerts = [
    { key: 'LOGIN_FAILED', label: 'Failed logins', icon: ShieldX },
    { key: 'ACCESS_DENIED', label: 'Access denied', icon: ShieldAlert },
    { key: 'ACCESS_EXPIRED', label: 'Expired-access attempts', icon: Clock },
    { key: 'INTEGRITY_FAILURE', label: 'Integrity failures', icon: AlertTriangle, critical: true },
  ] as const

  return (
    <>
      <PageHeader
        title={
          <>
            {greeting(now)}, {firstName} <span aria-hidden>👋</span>
          </>
        }
        subtitle={data?.user.last_login_at ? <>Last login: {formatDateTime(data.user.last_login_at)} from {data.user.last_login_ip}</> : 'This is your first session. Welcome!'}
        actions={
          <Button icon={<Plus className="size-4" strokeWidth={2.5} />} onClick={openUpload}>
            Upload file
          </Button>
        }
      />

      {isError && (
        <Card>
          <ErrorState message="We couldn’t load your dashboard." onRetry={() => void refetch()} />
        </Card>
      )}

      {s && s.my_files === 0 && !dismissed && <Onboarding fileCount={s.my_files} onDismiss={() => setDismissed(true)} />}

      {/* Stat cards */}
      <div ref={statsRef} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {isLoading || !s ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card p-5">
              <Skeleton className="size-11 rounded-2xl" />
              <Skeleton className="mt-4 h-3.5 w-24" />
              <Skeleton className="mt-2 h-8 w-16" />
            </div>
          ))
        ) : (
          <>
            <StatCard to="/app/files/mine" icon={<Folder />} label="My files" value={<CountUp value={s.my_files} />} tint="bg-brand-soft text-brand" />
            <StatCard to="/app/files/mine?sort=size&order=desc" icon={<HardDrive />} label="Storage used" value={<CountUp value={s.storage_used_bytes} format={formatBytes} />} tint="bg-info-soft text-info">
              <ProgressBar value={Math.max(storagePct, s.storage_used_bytes ? 1.5 : 0)} className="mt-3 h-1.5" label="Storage used" />
              <p className="mt-1.5 text-[12.5px] text-muted">
                {storagePct < 1 && s.storage_used_bytes > 0 ? '<1' : storagePct.toFixed(0)}% of {formatBytes(s.storage_quota_bytes)}
              </p>
            </StatCard>
            <StatCard to="/app/files/shared-by-me" icon={<Share2 />} label="Shared by me" value={<CountUp value={s.shared_by_me_active} />} tint="bg-success-soft text-success" />
            <StatCard to="/app/files/shared-with-me" icon={<Inbox />} label="Shared with me" value={<CountUp value={s.shared_with_me_active} />} tint="bg-[#7c5cd6]/10 text-[#7c5cd6]" />
          </>
        )}
      </div>

      <div ref={recentRef} className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* Recent files */}
        <Card title="Recent files" padded={false} action={<LinkButton to="/app/files/mine" variant="link" size="sm" iconRight={<ArrowRight className="size-4" />}>View all</LinkButton>}>
          {isLoading ? (
            <SkeletonRows rows={4} />
          ) : data?.recent_files.length ? (
            <ul className="divide-y divide-line">
              {data.recent_files.map((f) => (
                <li key={f.id} className="group flex cursor-pointer items-center gap-4 px-5 py-3.5 transition-colors hover:bg-cream sm:px-6" onClick={() => navigate(`/app/files/${f.id}/overview`)}>
                  <FileIcon name={f.original_name} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/app/files/${f.id}/overview`} className="block truncate text-[15px] font-semibold hover:text-brand" onClick={(e) => e.stopPropagation()}>
                      {f.original_name}
                    </Link>
                    <p className="text-[13px] text-muted">
                      {formatBytes(f.size_bytes)} · <span title={formatDateTime(f.created_at)}>{formatWhen(f.created_at)}</span>
                    </p>
                  </div>
                  <span className="hidden text-[13px] text-muted sm:block">{f.share_count ? `${f.share_count} share${f.share_count > 1 ? 's' : ''}` : 'Private'}</span>
                  <IconButton
                    aria-label={`Download ${f.original_name}`}
                    size="sm"
                    disabled={busyId === f.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      void download(f)
                    }}
                  >
                    <Download className={cn('size-4', busyId === f.id && 'animate-bounce')} />
                  </IconButton>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Folder />}
              title="No files yet"
              description="Upload your first file and it will be encrypted automatically."
              action={
                <Button onClick={openUpload} icon={<Plus className="size-4" />}>
                  Upload a file
                </Button>
              }
            />
          )}
        </Card>

        {/* Account security */}
        <Card title="Account security">
          <ul className="space-y-3.5">
            {[
              { icon: Fingerprint, text: 'Password hashed with Argon2id' },
              { icon: Clock, text: minutesLeft !== null ? `Session expires in ${minutesLeft} min` : 'Session active' },
              { icon: KeyRound, text: data?.password_changed_at ? `Password last changed ${formatDate(data.password_changed_at)}` : 'Password never changed' },
            ].map((r) => (
              <li key={r.text} className="flex items-center gap-3 text-[14.5px]">
                <span className="flex size-8 items-center justify-center rounded-full bg-success-soft text-success">
                  <r.icon className="size-4" />
                </span>
                {r.text}
              </li>
            ))}
          </ul>
          <LinkButton to="/app/settings/security" variant="secondary" className="mt-6 w-full">
            Change password
          </LinkButton>
        </Card>

        {/* Shared with me */}
        <Card title="Recently shared with you" padded={false} action={<LinkButton to="/app/files/shared-with-me" variant="link" size="sm" iconRight={<ArrowRight className="size-4" />}>View all</LinkButton>}>
          {isLoading ? (
            <SkeletonRows rows={3} />
          ) : data?.recent_shared_with_me.length ? (
            <ul className="divide-y divide-line">
              {data.recent_shared_with_me.map((f) => (
                <li key={f.id}>
                  <Link to={`/app/files/${f.id}/overview`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-cream sm:px-6">
                    <FileIcon name={f.original_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{f.original_name}</p>
                      <p className="truncate text-[13px] text-muted">from {f.owner_email}</p>
                    </div>
                    <div className="hidden flex-col items-end gap-1 sm:flex">
                      <AccessBadge level={f.permission} />
                      <span className={cn('text-[12px]', isExpiringSoon(f.expires_at) ? 'font-semibold text-warning' : 'text-muted')}>{formatExpiry(f.expires_at)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<Inbox />} title="Nothing shared with you yet" />
          )}
        </Card>

        {/* Alerts */}
        <Card title="Security alerts" description="Last 7 days" action={<LinkButton to="/app/activity/all" variant="link" size="sm" iconRight={<ArrowRight className="size-4" />}>View activity log</LinkButton>}>
          <div className="grid grid-cols-2 gap-3">
            {alerts.map((a) => {
              const count = data?.alerts_7d[a.key] ?? 0
              const hot = count > 0 && 'critical' in a
              return (
                <Link
                  key={a.key}
                  to={`/app/activity/alerts?type=${a.key}`}
                  className={cn(
                    'rounded-2xl border p-4 transition-colors',
                    hot ? 'border-danger/30 bg-danger-soft hover:border-danger/50' : count ? 'border-warning/25 bg-warning-soft hover:border-warning/50' : 'border-line hover:border-ink/20',
                  )}
                >
                  <a.icon className={cn('size-5', hot ? 'text-danger' : count ? 'text-warning' : 'text-muted')} />
                  <p className={cn('display mt-2 text-[30px] leading-none', hot && 'text-danger')}>{isLoading ? '–' : count}</p>
                  <p className="mt-1 text-[13px] text-ink-soft">{a.label}</p>
                </Link>
              )
            })}
          </div>
          {!isLoading && Object.values(data?.alerts_7d ?? {}).every((v) => v === 0) && (
            <p className="mt-4 flex items-center gap-2 text-[14px] font-medium text-success">
              <ShieldCheck className="size-4" /> No security alerts this week.
            </p>
          )}
        </Card>
      </div>
    </>
  )
}
