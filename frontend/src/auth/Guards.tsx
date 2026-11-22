import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { FullPageLoader } from '@/components/ui/Misc'

/** Guests opening /app/* are sent to /login?next=<path>. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, isLoggingOut } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'guest' && isLoggingOut()) return null // the log-out flow is already navigating to /login
  if (status === 'guest') {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return <>{children}</>
}

/** Logged-in users opening /login or /register go to the dashboard. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'authenticated') return <Navigate to="/app/dashboard" replace />
  return <>{children}</>
}
