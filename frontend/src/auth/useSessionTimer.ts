import { useEffect, useState } from 'react'
import { tokenExpiry } from '@/api/client'
import { useAuth } from './AuthContext'

const WARN_BEFORE_MS = 2 * 60_000

/**
 * Watches the JWT `exp` claim. Returns whether the "session expiring" modal
 * should show and the seconds left; logs out automatically at expiry.
 */
export function useSessionTimer() {
  const { token, logout } = useAuth()
  const [now, setNow] = useState(() => Date.now())
  const expiresAt = tokenExpiry(token)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const msLeft = expiresAt ? expiresAt - now : Infinity

  useEffect(() => {
    if (expiresAt && msLeft <= 0) void logout('expired', { silent: true })
  }, [expiresAt, msLeft, logout])

  return {
    warn: msLeft > 0 && msLeft <= WARN_BEFORE_MS,
    secondsLeft: Math.max(0, Math.floor(msLeft / 1000)),
    minutesLeft: Number.isFinite(msLeft) ? Math.max(0, Math.ceil(msLeft / 60_000)) : null,
  }
}
