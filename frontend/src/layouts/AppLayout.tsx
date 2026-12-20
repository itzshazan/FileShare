import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { PageTransition } from '@/components/nav/PageTransition'
import { Clock, Keyboard, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthContext'
import { useSessionTimer } from '@/auth/useSessionTimer'
import { useOnline } from '@/hooks'
import { useTheme } from '@/hooks/useTheme'
import { useUI } from '@/state/ui'
import { CompactFooter, Sidebar, Topbar } from '@/components/nav/AppNav'
import { IntegrityErrorModal, UploadModal } from '@/components/files/Modals'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Kbd } from '@/components/ui/Badge'
import { SkeletonRows } from '@/components/ui/Misc'

export const SHORTCUTS: [string[], string][] = [
  [['/'], 'Focus file search'],
  [['U'], 'Upload file'],
  [['G', 'D'], 'Go to dashboard'],
  [['G', 'F'], 'Go to files'],
  [['?'], 'Open this shortcuts panel'],
]

function useKeyboardShortcuts() {
  const navigate = useNavigate()
  const { openUpload, setShortcutsOpen, uploadOpen, sidebarOpen } = useUI()
  const pendingG = useRef(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || sidebarOpen) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable=true], [role=dialog]') || uploadOpen) return
      const k = e.key.toLowerCase()
      if (Date.now() - pendingG.current < 1000) {
        pendingG.current = 0
        if (k === 'd') return navigate('/app/dashboard')
        if (k === 'f') return navigate('/app/files/mine')
      }
      if (k === 'g') pendingG.current = Date.now()
      else if (e.key === '/') {
        e.preventDefault()
        window.dispatchEvent(new Event('ss:focus-search'))
      } else if (k === 'u') {
        e.preventDefault()
        openUpload()
      } else if (e.key === '?') setShortcutsOpen(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navigate, openUpload, setShortcutsOpen, uploadOpen, sidebarOpen])
}

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen } = useUI()
  return (
    <Modal
      open={shortcutsOpen}
      onClose={() => setShortcutsOpen(false)}
      title="Keyboard shortcuts"
      icon={<Keyboard className="size-5" />}
      size="sm"
      footer={<Button onClick={() => setShortcutsOpen(false)}>Close</Button>}
    >
      <ul className="divide-y divide-line">
        {SHORTCUTS.map(([keys, label]) => (
          <li key={label} className="flex items-center justify-between py-3 text-[15px]">
            <span className="text-ink-soft">{label}</span>
            <span className="flex items-center gap-1">
              {keys.map((k, i) => (
                <span key={k} className="flex items-center gap-1">
                  {i > 0 && <span className="text-[12px] text-muted">then</span>}
                  <Kbd>{k}</Kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}

function SessionExpiringModal() {
  const { warn, secondsLeft } = useSessionTimer()
  const { logout, refreshToken } = useAuth()
  const [busy, setBusy] = useState(false)
  const mm = Math.floor(secondsLeft / 60)
  const ss = String(secondsLeft % 60).padStart(2, '0')
  return (
    <Modal
      open={warn}
      onClose={() => undefined}
      dismissible={false}
      icon={<Clock className="size-5" />}
      title="Your session is about to expire"
      description={
        <>
          For your security you’ll be logged out in{' '}
          <span className="font-mono font-semibold tabular-nums text-ink">
            {mm}:{ss}
          </span>
          .
        </>
      }
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => void logout('logged_out')}>
            Log out
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await refreshToken()
                toast.success('You’re still signed in')
              } catch {
                toast.error('Could not extend your session')
              } finally {
                setBusy(false)
              }
            }}
          >
            Stay signed in
          </Button>
        </>
      }
    />
  )
}

export function AppLayout() {
  useTheme()
  useKeyboardShortcuts()
  const { sidebarOpen } = useUI()
  const online = useOnline()
  const { pathname } = useLocation()
  const section = pathname.split('/').slice(0, 3).join('/') // /app/files, /app/settings ...: tabs inside a page do not re-fade the page

  return (
    <div className="flex min-h-screen bg-cream text-ink">
      <a href="#main" inert={sidebarOpen} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col" inert={sidebarOpen}>
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 bg-warning px-4 py-2 text-[14px] font-semibold text-white">
            <WifiOff className="size-4" /> You are offline
          </div>
        )}
        <Topbar />
        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <PageTransition routeKey={section} y={10}>
            <Suspense fallback={<SkeletonRows rows={6} />}>
              <Outlet />
            </Suspense>
          </PageTransition>
        </main>
        <CompactFooter />
      </div>
      <UploadModal />
      <IntegrityErrorModal />
      <ShortcutsModal />
      <SessionExpiringModal />
    </div>
  )
}
