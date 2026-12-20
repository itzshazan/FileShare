import { Fragment, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronRight, Download, RefreshCw, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatDateTime, formatWhen } from '@/lib/format'
import { downloadCsv } from '@/lib/csv'
import { useDocumentTitle } from '@/hooks'
import { auditApi, type AuditCategory, type AuditRange } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { AuditAction, AuditEvent } from '@/api/types'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Misc'
import { Tabs } from '@/components/ui/Tabs'

const TABS: { id: AuditCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sign-ins', label: 'Sign-ins' },
  { id: 'files', label: 'File activity' },
  { id: 'alerts', label: 'Alerts' },
]

const CATEGORY_ACTIONS: Record<AuditCategory, AuditAction[]> = {
  all: [
    'LOGIN_SUCCESS', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'LOGOUT', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'FILE_UPLOAD', 'FILE_UPLOAD_REJECTED', 'FILE_DOWNLOAD', 'FILE_VIEW',
    'FILE_RENAME', 'FILE_DELETE', 'FILE_SHARE', 'SHARE_UPDATE', 'SHARE_REVOKE', 'SHARE_REMOVED_BY_RECIPIENT', 'ACCESS_DENIED', 'ACCESS_EXPIRED', 'INTEGRITY_FAILURE',
  ],
  'sign-ins': ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'LOGOUT', 'PASSWORD_CHANGED', 'PASSWORD_RESET'],
  files: ['FILE_UPLOAD', 'FILE_DOWNLOAD', 'FILE_VIEW', 'FILE_RENAME', 'FILE_DELETE', 'FILE_SHARE', 'SHARE_UPDATE', 'SHARE_REVOKE', 'SHARE_REMOVED_BY_RECIPIENT'],
  alerts: ['LOGIN_FAILED', 'ACCOUNT_LOCKED', 'ACCESS_DENIED', 'ACCESS_EXPIRED', 'INTEGRITY_FAILURE', 'FILE_UPLOAD_REJECTED'],
}

const RANGES: { value: AuditRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
]

export function EventBadge({ action, success }: { action: AuditAction; success: boolean }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-semibold', success ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
      {action}
    </span>
  )
}

export function eventSentence(e: AuditEvent): string {
  const who = e.is_me ? 'You' : e.actor_email ?? 'A deleted user'
  const file = e.file_name ?? 'a file'
  const d = e.details as Record<string, string>
  switch (e.action) {
    case 'LOGIN_SUCCESS':
      return `${who} signed in`
    case 'LOGIN_FAILED':
      return `Failed sign-in attempt${d.reason ? ` (${d.reason})` : ''}`
    case 'ACCOUNT_LOCKED':
      return 'Account locked after too many failed attempts'
    case 'LOGOUT':
      return `${who} signed out`
    case 'PASSWORD_CHANGED':
      return `${who} changed the password`
    case 'PASSWORD_RESET':
      return `${who} reset the password with an e-mailed link`
    case 'FILE_UPLOAD':
      return `${who} uploaded and encrypted ${file}`
    case 'FILE_UPLOAD_REJECTED':
      return `Upload rejected: ${d.reason ?? 'invalid file'}`
    case 'FILE_DOWNLOAD':
      return `${who} downloaded ${file} (HMAC verified)`
    case 'FILE_VIEW':
      return `${who} viewed ${file} in the protected viewer (HMAC verified)`
    case 'FILE_RENAME':
      return `${who} renamed ${d.from ?? 'a file'} to ${d.to ?? file}`
    case 'FILE_DELETE':
      return `${who} deleted ${file} (keys crypto-shredded)`
    case 'FILE_SHARE':
      return `${who} shared ${file}${d.recipient ? ` with ${d.recipient}` : ''}`
    case 'SHARE_UPDATE':
      return `${who} updated sharing for ${file}`
    case 'SHARE_REVOKE':
      return `${who} revoked access to ${file}${d.recipient ? ` for ${d.recipient}` : ''}`
    case 'SHARE_REMOVED_BY_RECIPIENT':
      return `${who} removed ${file} from their list`
    case 'ACCESS_DENIED':
      return `${who} was denied access to ${file}${d.reason ? ` (${d.reason})` : ''}`
    case 'ACCESS_EXPIRED':
      return `${who} tried to open ${file} after the share expired`
    case 'INTEGRITY_FAILURE':
      return `Integrity check failed for ${file}: ${d.stage === 'preview' ? 'preview' : 'download'} blocked`
    case 'ACCOUNT_DELETED':
      return 'Account deleted'
  }
}

export function ActivityPage() {
  useDocumentTitle('Activity')
  const { tab } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [expanded, setExpanded] = useState<number | null>(null)
  const category = TABS.find((t) => t.id === tab)?.id
  const range = (params.get('range') ?? '7d') as AuditRange
  const type = params.get('type') ?? ''

  const q = useInfiniteQuery({
    queryKey: ['audit', category, range, type],
    queryFn: ({ pageParam }) => auditApi.list({ category: category!, range, type: type || undefined, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
    enabled: !!category,
  })

  if (!category) return <Navigate to="/app/activity/all" replace />

  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const total = q.data?.pages[0]?.total ?? 0
  const set = (k: string, v: string) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev)
        if (v) n.set(k, v)
        else n.delete(k)
        return n
      },
      { replace: true },
    )

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/app/dashboard' }, { label: 'Activity log' }]}
        title="Activity log"
        subtitle="Every security event on your account and your files."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Download className="size-4" />}
              disabled={!items.length}
              onClick={() =>
                downloadCsv(
                  `secureshare-activity-${category}-${range}.csv`,
                  items.map((e) => ({ time: e.created_at, event: e.action, success: e.success, actor: e.actor_email ?? '', file: e.file_name ?? '', ip: e.ip, device: e.device, details: e.details })),
                )
              }
            >
              Export CSV
            </Button>
            <Button variant="secondary" icon={<RefreshCw className={cn('size-4', q.isRefetching && 'animate-spin')} />} onClick={() => void q.refetch()} aria-label="Refresh">
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </>
        }
      />
      <Tabs
        tabs={TABS}
        value={category}
        onChange={(id) => navigate(`/app/activity/${id}${params.get('range') ? `?range=${params.get('range')}` : ''}`)}
        label="Activity categories"
        idPrefix="activity"
        className="mb-5"
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select size="sm" aria-label="Date range" value={range} onChange={(e) => set('range', e.target.value === '7d' ? '' : e.target.value)} options={RANGES} className="w-40" />
        <Select
          size="sm"
          aria-label="Event type"
          value={type}
          onChange={(e) => set('type', e.target.value)}
          options={[{ value: '', label: 'All event types' }, ...CATEGORY_ACTIONS[category].map((a) => ({ value: a, label: a }))]}
          className="w-60"
        />
        {!q.isLoading && (
          <span className="ml-auto text-[13.5px] text-muted">
            {total} event{total === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className="card overflow-hidden shadow-card" role="tabpanel" id="activity-panel" aria-labelledby={`activity-${category}`}>
        {q.isLoading ? (
          <SkeletonRows rows={8} />
        ) : q.isError ? (
          <ErrorState message={toApiError(q.error).detail} onRetry={() => void q.refetch()} />
        ) : !items.length ? (
          <EmptyState icon={<ShieldCheck />} title="No events in this range" description="Try a longer date range or another event type." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead className="border-b border-line bg-cream/60 text-[13px] text-muted">
                <tr>
                  <th scope="col" className="py-3 pl-5 pr-3 font-semibold">Time</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Event</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Actor</th>
                  <th scope="col" className="px-3 py-3 font-semibold">File</th>
                  <th scope="col" className="px-3 py-3 font-semibold">IP</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Device</th>
                  <th scope="col" className="py-3 pl-3 pr-5 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => (
                  <Fragment key={e.id}>
                    <tr className={cn('border-b border-line transition-colors hover:bg-cream', expanded === e.id && 'bg-cream')}>
                      <td className="whitespace-nowrap py-3 pl-5 pr-3 text-[14px]" title={formatDateTime(e.created_at)}>
                        {formatWhen(e.created_at)}
                      </td>
                      <td className="px-3 py-3">
                        <EventBadge action={e.action} success={e.success} />
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-[14px]">{e.is_me ? <span className="font-semibold">You</span> : e.actor_email ?? <span className="italic text-muted">deleted user</span>}</td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-[14px]">
                        {e.file_id ? (
                          <Link to={`/app/files/${e.file_id}/activity`} className="font-medium hover:text-brand">
                            {e.file_name}
                          </Link>
                        ) : (
                          <span className="text-muted">{e.file_name ?? '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-[12.5px] text-ink-soft">{e.ip}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-[14px] text-ink-soft">{e.device}</td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === e.id ? null : e.id)}
                          aria-expanded={expanded === e.id}
                          aria-label={`Details for ${e.action}`}
                          className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
                        >
                          <ChevronRight className={cn('size-4 transition-transform', expanded === e.id && 'rotate-90')} />
                        </button>
                      </td>
                    </tr>
                    {expanded === e.id && (
                      <tr className="border-b border-line bg-cream">
                        <td colSpan={7} className="px-5 pb-4">
                          <p className="mb-2 text-[14px] text-ink-soft">{eventSentence(e)}</p>
                          <pre className="overflow-x-auto rounded-xl bg-[#1d1e1c] p-4 font-mono text-[12.5px] leading-relaxed text-white/80">
                            {JSON.stringify({ id: e.id, action: e.action, success: e.success, at: e.created_at, user_agent: e.user_agent, ...e.details }, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {q.hasNextPage && (
          <div className="border-t border-line p-4 text-center">
            <Button variant="secondary" size="sm" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
              Load more
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
