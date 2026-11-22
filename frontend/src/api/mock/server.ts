/**
 * Axios adapter that emulates the FastAPI backend described in the spec (§9).
 * Remove it by setting VITE_USE_MOCK=false; the endpoint code does not change.
 */
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import type { AuditAction, AuditEvent, AppNotification, FileItem, NotificationType, Paged, Share, ShareStatus, User } from '../types'
import { blobs, db, desCiphertextSize, MOCK_IP, MOCK_UA, persist, randomHex, uuid, type DbAudit, type DbFile, type DbShare, type DbUser } from './db'
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, STORAGE_QUOTA_BYTES } from '@/lib/constants'
import { extOf, parseDevice } from '@/lib/format'
import { fileKind } from '@/lib/fileIcons'

const SESSION_SECONDS = 30 * 60
const MAX_FAILED = 5
const LOCKOUT_MS = 15 * 60_000

class HttpError {
  constructor(
    public status: number,
    public detail: unknown,
    public headers: Record<string, string> = {},
  ) {}
}

type Ctx = {
  match: RegExpMatchArray
  params: Record<string, string | undefined>
  body: any
  user: DbUser | null
  config: InternalAxiosRequestConfig
}
type Handler = (ctx: Ctx) => unknown | Promise<unknown>
type Route = { method: string; pattern: RegExp; auth: boolean; handler: Handler; status?: number }

const routes: Route[] = []
const route = (method: string, path: string, handler: Handler, opts: { auth?: boolean; status?: number } = {}) =>
  routes.push({ method, pattern: new RegExp(`^${path}$`), auth: opts.auth ?? true, handler, status: opts.status })

// ---------------------------------------------------------------- helpers

const now = () => new Date().toISOString()
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

function issueToken(user: DbUser) {
  const iat = Math.floor(Date.now() / 1000)
  const token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: String(user.id), iat, exp: iat + SESSION_SECONDS })}.mock`
  return { access_token: token, token_type: 'bearer' as const, expires_in: SESSION_SECONDS }
}

function userFromToken(header: string | undefined): DbUser | null {
  const token = header?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  try {
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')))
    if (payload.exp * 1000 < Date.now()) return null
    const user = db().users.find((u) => u.id === Number(payload.sub))
    if (!user) return null
    if (user.password_changed_at && payload.iat * 1000 < new Date(user.password_changed_at).getTime() - 1000) return null
    return user
  } catch {
    return null
  }
}

function publicUser(u: DbUser): User {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    preferences: u.preferences,
    last_login_at: u.prev_login_at,
    last_login_ip: u.last_login_ip,
    failed_attempts_since_login: u.failed_before_login ?? 0,
    has_password: true,
    google_linked: false,
    password_changed_at: u.password_changed_at,
    created_at: u.created_at,
  }
}

function audit(
  action: AuditAction,
  actor: DbUser | null,
  opts: { success?: boolean; file?: DbFile | null; visible_to?: number[]; details?: Record<string, unknown>; actor_email?: string } = {},
) {
  const s = db()
  s.audit.push({
    id: ++s.seq.audit,
    user_id: actor?.id ?? null,
    actor_email: actor?.email ?? opts.actor_email ?? null,
    action,
    success: opts.success ?? true,
    file_id: opts.file?.id ?? null,
    file_name: opts.file?.original_name ?? null,
    visible_to: opts.visible_to ?? [],
    ip: MOCK_IP,
    user_agent: MOCK_UA,
    details: opts.details ?? {},
    created_at: now(),
  })
}

function notify(userId: number, type: NotificationType, title: string, body: string, link: string) {
  const s = db()
  const user = s.users.find((u) => u.id === userId)
  const prefs = user?.preferences ?? {}
  if (type === 'FILE_DOWNLOADED' && prefs.notify_downloads === false) return
  if ((type === 'SHARE_RECEIVED' || type === 'SHARE_UPDATED' || type === 'SHARE_REVOKED') && prefs.notify_share_received === false) return
  if (type === 'SECURITY_ALERT' && prefs.notify_security === false) return
  s.notifications.push({ id: ++s.seq.notification, user_id: userId, type, title, body, link, read: false, created_at: now() })
}

const shareStatus = (sh: DbShare): ShareStatus =>
  sh.revoked ? 'revoked' : sh.expires_at && new Date(sh.expires_at).getTime() <= Date.now() ? 'expired' : 'active'

const userById = (id: number) => db().users.find((u) => u.id === id)!

function paginate<T>(items: T[], page = 1, pageSize = 20): Paged<T> {
  const p = Math.max(1, Number(page) || 1)
  const size = Math.max(1, Number(pageSize) || 20)
  return { items: items.slice((p - 1) * size, p * size), total: items.length, page: p, page_size: size }
}

function toFileItem(f: DbFile, viewer: DbUser): FileItem {
  const s = db()
  const owner = userById(f.owner_id)
  const active = s.shares.filter((sh) => sh.file_id === f.id && shareStatus(sh) === 'active')
  const base: FileItem = {
    id: f.id,
    original_name: f.original_name,
    content_type: f.content_type,
    size_bytes: f.size_bytes,
    created_at: f.created_at,
    owner_email: owner.email,
    owner_name: owner.full_name,
    permission: 'owner',
    share_count: active.length,
    shared_with_preview: active.map((sh) => userById(sh.recipient_id).email),
    sha256: f.sha256,
  }
  if (f.owner_id === viewer.id) return base
  const share = s.shares.find((sh) => sh.file_id === f.id && sh.recipient_id === viewer.id)
  return {
    ...base,
    permission: share?.permission ?? 'view',
    share_count: 0,
    shared_with_preview: [],
    share_id: share?.id,
    expires_at: share?.expires_at ?? null,
    shared_at: share?.created_at,
  }
}

function toShare(sh: DbShare): Share {
  const file = db().files.find((f) => f.id === sh.file_id)
  const recipient = userById(sh.recipient_id)
  return {
    id: sh.id,
    file_id: sh.file_id,
    file_name: file?.original_name ?? 'Deleted file',
    recipient_email: recipient.email,
    recipient_name: recipient.full_name,
    permission: sh.permission,
    expires_at: sh.expires_at,
    revoked: sh.revoked,
    status: shareStatus(sh),
    created_at: sh.created_at,
  }
}

function toAudit(a: DbAudit, viewer: DbUser): AuditEvent {
  return {
    id: a.id,
    action: a.action,
    success: a.success,
    actor_email: a.actor_email,
    is_me: a.user_id === viewer.id,
    file_id: a.file_id && db().files.some((f) => f.id === a.file_id) ? a.file_id : null,
    file_name: a.file_name,
    ip: a.ip,
    user_agent: a.user_agent,
    device: parseDevice(a.user_agent),
    details: a.details,
    created_at: a.created_at,
  }
}

function findFile(id: string): DbFile {
  const f = db().files.find((x) => x.id === id)
  if (!f) throw new HttpError(404, 'File not found or you don’t have access')
  return f
}

/** Owner, or recipient with an active share. Logs denials like the real backend. */
function requireAccess(f: DbFile, user: DbUser, need: 'view' | 'download' | 'owner' = 'view'): DbShare | null {
  if (f.owner_id === user.id) return null
  if (need === 'owner') throw new HttpError(403, 'Only the owner can do this')
  const share = db().shares.find((sh) => sh.file_id === f.id && sh.recipient_id === user.id && !sh.hidden_by_recipient)
  if (!share) throw new HttpError(404, 'File not found or you don’t have access')
  const status = shareStatus(share)
  if (status === 'revoked') {
    audit('ACCESS_DENIED', user, { file: f, success: false, visible_to: [f.owner_id], details: { reason: 'Share revoked' } })
    throw new HttpError(404, 'File not found or you don’t have access')
  }
  if (status === 'expired') {
    audit('ACCESS_EXPIRED', user, { file: f, success: false, visible_to: [f.owner_id], details: { expired_at: share.expires_at } })
    throw new HttpError(403, `Your access to this file expired on ${new Date(share.expires_at!).toLocaleString('en-IN')}. Ask the owner to share it again.`)
  }
  if (need === 'download' && share.permission !== 'download') {
    audit('ACCESS_DENIED', user, { file: f, success: false, visible_to: [f.owner_id], details: { reason: 'View-only permission' } })
    throw new HttpError(403, 'You have view-only access to this file')
  }
  return share
}

function validatePassword(pw: string, email: string) {
  const errors: { loc: string[]; msg: string }[] = []
  if (pw.length < 10) errors.push({ loc: ['body', 'password'], msg: 'Password must be at least 10 characters' })
  else if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) errors.push({ loc: ['body', 'password'], msg: 'Use letters and numbers' })
  else if (pw.toLowerCase() === email.toLowerCase()) errors.push({ loc: ['body', 'password'], msg: 'Password must not be your email' })
  return errors
}

const CATEGORIES: Record<string, AuditAction[]> = {
  'sign-ins': ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'LOGOUT', 'PASSWORD_CHANGED'],
  files: ['FILE_UPLOAD', 'FILE_DOWNLOAD', 'FILE_RENAME', 'FILE_DELETE', 'FILE_SHARE', 'SHARE_UPDATE', 'SHARE_REVOKE', 'SHARE_REMOVED_BY_RECIPIENT'],
  alerts: ['LOGIN_FAILED', 'ACCOUNT_LOCKED', 'ACCESS_DENIED', 'ACCESS_EXPIRED', 'INTEGRITY_FAILURE', 'FILE_UPLOAD_REJECTED'],
}
const RANGES: Record<string, number> = { today: 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 }

const visibleAudit = (user: DbUser) => db().audit.filter((a) => a.user_id === user.id || a.visible_to.includes(user.id))

// ---------------------------------------------------------------- auth

route('GET', '/health', () => ({ status: 'ok' }), { auth: false })
// Google sign-in needs the real backend + Supabase; the mock never offers it.
route('GET', '/auth/providers', () => ({ google: false }), { auth: false })

route(
  'POST',
  '/auth/register',
  ({ body }) => {
    const s = db()
    const email = String(body.email ?? '').trim().toLowerCase()
    const name = String(body.full_name ?? '').trim()
    const errs = validatePassword(String(body.password ?? ''), email)
    if (name.length < 2) errs.push({ loc: ['body', 'full_name'], msg: 'Name must be 2–120 characters' })
    if (errs.length) throw new HttpError(422, errs)
    if (s.users.some((u) => u.email === email)) throw new HttpError(409, 'Email already registered')
    const user: DbUser = {
      id: ++s.seq.user,
      email,
      full_name: name,
      password: body.password,
      role: 'user',
      preferences: { default_expiry: '7d', notify_share_received: true, notify_downloads: true, notify_security: true },
      last_login_at: null,
      last_login_ip: null,
      prev_login_at: null,
      failed_attempts: 0,
      failed_since_login: 0,
      locked_until: null,
      password_changed_at: now(),
      created_at: now(),
    }
    s.users.push(user)
    return publicUser(user)
  },
  { auth: false, status: 201 },
)

route(
  'POST',
  '/auth/login',
  ({ body }) => {
    const s = db()
    const email = String(body.email ?? '').trim().toLowerCase()
    const user = s.users.find((u) => u.email === email)
    if (user?.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      const secs = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 1000)
      throw new HttpError(423, 'Account locked for 15 minutes after too many failed attempts.', { 'retry-after': String(secs) })
    }
    if (!user || user.password !== body.password) {
      if (user) {
        user.failed_attempts += 1
        user.failed_since_login += 1
        audit('LOGIN_FAILED', user, { success: false, details: { reason: 'Invalid password', attempt: user.failed_attempts } })
        if (user.failed_attempts >= MAX_FAILED) {
          user.locked_until = new Date(Date.now() + LOCKOUT_MS).toISOString()
          user.failed_attempts = 0
          audit('ACCOUNT_LOCKED', user, { success: false, details: { minutes: 15 } })
          notify(user.id, 'SECURITY_ALERT', 'Your account was locked', 'Too many failed sign-in attempts. It unlocks automatically in 15 minutes.', '/app/activity/alerts')
          persist()
          throw new HttpError(423, 'Account locked for 15 minutes after too many failed attempts.', { 'retry-after': String(LOCKOUT_MS / 1000) })
        }
        persist()
      } else {
        audit('LOGIN_FAILED', null, { success: false, actor_email: email, details: { reason: 'Unknown email' } })
      }
      throw new HttpError(401, 'Invalid email or password')
    }
    user.failed_attempts = 0
    user.locked_until = null
    user.prev_login_at = user.last_login_at
    user.last_login_at = now()
    user.last_login_ip = MOCK_IP
    audit('LOGIN_SUCCESS', user)
    user.failed_before_login = user.failed_since_login
    user.failed_since_login = 0
    return issueToken(user)
  },
  { auth: false },
)

route('POST', '/auth/logout', ({ user }) => {
  audit('LOGOUT', user)
  return { detail: 'Logged out' }
})

route('POST', '/auth/refresh', ({ user }) => issueToken(user!))

route('GET', '/auth/me', ({ user }) => publicUser(user!))

route('PATCH', '/auth/me', ({ user, body }) => {
  if (body.full_name !== undefined) {
    const name = String(body.full_name).trim()
    if (name.length < 2 || name.length > 120) throw new HttpError(422, [{ loc: ['body', 'full_name'], msg: 'Name must be 2–120 characters' }])
    user!.full_name = name
  }
  if (body.preferences) user!.preferences = { ...user!.preferences, ...body.preferences }
  return publicUser(user!)
})

route('POST', '/auth/change-password', ({ user, body }) => {
  if (user!.password !== body.current_password) throw new HttpError(400, 'Current password is incorrect')
  const errs = validatePassword(String(body.new_password ?? ''), user!.email)
  if (errs.length) throw new HttpError(422, errs.map((e) => ({ ...e, loc: ['body', 'new_password'] })))
  user!.password = body.new_password
  user!.password_changed_at = new Date(Date.now() + 2000).toISOString()
  audit('PASSWORD_CHANGED', user)
  return { detail: 'Password updated' }
})

route(
  'DELETE',
  '/auth/me',
  ({ user, body }) => {
    const s = db()
    if (body?.confirm !== 'DELETE') throw new HttpError(422, [{ loc: ['body', 'confirm'], msg: 'Type DELETE to confirm' }])
    if (user!.password !== body?.password) throw new HttpError(400, 'Password is incorrect')
    const owned = new Set(s.files.filter((f) => f.owner_id === user!.id).map((f) => f.id))
    owned.forEach((id) => blobs.delete(id))
    s.files = s.files.filter((f) => !owned.has(f.id))
    s.shares = s.shares.filter((sh) => !owned.has(sh.file_id) && sh.recipient_id !== user!.id)
    s.notifications = s.notifications.filter((n) => n.user_id !== user!.id)
    audit('ACCOUNT_DELETED', user)
    s.audit.forEach((a) => {
      if (a.user_id === user!.id) {
        a.user_id = null
        a.actor_email = null
      }
    })
    s.users = s.users.filter((u) => u.id !== user!.id)
    return undefined
  },
  { status: 204 },
)

route(
  'POST',
  '/auth/forgot-password',
  () => ({ detail: 'If an account exists for that email, a reset link was sent.' }),
  { auth: false },
)

route(
  'POST',
  '/auth/reset-password',
  ({ body }) => {
    if (!body.token || String(body.token).length < 8 || body.token === 'expired') throw new HttpError(400, 'This reset link is invalid or has expired.')
    return { detail: 'Password reset' }
  },
  { auth: false },
)

// ---------------------------------------------------------------- dashboard

route('GET', '/dashboard/summary', ({ user }) => {
  const s = db()
  const mine = s.files.filter((f) => f.owner_id === user!.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const incoming = s.shares
    .filter((sh) => sh.recipient_id === user!.id && !sh.hidden_by_recipient && shareStatus(sh) === 'active')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const outgoingActive = s.shares.filter((sh) => sh.owner_id === user!.id && shareStatus(sh) === 'active')
  const weekAgo = Date.now() - 7 * 86_400_000
  const dayAgo = Date.now() - 86_400_000
  const recent = visibleAudit(user!).filter((a) => new Date(a.created_at).getTime() > weekAgo)
  const count = (action: AuditAction) => recent.filter((a) => a.action === action).length
  return {
    user: { full_name: user!.full_name, last_login_at: user!.prev_login_at, last_login_ip: user!.last_login_ip },
    stats: {
      my_files: mine.length,
      storage_used_bytes: mine.reduce((sum, f) => sum + f.size_bytes, 0),
      storage_quota_bytes: STORAGE_QUOTA_BYTES,
      shared_by_me_active: outgoingActive.length,
      shared_with_me_active: incoming.length,
      unread_notifications: s.notifications.filter((n) => n.user_id === user!.id && !n.read).length,
    },
    recent_files: mine.slice(0, 5).map((f) => toFileItem(f, user!)),
    recent_shared_with_me: incoming.slice(0, 5).map((sh) => toFileItem(s.files.find((f) => f.id === sh.file_id)!, user!)),
    alerts_7d: {
      LOGIN_FAILED: count('LOGIN_FAILED'),
      ACCESS_DENIED: count('ACCESS_DENIED'),
      ACCESS_EXPIRED: count('ACCESS_EXPIRED'),
      INTEGRITY_FAILURE: count('INTEGRITY_FAILURE'),
    },
    alerts_24h: visibleAudit(user!).filter((a) => CATEGORIES.alerts!.includes(a.action) && new Date(a.created_at).getTime() > dayAgo).length,
    password_changed_at: user!.password_changed_at,
  }
})

// ---------------------------------------------------------------- files

route('GET', '/files', ({ user, params }) => {
  const q = (params.q ?? '').toLowerCase()
  const type = params.type ?? ''
  const sort = params.sort ?? 'created_at'
  const dir = params.order === 'asc' ? 1 : -1
  const items = db()
    .files.filter((f) => f.owner_id === user!.id)
    .filter((f) => !q || f.original_name.toLowerCase().includes(q))
    .filter((f) => !type || fileKind(f.original_name).group === type)
    .sort((a, b) => {
      if (sort === 'name') return a.original_name.localeCompare(b.original_name) * dir
      if (sort === 'size') return (a.size_bytes - b.size_bytes) * dir
      return a.created_at.localeCompare(b.created_at) * dir
    })
  const page = paginate(items, Number(params.page), Number(params.page_size) || 20)
  return { ...page, items: page.items.map((f) => toFileItem(f, user!)) }
})

route('GET', '/files/shared-with-me', ({ user, params }) => {
  const s = db()
  const q = (params.q ?? '').toLowerCase()
  const items = s.shares
    .filter((sh) => sh.recipient_id === user!.id && !sh.hidden_by_recipient && shareStatus(sh) === 'active')
    .map((sh) => s.files.find((f) => f.id === sh.file_id))
    .filter((f): f is DbFile => !!f && (!q || f.original_name.toLowerCase().includes(q)))
    .map((f) => toFileItem(f, user!))
    .sort((a, b) => (b.shared_at ?? '').localeCompare(a.shared_at ?? ''))
  return paginate(items, Number(params.page), 20)
})

route(
  'POST',
  '/files',
  async ({ user, body, config }) => {
    const s = db()
    const file = body instanceof FormData ? (body.get('file') as File | null) : null
    if (!file) throw new HttpError(422, [{ loc: ['body', 'file'], msg: 'File is required' }])
    const reject = (detail: string, status = 422) => {
      audit('FILE_UPLOAD_REJECTED', user, { success: false, details: { name: file.name, reason: detail } })
      persist()
      throw new HttpError(status, detail)
    }
    if (!ALLOWED_EXTENSIONS.includes(extOf(file.name))) reject('File type not allowed', 415)
    if (file.size === 0) reject('File is empty')
    if (file.size > MAX_UPLOAD_BYTES) reject('File is larger than 25 MB', 413)
    const used = s.files.filter((f) => f.owner_id === user!.id).reduce((sum, f) => sum + f.size_bytes, 0)
    if (used + file.size > STORAGE_QUOTA_BYTES) reject('Storage quota exceeded', 413)

    // Simulate the multipart upload progress
    for (let pct = 10; pct <= 100; pct += 15) {
      await sleep(70 + Math.random() * 80)
      config.onUploadProgress?.({ loaded: (file.size * Math.min(pct, 100)) / 100, total: file.size, bytes: 0, lengthComputable: true } as never)
    }
    config.onUploadProgress?.({ loaded: file.size, total: file.size, bytes: 0, lengthComputable: true } as never)
    // Server-side: SHA-256 → DES-CBC encrypt → HMAC → RSA wrap
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    await sleep(500 + Math.random() * 500)
    const rec: DbFile = {
      id: uuid(),
      owner_id: user!.id,
      original_name: file.name,
      content_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      ciphertext_size: desCiphertextSize(file.size),
      sha256: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
      iv_hex: randomHex(8),
      hmac_hex: randomHex(32),
      tampered: false,
      created_at: now(),
    }
    s.files.push(rec)
    blobs.set(rec.id, file)
    audit('FILE_UPLOAD', user, { file: rec, details: { size_bytes: file.size, cipher_suite: 'DES-CBC-HMAC-SHA256' } })
    return toFileItem(rec, user!)
  },
  { status: 201 },
)

route('GET', '/files/([\\w-]+)', ({ user, match }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!)
  return toFileItem(f, user!)
})

route('PATCH', '/files/([\\w-]+)', ({ user, match, body }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!, 'owner')
  const name = String(body.original_name ?? '').trim()
  if (!name || name.length > 255 || /[\\/:*?"<>|]/.test(name)) throw new HttpError(422, [{ loc: ['body', 'original_name'], msg: 'Enter a valid file name' }])
  if (extOf(name) !== extOf(f.original_name)) throw new HttpError(422, [{ loc: ['body', 'original_name'], msg: 'The file extension cannot change' }])
  const old = f.original_name
  f.original_name = name
  audit('FILE_RENAME', user, { file: f, details: { from: old, to: name } })
  return toFileItem(f, user!)
})

route(
  'DELETE',
  '/files/([\\w-]+)',
  ({ user, match }) => {
    const s = db()
    const f = findFile(match[1]!)
    requireAccess(f, user!, 'owner')
    audit('FILE_DELETE', user, { file: f, details: { crypto_shredded: true } })
    s.files = s.files.filter((x) => x.id !== f.id)
    s.shares = s.shares.filter((sh) => sh.file_id !== f.id)
    blobs.delete(f.id)
    return undefined
  },
  { status: 204 },
)

route('GET', '/files/([\\w-]+)/download', async ({ user, match }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!, 'download')
  await sleep(600)
  if (f.tampered) {
    audit('INTEGRITY_FAILURE', user, { file: f, success: false, visible_to: [f.owner_id], details: { reason: 'HMAC mismatch', stage: 'download' } })
    notify(f.owner_id, 'SECURITY_ALERT', `Integrity check failed on ${f.original_name}`, 'The stored ciphertext did not match its HMAC tag. Download was blocked.', `/app/files/${f.id}/activity`)
    persist()
    throw new HttpError(422, 'Integrity check failed: the stored file may have been modified.')
  }
  audit('FILE_DOWNLOAD', user, { file: f, visible_to: [f.owner_id], details: { hmac: 'verified', sha256: 'match' } })
  if (f.owner_id !== user!.id) {
    notify(f.owner_id, 'FILE_DOWNLOADED', `${f.original_name} was downloaded`, `${user!.full_name} downloaded your file. HMAC verified.`, `/app/files/${f.id}/activity`)
  }
  return (
    blobs.get(f.id) ??
    new Blob(
      [
        `SecureShare demo file: ${f.original_name}\n\nThis placeholder was generated by the mock backend.\n` +
          `With the FastAPI backend running, this would be the decrypted original after HMAC verification.\n\nSHA-256: ${f.sha256}\n`,
      ],
      { type: 'text/plain' },
    )
  )
})

route('GET', '/files/([\\w-]+)/crypto-info', ({ user, match }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!, 'owner')
  return {
    cipher_suite: 'DES-CBC-HMAC-SHA256',
    iv_hex: f.iv_hex,
    hmac_tag_hex: f.hmac_hex,
    wrapped_key_size: 256,
    key_id: 'kek-2026-01',
    ciphertext_size: f.ciphertext_size,
    plaintext_size: f.size_bytes,
    storage: 'Supabase Storage · private bucket (encrypted-files)',
  }
})

route('GET', '/files/([\\w-]+)/activity', ({ user, match, params }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!, 'owner')
  const items = db()
    .audit.filter((a) => a.file_id === f.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((a) => toAudit(a, user!))
  return paginate(items, Number(params.page), 20)
})

route('GET', '/files/([\\w-]+)/shares', ({ user, match }) => {
  const f = findFile(match[1]!)
  requireAccess(f, user!, 'owner')
  return db()
    .shares.filter((sh) => sh.file_id === f.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(toShare)
})

route(
  'POST',
  '/files/([\\w-]+)/shares',
  ({ user, match, body }) => {
    const s = db()
    const f = findFile(match[1]!)
    requireAccess(f, user!, 'owner')
    const email = String(body.recipient_email ?? '').trim().toLowerCase()
    const recipient = s.users.find((u) => u.email === email)
    if (!recipient) throw new HttpError(404, 'No registered user with that email')
    if (recipient.id === user!.id) throw new HttpError(400, 'You already own this file')
    if (body.permission !== 'view' && body.permission !== 'download') throw new HttpError(422, [{ loc: ['body', 'permission'], msg: 'Invalid permission' }])
    if (body.expires_at && new Date(body.expires_at).getTime() <= Date.now()) throw new HttpError(422, [{ loc: ['body', 'expires_at'], msg: 'Expiry must be in the future' }])
    let share = s.shares.find((sh) => sh.file_id === f.id && sh.recipient_id === recipient.id)
    if (share) {
      Object.assign(share, { permission: body.permission, expires_at: body.expires_at ?? null, revoked: false, hidden_by_recipient: false, created_at: now() })
    } else {
      share = {
        id: ++s.seq.share,
        file_id: f.id,
        owner_id: user!.id,
        recipient_id: recipient.id,
        permission: body.permission,
        expires_at: body.expires_at ?? null,
        revoked: false,
        hidden_by_recipient: false,
        created_at: now(),
      }
      s.shares.push(share)
    }
    audit('FILE_SHARE', user, { file: f, visible_to: [recipient.id], details: { recipient: email, permission: body.permission, expires_at: body.expires_at } })
    notify(
      recipient.id,
      'SHARE_RECEIVED',
      `${user!.full_name} shared ${f.original_name} with you`,
      `Permission: ${body.permission === 'download' ? 'Can download' : 'View only'}`,
      `/app/files/${f.id}/overview`,
    )
    return toShare(share)
  },
  { status: 201 },
)

// ---------------------------------------------------------------- shares

route('GET', '/shares/outgoing', ({ user, params }) => {
  const items = db()
    .shares.filter((sh) => sh.owner_id === user!.id)
    .map(toShare)
    .filter((sh) => !params.status || sh.status === params.status)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  return paginate(items, Number(params.page), 20)
})

route('PATCH', '/shares/(\\d+)', ({ user, match, body }) => {
  const s = db()
  const share = s.shares.find((sh) => sh.id === Number(match[1]))
  if (!share || share.owner_id !== user!.id) throw new HttpError(404, 'Share not found')
  if (body.permission !== undefined) share.permission = body.permission
  if (body.expires_at !== undefined) share.expires_at = body.expires_at
  if (body.revoked !== undefined) share.revoked = !!body.revoked
  const file = s.files.find((f) => f.id === share.file_id)!
  audit('SHARE_UPDATE', user, { file, visible_to: [share.recipient_id], details: { ...body } })
  notify(share.recipient_id, 'SHARE_UPDATED', `Access to ${file.original_name} was updated`, `Permission: ${share.permission === 'download' ? 'Can download' : 'View only'}`, `/app/files/${file.id}/overview`)
  return toShare(share)
})

route(
  'DELETE',
  '/shares/(\\d+)',
  ({ user, match }) => {
    const s = db()
    const share = s.shares.find((sh) => sh.id === Number(match[1]))
    if (!share) throw new HttpError(404, 'Share not found')
    const file = s.files.find((f) => f.id === share.file_id)!
    if (share.owner_id === user!.id) {
      share.revoked = true
      audit('SHARE_REVOKE', user, { file, visible_to: [share.recipient_id], details: { recipient: userById(share.recipient_id).email } })
      notify(share.recipient_id, 'SHARE_REVOKED', `Your access to ${file.original_name} was revoked`, 'The owner removed your access.', '/app/files/shared-with-me')
    } else if (share.recipient_id === user!.id) {
      share.hidden_by_recipient = true
      audit('SHARE_REMOVED_BY_RECIPIENT', user, { file, visible_to: [share.owner_id] })
    } else {
      throw new HttpError(404, 'Share not found')
    }
    return undefined
  },
  { status: 204 },
)

// ---------------------------------------------------------------- audit

route('GET', '/audit', ({ user, params }) => {
  const category = params.category ?? 'all'
  const actions = CATEGORIES[category]
  const range = RANGES[params.range ?? '7d']
  const items = visibleAudit(user!)
    .filter((a) => !actions || actions.includes(a.action))
    .filter((a) => !params.type || a.action === params.type)
    .filter((a) => !range || Date.now() - new Date(a.created_at).getTime() < range)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((a) => toAudit(a, user!))
  return paginate(items, Number(params.page), 50)
})

// ---------------------------------------------------------------- notifications

const myNotifications = (user: DbUser) =>
  db()
    .notifications.filter((n) => n.user_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

route('GET', '/notifications', ({ user, params }) => {
  const items: AppNotification[] = myNotifications(user!)
    .filter((n) => params.unread !== 'true' || !n.read)
    .map(({ user_id: _u, ...n }) => n)
  return paginate(items, Number(params.page), Number(params.limit) || 20)
})

route('GET', '/notifications/unread-count', ({ user }) => ({ count: myNotifications(user!).filter((n) => !n.read).length }))

route('POST', '/notifications/read-all', ({ user }) => {
  myNotifications(user!).forEach((n) => (n.read = true))
  return undefined
})

route('POST', '/notifications/(\\d+)/(read|unread)', ({ user, match }) => {
  const n = myNotifications(user!).find((x) => x.id === Number(match[1]))
  if (!n) throw new HttpError(404, 'Notification not found')
  n.read = match[2] === 'read'
  return undefined
})

// ---------------------------------------------------------------- contact

route(
  'POST',
  '/contact',
  ({ body }) => {
    const s = db()
    if (body.website) return { detail: 'Message received' }
    const hourAgo = Date.now() - 3_600_000
    if (s.contacts.filter((c) => new Date(c.created_at).getTime() > hourAgo).length >= 5) {
      throw new HttpError(429, 'Too many messages, please try again later.')
    }
    const msg = String(body.message ?? '')
    if (msg.length < 20 || msg.length > 2000) throw new HttpError(422, [{ loc: ['body', 'message'], msg: 'Message must be 20–2000 characters' }])
    s.contacts.push({ name: body.name, email: body.email, subject: body.subject, message: msg, created_at: now() })
    return { detail: 'Message received' }
  },
  { auth: false, status: 201 },
)

// ---------------------------------------------------------------- adapter

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function parseBody(data: unknown) {
  if (data instanceof FormData) return data
  if (typeof data === 'string' && data) {
    try {
      return JSON.parse(data)
    } catch {
      return data
    }
  }
  return data ?? {}
}

export const mockAdapter: AxiosAdapter = async (config) => {
  const method = (config.method ?? 'get').toUpperCase()
  const [rawPath, rawQuery] = (config.url ?? '').split('?')
  const path = rawPath!.replace(/\/+$/, '') || '/'
  const params: Record<string, string | undefined> = {}
  new URLSearchParams(rawQuery ?? '').forEach((v, k) => (params[k] = v))
  for (const [k, v] of Object.entries(config.params ?? {})) if (v !== undefined && v !== null && v !== '') params[k] = String(v)

  await sleep(180 + Math.random() * 220)

  const respond = (status: number, data: unknown, headers: Record<string, string> = {}): AxiosResponse => ({
    data,
    status,
    statusText: String(status),
    headers,
    config,
    request: {},
  })
  const fail = (status: number, detail: unknown, headers: Record<string, string> = {}) => {
    const response = respond(status, { detail }, headers)
    throw new AxiosError(typeof detail === 'string' ? detail : `Request failed with status ${status}`, String(status), config, {}, response)
  }

  const r = routes.find((x) => x.method === method && x.pattern.test(path))
  if (!r) return fail(404, 'Not found')

  const user = userFromToken(config.headers?.get?.('Authorization') as string | undefined)
  if (r.auth && !user) return fail(401, 'Not authenticated')

  try {
    const result = await r.handler({ match: path.match(r.pattern)!, params, body: parseBody(config.data), user, config })
    persist()
    return respond(r.status ?? 200, result)
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.detail, e.headers)
    console.error('[mock api]', e)
    return fail(500, 'Internal server error')
  }
}
