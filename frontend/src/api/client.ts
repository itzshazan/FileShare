import axios, { AxiosError } from 'axios'
import { USE_MOCK } from '@/lib/constants'
import { mockAdapter } from './mock/server'
import type { ApiError } from './types'

const TOKEN_KEY = 'ss.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

/** Decode the `exp` claim (seconds) from a JWT without verifying it. */
export function tokenExpiry(token: string | null): number | null {
  if (!token) return null
  try {
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

export const http = axios.create({
  baseURL: '/api',
  timeout: 60_000,
  ...(USE_MOCK ? { adapter: mockAdapter } : {}),
})

http.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

/** Listeners notified when any authenticated call returns 401. */
const unauthorizedListeners = new Set<() => void>()
export const onUnauthorized = (fn: () => void) => {
  unauthorizedListeners.add(fn)
  return () => {
    unauthorizedListeners.delete(fn)
  }
}

http.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<{ detail?: unknown }>) => {
    // Downloads use responseType "blob", so an error body arrives as a Blob: read the JSON `detail` out of it.
    const body: unknown = error.response?.data
    if (body instanceof Blob && error.response) {
      try {
        error.response.data = JSON.parse(await body.text())
      } catch {
        /* not JSON: keep the generic message */
      }
    }
    const status = error.response?.status ?? 0
    const url = error.config?.url ?? ''
    if (status === 401 && tokenStore.get() && !url.startsWith('/auth/login')) {
      unauthorizedListeners.forEach((fn) => fn())
    }
    return Promise.reject(toApiError(error))
  },
)

export function toApiError(error: unknown): ApiError {
  if (error && typeof error === 'object' && 'detail' in error && 'status' in error) return error as ApiError
  const ax = error as AxiosError<{ detail?: unknown }>
  const status = ax.response?.status ?? 0
  const raw = ax.response?.data?.detail
  if (!ax.response) return { status: 0, detail: navigator.onLine ? 'Network error. Please try again.' : 'You are offline.' }
  // FastAPI 422: detail is a list of {loc, msg}
  if (Array.isArray(raw)) {
    const fields: Record<string, string> = {}
    for (const item of raw as { loc?: unknown[]; msg?: string }[]) {
      const key = String(item.loc?.[item.loc.length - 1] ?? 'form')
      fields[key] = item.msg ?? 'Invalid value'
    }
    return { status, detail: 'Please fix the highlighted fields.', fields }
  }
  const retry = Number(ax.response.headers?.['retry-after'])
  return {
    status,
    detail: typeof raw === 'string' ? raw : 'Something went wrong.',
    ...(Number.isFinite(retry) && retry > 0 ? { retryAfter: retry } : {}),
  }
}

export const errorMessage = (e: unknown) => toApiError(e).detail
