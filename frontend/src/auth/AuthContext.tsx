import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { authApi } from '@/api/endpoints'
import { onUnauthorized, tokenStore } from '@/api/client'
import type { User } from '@/api/types'

type Status = 'loading' | 'authenticated' | 'guest'

interface AuthValue {
  user: User | null
  status: Status
  token: string | null
  login: (email: string, password: string) => Promise<User>
  /** Adopt a session token issued by the server (Google sign-in callback). */
  loginWithToken: (token: string) => Promise<User>
  logout: (reason?: 'logged_out' | 'expired' | 'password_changed' | null, opts?: { silent?: boolean; to?: string }) => Promise<void>
  setUser: (u: User) => void
  refreshToken: () => Promise<void>
  /** True while a deliberate log-out is navigating to the login page (route guards must not redirect then). */
  isLoggingOut: () => boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => tokenStore.get())
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Status>(() => (tokenStore.get() ? 'loading' : 'guest'))
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const loggingOut = useRef(false)

  // The route guard stands down until the router has really left /app (no timers: the navigation is a React transition).
  useEffect(() => {
    if (!location.pathname.startsWith('/app')) loggingOut.current = false
  }, [location.pathname])

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    setUser(null)
    setStatus('guest')
    queryClient.clear()
  }, [queryClient])

  // Restore the session on first load
  useEffect(() => {
    if (!token || user) return
    let cancelled = false
    authApi
      .me()
      .then((u) => {
        if (cancelled) return
        setUser(u)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!cancelled) clearSession()
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // Any 401 from the API → back to login with the current path
  useEffect(
    () =>
      onUnauthorized(() => {
        const next = location.pathname + location.search
        clearSession()
        navigate(`/login?reason=expired&next=${encodeURIComponent(next)}`, { replace: true })
      }),
    [clearSession, location.pathname, location.search, navigate],
  )

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password })
    tokenStore.set(res.access_token)
    const me = await authApi.me()
    setUser(me)
    setToken(res.access_token)
    setStatus('authenticated')
    return me
  }, [])

  const loginWithToken = useCallback(async (accessToken: string) => {
    tokenStore.set(accessToken)
    try {
      const me = await authApi.me()
      setUser(me)
      setToken(accessToken)
      setStatus('authenticated')
      return me
    } catch (e) {
      tokenStore.clear()
      throw e
    }
  }, [])

  const logout = useCallback<AuthValue['logout']>(
    async (reason = 'logged_out', opts = {}) => {
      if (!opts.silent) await authApi.logout().catch(() => undefined)
      // RequireAuth would otherwise bounce the now-guest user to /login?next=<current page> AFTER this navigation, losing the banner.
      loggingOut.current = true
      clearSession()
      const to = opts.to ?? (reason ? `/login?reason=${reason}` : '/login')
      navigate(to, { replace: true })
    },
    [clearSession, navigate],
  )

  const refreshToken = useCallback(async () => {
    const res = await authApi.refresh()
    tokenStore.set(res.access_token)
    setToken(res.access_token)
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ user, status, token, login, loginWithToken, logout, setUser, refreshToken, isLoggingOut: () => loggingOut.current }),
    [user, status, token, login, loginWithToken, logout, refreshToken],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
