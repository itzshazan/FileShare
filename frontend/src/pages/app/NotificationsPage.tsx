import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { BellOff, CheckCheck, MailOpen, Mail, MoreVertical } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatDateTime, formatWhen } from '@/lib/format'
import { useDocumentTitle } from '@/hooks'
import { notificationsApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import { NotificationIcon, useOpenNotification, useUnreadCount } from '@/components/nav/AppNav'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button, IconButton } from '@/components/ui/Button'
import { Dropdown, MenuItem } from '@/components/ui/Dropdown'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Misc'
import { Tabs } from '@/components/ui/Tabs'

export function NotificationsPage() {
  useDocumentTitle('Notifications')
  const { tab } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const open = useOpenNotification()
  const unread = useUnreadCount().data?.count ?? 0
  const valid = tab === 'all' || tab === 'unread'

  const q = useInfiniteQuery({
    queryKey: ['notifications', 'list', tab],
    queryFn: ({ pageParam }) => notificationsApi.list({ unread: tab === 'unread' || undefined, page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
    enabled: valid,
  })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  const readAll = useMutation({ mutationFn: notificationsApi.readAll, onSuccess: invalidate })
  const markUnread = useMutation({ mutationFn: notificationsApi.unread, onSuccess: invalidate })
  const markRead = useMutation({ mutationFn: notificationsApi.read, onSuccess: invalidate })

  if (!valid) return <Navigate to="/app/notifications/all" replace />
  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/app/dashboard' }, { label: 'Notifications' }]}
        title="Notifications"
        subtitle={unread ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}.` : 'You’re all caught up.'}
        actions={
          <Button variant="secondary" icon={<CheckCheck className="size-4" />} disabled={!unread} loading={readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        }
      />
      <Tabs
        tabs={[
          { id: 'all', label: 'All' },
          { id: 'unread', label: 'Unread', count: unread },
        ]}
        value={tab!}
        onChange={(id) => navigate(`/app/notifications/${id}`)}
        label="Notification filters"
        idPrefix="notif"
        className="mb-6"
      />
      <div className="card overflow-hidden shadow-card" role="tabpanel" id="notif-panel" aria-labelledby={`notif-${tab}`}>
        {q.isLoading ? (
          <SkeletonRows rows={5} />
        ) : q.isError ? (
          <ErrorState message={toApiError(q.error).detail} onRetry={() => void q.refetch()} />
        ) : !items.length ? (
          <EmptyState icon={<BellOff />} title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'} description="Shares, downloads and security alerts will show up here." />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((n) => (
              <li key={n.id} className={cn('group relative flex items-start gap-4 px-5 py-4 transition-colors hover:bg-cream sm:px-6', !n.read && 'bg-brand-soft/30')}>
                <button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-4 text-left after:absolute after:inset-0">
                  <NotificationIcon type={n.type} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[15px]', n.read ? 'text-ink-soft' : 'font-semibold text-ink')}>{n.title}</span>
                    <span className="mt-0.5 block text-[14px] text-muted">{n.body}</span>
                    <span className="mt-1 block text-[12.5px] text-muted" title={formatDateTime(n.created_at)}>
                      {formatWhen(n.created_at)}
                    </span>
                  </span>
                </button>
                <div className="relative z-10 flex items-center gap-2">
                  {!n.read && <span className="size-2.5 rounded-full bg-brand" aria-label="Unread" />}
                  <Dropdown
                    width={200}
                    trigger={({ toggle, ref, ...aria }) => (
                      <IconButton ref={ref} size="sm" aria-label="Notification options" onClick={toggle} {...aria}>
                        <MoreVertical className="size-4" />
                      </IconButton>
                    )}
                  >
                    {(close) =>
                      n.read ? (
                        <MenuItem close={close} onClick={() => markUnread.mutate(n.id)}>
                          <Mail /> Mark as unread
                        </MenuItem>
                      ) : (
                        <MenuItem close={close} onClick={() => markRead.mutate(n.id)}>
                          <MailOpen /> Mark as read
                        </MenuItem>
                      )
                    }
                  </Dropdown>
                </div>
              </li>
            ))}
          </ul>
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
