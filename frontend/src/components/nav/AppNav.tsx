import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Bell,
  BellRing,
  ChevronDown,
  Download,
  Folder,
  Globe,
  Inbox,
  Keyboard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { gsap, useGSAP } from '@/lib/gsap'
import { withMotion } from '@/lib/motion'
import { formatBytes, formatRelative } from '@/lib/format'
import { APP_VERSION } from '@/lib/constants'
import { dashboardApi, notificationsApi } from '@/api/endpoints'
import type { AppNotification, NotificationType } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { useUI } from '@/state/ui'
import { Logo, LogoMark } from '@/components/ui/Logo'
import { Avatar, ProgressBar } from '@/components/ui/Misc'
import { Button, IconButton } from '@/components/ui/Button'
import { Dropdown, MenuItem, MenuSeparator } from '@/components/ui/Dropdown'
import { Kbd } from '@/components/ui/Badge'
import './workspace.css'

export function useDashboardSummary() {
  return useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.summary, staleTime: 30_000 })
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
}

/* ------------------------------------------------------------------ sidebar */

export function Sidebar() {
  const { data } = useDashboardSummary()
  const unread = useUnreadCount().data?.count ?? 0
  const { logout } = useAuth()
  const { sidebarOpen, setSidebarOpen } = useUI()
  const sidebar = useRef<HTMLElement>(null)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => setSidebarOpen(false), [location.pathname, setSidebarOpen])
  useEffect(() => {
    if (!sidebarOpen) return
    const trigger = document.querySelector<HTMLButtonElement>('[aria-controls="app-sidebar"]')
    const desktop = matchMedia('(min-width: 64rem)')
    const close = () => setSidebarOpen(false)
    if (desktop.matches) return close()
    sidebar.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    desktop.addEventListener('change', close)
    document.addEventListener('keydown', onKey)
    return () => {
      desktop.removeEventListener('change', close)
      document.removeEventListener('keydown', onKey)
      trigger?.focus({ preventScroll: true })
    }
  }, [sidebarOpen, setSidebarOpen])

  const stats = data?.stats
  const items = [
    { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, match: '/app/dashboard' },
    { to: '/app/files/mine', label: 'My files', icon: Folder, badge: stats?.my_files, match: '/app/files/mine' },
    { to: '/app/files/shared-with-me', label: 'Shared with me', icon: Inbox, badge: stats?.shared_with_me_active, match: '/app/files/shared-with-me' },
    { to: '/app/files/shared-by-me', label: 'Shared by me', icon: Share2, match: '/app/files/shared-by-me' },
    { to: '/app/activity/all', label: 'Activity log', icon: ShieldCheck, dot: (data?.alerts_24h ?? 0) > 0, match: '/app/activity' },
    { to: '/app/notifications/all', label: 'Notifications', icon: Bell, badge: unread || undefined, accent: true, match: '/app/notifications' },
    { to: '/app/settings/profile', label: 'Settings', icon: Settings, match: '/app/settings' },
    { to: '/app/help', label: 'Help', icon: LifeBuoy, match: '/app/help' },
  ]
  const used = stats?.storage_used_bytes ?? 0
  const quota = stats?.storage_quota_bytes ?? 1
  const pct = (used / quota) * 100

  return (
    <>
      <div
        className={cn('fixed inset-0 z-40 bg-night/40 backdrop-blur-[2px] transition-opacity lg:hidden', sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={() => setSidebarOpen(false)}
        aria-hidden
      />
      <aside
        id="app-sidebar"
        ref={sidebar}
        data-open={sidebarOpen}
        className={cn(
          'workspace-nav fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col transition-transform duration-300 lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:w-[76px] lg:translate-x-0 xl:w-[248px]',
          sidebarOpen ? 'translate-x-0 shadow-modal' : '-translate-x-full',
        )}
        aria-label="App navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5 lg:justify-center lg:px-0 xl:justify-start xl:px-5">
          <Link to="/app/dashboard" aria-label="SecureShare dashboard" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[23px] font-extrabold tracking-[-0.05em] lg:hidden xl:inline">SecureShare</span>
          </Link>
          <IconButton aria-label="Close navigation" className="lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="size-5" />
          </IconButton>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3">
          <ul className="space-y-1">
            {items.map((it) => {
              const active = location.pathname.startsWith(it.match)
              return (
                <li key={it.to} className={it.match === '/app/activity' || it.match === '/app/settings' ? 'workspace-divider' : undefined}>
                  <NavLink
                    to={it.to}
                    title={it.label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors lg:justify-center xl:justify-start',
                      active ? 'bg-brand font-bold text-black' : 'text-ink-soft hover:bg-white/10 hover:text-ink',
                    )}
                  >
                    <span className="relative">
                      <it.icon className="size-5" />
                      {it.dot && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-danger ring-2 ring-surface" aria-label="New alerts" />}
                      {it.badge !== undefined && (
                        <span className="absolute -right-2 -top-2 hidden min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-bold leading-4 text-white lg:block xl:hidden">
                          {it.badge}
                        </span>
                      )}
                    </span>
                    <span className="flex-1 lg:hidden xl:inline">{it.label}</span>
                    {it.badge !== undefined && (
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold lg:hidden xl:inline', active ? 'bg-black/10' : it.accent ? 'bg-brand text-black' : 'bg-white/10 text-ink')}>
                        {it.badge}
                      </span>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="space-y-3 border-t border-line p-3">
          <button
            type="button"
            onClick={() => navigate('/app/files/mine?sort=size&order=desc')}
            className="w-full rounded-2xl bg-cream p-3.5 text-left transition-colors hover:bg-sand lg:hidden xl:block"
            aria-label={`Storage used: ${formatBytes(used)} of ${formatBytes(quota)}`}
          >
            <div className="mb-2 flex items-center justify-between text-[13px]">
              <span className="font-semibold">Storage</span>
              <span className="text-muted">{pct < 1 && used > 0 ? '<1' : Math.round(pct)}%</span>
            </div>
            <ProgressBar value={Math.max(pct, used > 0 ? 1.5 : 0)} tone={pct > 90 ? 'danger' : pct > 75 ? 'warning' : 'brand'} label="Storage used" />
            <p className="mt-2 text-[12.5px] text-muted">
              {formatBytes(used)} of {formatBytes(quota)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => void logout('logged_out')}
            title="Log out"
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-ink-soft transition-colors hover:bg-danger-soft hover:text-danger lg:justify-center xl:justify-start"
          >
            <LogOut className="size-5" />
            <span className="lg:hidden xl:inline">Log out</span>
          </button>
        </div>
      </aside>
    </>
  )
}

/* ------------------------------------------------------------------ topbar */

const NOTIF_ICON: Record<NotificationType, { icon: typeof Bell; cls: string }> = {
  SHARE_RECEIVED: { icon: Inbox, cls: 'bg-info-soft text-info' },
  SHARE_UPDATED: { icon: Share2, cls: 'bg-info-soft text-info' },
  SHARE_REVOKED: { icon: X, cls: 'bg-ink/[0.06] text-ink-soft' },
  FILE_DOWNLOADED: { icon: Download, cls: 'bg-success-soft text-success' },
  SECURITY_ALERT: { icon: ShieldAlert, cls: 'bg-danger-soft text-danger' },
}

export function NotificationIcon({ type }: { type: NotificationType }) {
  const { icon: Icon, cls } = NOTIF_ICON[type]
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', cls)}>
      <Icon className="size-[18px]" />
    </span>
  )
}

export function useOpenNotification() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const markRead = useMutation({
    mutationFn: notificationsApi.read,
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  return (n: AppNotification) => {
    if (!n.read) markRead.mutate(n.id)
    navigate(n.link)
  }
}

function NotificationBell() {
  const qc = useQueryClient()
  const unread = useUnreadCount().data?.count ?? 0
  const icon = useRef<HTMLSpanElement>(null)
  const prevUnread = useRef(unread)

  // The bell swings when a new notification arrives (not on first load, not when notifications are read).
  useGSAP(
    () =>
      withMotion(icon.current, () => {
        if (unread > prevUnread.current) {
          gsap.fromTo(
            icon.current,
            { rotation: 0, transformOrigin: '50% 0%' },
            { keyframes: [{ rotation: 18 }, { rotation: -14 }, { rotation: 9 }, { rotation: -5 }, { rotation: 0 }], duration: 0.9, ease: 'power1.inOut' },
          )
        }
        prevUnread.current = unread
      }),
    { dependencies: [unread] },
  )
  const latest = useQuery({ queryKey: ['notifications', 'latest'], queryFn: () => notificationsApi.list({ limit: 5 }) })
  const open = useOpenNotification()
  const readAll = useMutation({
    mutationFn: notificationsApi.readAll,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  return (
    <Dropdown
      width={360}
      trigger={({ toggle, ref, open: isOpen, ...aria }) => (
        <button
          ref={ref}
          type="button"
          onClick={() => {
            toggle()
            if (!isOpen) void latest.refetch()
          }}
          aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
          className={cn('relative flex size-10 items-center justify-center rounded-full transition-colors hover:bg-ink/5', isOpen && 'bg-ink/5')}
          {...aria}
        >
          <span ref={icon} className="inline-flex">
            {unread ? <BellRing className="size-5" /> : <Bell className="size-5" />}
          </span>
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10.5px] font-bold leading-[18px] text-white ring-2 ring-surface">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div className="-m-1.5">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold">Notifications</p>
            <button
              type="button"
              disabled={!unread}
              onClick={() => readAll.mutate()}
              className="text-[13px] font-semibold text-brand hover:underline disabled:pointer-events-none disabled:text-muted"
            >
              Mark all as read
            </button>
          </div>
          <div className="max-h-[360px] overflow-y-auto p-1.5">
            {latest.data?.items.length ? (
              latest.data.items.map((n) => (
                <button
                  key={n.id}
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    close()
                    open(n)
                  }}
                  className="flex w-full gap-3 rounded-xl p-2.5 text-left outline-none transition-colors hover:bg-cream focus:bg-cream"
                >
                  <NotificationIcon type={n.type} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('line-clamp-2 text-[14px] leading-snug', n.read ? 'text-ink-soft' : 'font-semibold text-ink')}>{n.title}</span>
                    <span className="mt-0.5 block text-[12.5px] text-muted">{formatRelative(n.created_at)}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                </button>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-[14px] text-muted">{latest.isLoading ? 'Loading…' : 'You’re all caught up.'}</p>
            )}
          </div>
          <Link to="/app/notifications/all" onClick={close} className="block border-t border-line px-4 py-3 text-center text-[14px] font-semibold hover:bg-cream">
            View all
          </Link>
        </div>
      )}
    </Dropdown>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  if (!user) return null
  return (
    <Dropdown
      width={260}
      trigger={({ toggle, ref, open, ...aria }) => (
        <button
          ref={ref}
          type="button"
          onClick={toggle}
          aria-label="Account menu"
          className={cn('flex items-center gap-1.5 rounded-full p-1 pr-2 transition-colors hover:bg-ink/5', open && 'bg-ink/5')}
          {...aria}
        >
          <Avatar name={user.full_name} size="sm" />
          <ChevronDown className={cn('hidden size-4 text-muted transition-transform sm:block', open && 'rotate-180')} />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar name={user.full_name} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.full_name}</p>
              <p className="truncate text-[13px] text-muted">{user.email}</p>
            </div>
          </div>
          <MenuSeparator />
          <MenuItem to="/app/settings/profile" close={close}>
            <UserIcon /> Profile
          </MenuItem>
          <MenuItem to="/app/settings/security" close={close}>
            <ShieldCheck /> Security
          </MenuItem>
          <MenuItem to="/app/activity/all" close={close}>
            <Activity /> Activity log
          </MenuItem>
          <MenuItem to="/app/help" close={close}>
            <LifeBuoy /> Help
          </MenuItem>
          <MenuItem to="/" close={close}>
            <Globe /> Public site
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger close={close} onClick={() => void logout('logged_out')}>
            <LogOut /> Log out
          </MenuItem>
        </>
      )}
    </Dropdown>
  )
}

export function Topbar() {
  const { openUpload, setSidebarOpen, sidebarOpen, setShortcutsOpen } = useUI()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState(() => (location.pathname === '/app/files/mine' ? params.get('q') ?? '' : ''))

  useEffect(() => {
    if (location.pathname !== '/app/files/mine') setQ('')
  }, [location.pathname])

  useEffect(() => {
    const focus = () => inputRef.current?.focus()
    window.addEventListener('ss:focus-search', focus)
    return () => window.removeEventListener('ss:focus-search', focus)
  }, [])

  return (
    <header className="workspace-bar sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <IconButton aria-label="Open navigation" aria-expanded={sidebarOpen} aria-controls="app-sidebar" className="lg:hidden" onClick={() => setSidebarOpen(true)}>
        <Menu className="size-5" />
      </IconButton>
      <div className="lg:hidden">
        <Logo to="/app/dashboard" className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
      </div>

      <form
        role="search"
        className="relative ml-auto hidden max-w-md flex-1 md:ml-0 md:block"
        onSubmit={(e) => {
          e.preventDefault()
          navigate(`/app/files/mine${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
        }}
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQ('')
              inputRef.current?.blur()
            }
          }}
          placeholder="Search files…"
          aria-label="Search files"
          className="h-10 w-full rounded-full border border-line bg-cream pl-10 pr-12 text-[14.5px] outline-none transition placeholder:text-muted focus:border-brand focus:bg-surface focus:ring-4 focus:ring-brand/12"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          <Kbd>/</Kbd>
        </span>
      </form>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <IconButton aria-label="Search files" className="md:hidden" onClick={() => navigate('/app/files/mine')}>
          <Search className="size-5" />
        </IconButton>
        {location.pathname === '/app/dashboard' ? (
          <div className="hidden md:block">
            <IconButton aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setShortcutsOpen(true)}>
              <Keyboard className="size-5" />
            </IconButton>
          </div>
        ) : (
          <Button size="sm" className="h-9 px-3 sm:px-4" icon={<Plus className="size-4" strokeWidth={2.5} />} onClick={openUpload} aria-label="Upload files">
            <span className="hidden sm:inline">Upload</span>
          </Button>
        )}
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  )
}

export function CompactFooter() {
  return (
    <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-line px-6 py-5 text-[13px] text-muted sm:justify-between">
      <span>© 2026 SecureShare</span>
      <span className="flex flex-wrap items-center gap-4">
        <Link to="/privacy" className="hover:text-ink">
          Privacy
        </Link>
        <Link to="/terms" className="hover:text-ink">
          Terms
        </Link>
        <Link to="/app/help" className="hover:text-ink">
          Help
        </Link>
        <span className="font-mono text-[12px]">{APP_VERSION}</span>
      </span>
    </footer>
  )
}
