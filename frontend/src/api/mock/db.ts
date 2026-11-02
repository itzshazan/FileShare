/**
 * In-browser mock database used while the FastAPI backend is not available
 * (VITE_USE_MOCK=true). State is persisted to localStorage so the demo
 * survives reloads. File contents are kept in memory only.
 */
import type { AuditAction, NotificationType, Permission, Preferences } from '../types'

export interface DbUser {
  id: number
  email: string
  full_name: string
  password: string
  role: 'user' | 'admin'
  preferences: Preferences
  last_login_at: string | null
  last_login_ip: string | null
  prev_login_at: string | null
  failed_attempts: number
  failed_since_login: number
  /** Failed attempts between the previous and the current successful login. */
  failed_before_login?: number
  locked_until: string | null
  password_changed_at: string | null
  created_at: string
}

export interface DbFile {
  id: string
  owner_id: number
  original_name: string
  content_type: string
  size_bytes: number
  ciphertext_size: number
  sha256: string
  iv_hex: string
  hmac_hex: string
  tampered: boolean
  created_at: string
}

export interface DbShare {
  id: number
  file_id: string
  owner_id: number
  recipient_id: number
  permission: Permission
  expires_at: string | null
  revoked: boolean
  hidden_by_recipient: boolean
  created_at: string
}

export interface DbAudit {
  id: number
  user_id: number | null
  actor_email: string | null
  action: AuditAction
  success: boolean
  file_id: string | null
  file_name: string | null
  /** Users who can see this event besides the actor (e.g. the file owner). */
  visible_to: number[]
  ip: string
  user_agent: string
  details: Record<string, unknown>
  created_at: string
}

export interface DbNotification {
  id: number
  user_id: number
  type: NotificationType
  title: string
  body: string
  link: string
  read: boolean
  created_at: string
}

export interface DbState {
  version: number
  seq: { user: number; share: number; audit: number; notification: number }
  users: DbUser[]
  files: DbFile[]
  shares: DbShare[]
  audit: DbAudit[]
  notifications: DbNotification[]
  contacts: { name: string; email: string; subject: string; message: string; created_at: string }[]
}

const STORAGE_KEY = 'ss.mockdb'
const VERSION = 3

export const DEMO_PASSWORD = 'SecureShare2026'
export const DEMO_EMAIL = 'demo@secureshare.dev'
export const MOCK_IP = '103.21.4.9'
export const MOCK_UA = navigator.userAgent

export function randomHex(bytes: number): string {
  const arr = crypto.getRandomValues(new Uint8Array(bytes))
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
}

export const uuid = () => crypto.randomUUID()

const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString()
const H = 3_600_000
const D = 24 * H

/** DES-CBC with PKCS#7 pads to the next 8-byte block; IV (8 B) is stored separately. */
export const desCiphertextSize = (plain: number) => (Math.floor(plain / 8) + 1) * 8

function seed(): DbState {
  const users: DbUser[] = [
    {
      id: 1,
      email: DEMO_EMAIL,
      full_name: 'Shazan Khan',
      password: DEMO_PASSWORD,
      role: 'user',
      preferences: { default_expiry: '7d', notify_share_received: true, notify_downloads: true, notify_security: true },
      last_login_at: ago(26 * H),
      last_login_ip: MOCK_IP,
      prev_login_at: ago(3 * D),
      failed_attempts: 0,
      failed_since_login: 0,
      locked_until: null,
      password_changed_at: ago(26 * D),
      created_at: ago(26 * D),
    },
    {
      id: 2,
      email: 'shivam.ojha@secureshare.dev',
      full_name: 'Shivam Ojha',
      password: DEMO_PASSWORD,
      role: 'user',
      preferences: {},
      last_login_at: ago(4 * H),
      last_login_ip: '49.36.12.80',
      prev_login_at: null,
      failed_attempts: 0,
      failed_since_login: 0,
      locked_until: null,
      password_changed_at: ago(25 * D),
      created_at: ago(25 * D),
    },
    {
      id: 3,
      email: 'shivam@secureshare.dev',
      full_name: 'Shivam',
      password: DEMO_PASSWORD,
      role: 'user',
      preferences: {},
      last_login_at: ago(2 * D),
      last_login_ip: '117.98.2.14',
      prev_login_at: null,
      failed_attempts: 0,
      failed_since_login: 0,
      locked_until: null,
      password_changed_at: ago(24 * D),
      created_at: ago(24 * D),
    },
  ]

  const mk = (owner: number, name: string, type: string, size: number, createdAgo: number, tampered = false): DbFile => ({
    id: uuid(),
    owner_id: owner,
    original_name: name,
    content_type: type,
    size_bytes: size,
    ciphertext_size: desCiphertextSize(size),
    sha256: randomHex(32),
    iv_hex: randomHex(8),
    hmac_hex: randomHex(32),
    tampered,
    created_at: ago(createdAgo),
  })

  const files = [
    mk(1, 'project-report.pdf', 'application/pdf', 2_480_128, 2 * H),
    mk(1, 'meeting-notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 41_210, 1 * D),
    mk(1, 'budget-2026.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 82_944, 3 * D),
    mk(1, 'architecture-diagram.png', 'image/png', 1_204_224, 4 * D),
    mk(1, 'survey-results.csv', 'text/csv', 18_430, 6 * D),
    mk(1, 'final-presentation.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 5_872_640, 9 * D),
    mk(1, 'tamper-demo.zip', 'application/zip', 322_560, 12 * D, true),
    mk(2, 'threat-model.pdf', 'application/pdf', 912_384, 20 * H),
    mk(2, 'lab-notes.txt', 'text/plain', 6_212, 5 * D),
    mk(3, 'des-benchmarks.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 54_016, 2 * D),
  ]
  const f = (name: string) => files.find((x) => x.original_name === name)!

  const shares: DbShare[] = [
    { id: 1, file_id: f('project-report.pdf').id, owner_id: 1, recipient_id: 2, permission: 'download', expires_at: ahead(7 * D), revoked: false, hidden_by_recipient: false, created_at: ago(90 * 60_000) },
    { id: 2, file_id: f('project-report.pdf').id, owner_id: 1, recipient_id: 3, permission: 'view', expires_at: null, revoked: false, hidden_by_recipient: false, created_at: ago(80 * 60_000) },
    { id: 3, file_id: f('budget-2026.xlsx').id, owner_id: 1, recipient_id: 2, permission: 'download', expires_at: ago(1 * D), revoked: false, hidden_by_recipient: false, created_at: ago(3 * D) },
    { id: 4, file_id: f('architecture-diagram.png').id, owner_id: 1, recipient_id: 3, permission: 'download', expires_at: null, revoked: true, hidden_by_recipient: false, created_at: ago(4 * D) },
    { id: 5, file_id: f('final-presentation.pptx').id, owner_id: 1, recipient_id: 3, permission: 'download', expires_at: ahead(30 * D), revoked: false, hidden_by_recipient: false, created_at: ago(8 * D) },
    { id: 6, file_id: f('threat-model.pdf').id, owner_id: 2, recipient_id: 1, permission: 'download', expires_at: ahead(2 * D), revoked: false, hidden_by_recipient: false, created_at: ago(20 * H) },
    { id: 7, file_id: f('lab-notes.txt').id, owner_id: 2, recipient_id: 1, permission: 'view', expires_at: null, revoked: false, hidden_by_recipient: false, created_at: ago(5 * D) },
    { id: 8, file_id: f('des-benchmarks.xlsx').id, owner_id: 3, recipient_id: 1, permission: 'download', expires_at: ahead(10 * H), revoked: false, hidden_by_recipient: false, created_at: ago(2 * D) },
  ]

  let auditId = 0
  const ev = (
    action: AuditAction,
    at: number,
    opts: Partial<Pick<DbAudit, 'user_id' | 'actor_email' | 'success' | 'file_id' | 'file_name' | 'visible_to' | 'ip' | 'details'>> = {},
  ): DbAudit => ({
    id: ++auditId,
    user_id: opts.user_id === undefined ? 1 : opts.user_id,
    actor_email: opts.actor_email === undefined ? DEMO_EMAIL : opts.actor_email,
    action,
    success: opts.success ?? true,
    file_id: opts.file_id ?? null,
    file_name: opts.file_name ?? null,
    visible_to: opts.visible_to ?? [],
    ip: opts.ip ?? MOCK_IP,
    user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
    details: opts.details ?? {},
    created_at: ago(at),
  })
  const file = (name: string) => ({ file_id: f(name).id, file_name: name })

  const audit: DbAudit[] = [
    ev('LOGIN_SUCCESS', 12 * D),
    ev('FILE_UPLOAD', 12 * D - 60_000, { ...file('tamper-demo.zip'), details: { size_bytes: 322_560, cipher_suite: 'DES-CBC-HMAC-SHA256' } }),
    ev('INTEGRITY_FAILURE', 11 * D, { ...file('tamper-demo.zip'), success: false, details: { reason: 'HMAC mismatch', stage: 'download' } }),
    ev('FILE_UPLOAD', 9 * D, { ...file('final-presentation.pptx'), details: { size_bytes: 5_872_640 } }),
    ev('FILE_SHARE', 8 * D, { ...file('final-presentation.pptx'), details: { recipient: 'shivam@secureshare.dev', permission: 'download' } }),
    ev('FILE_UPLOAD', 6 * D, { ...file('survey-results.csv'), details: { size_bytes: 18_430 } }),
    ev('LOGIN_FAILED', 5 * D, { success: false, ip: '185.220.101.4', details: { reason: 'Invalid password' } }),
    ev('FILE_UPLOAD', 4 * D, { ...file('architecture-diagram.png'), details: { size_bytes: 1_204_224 } }),
    ev('FILE_SHARE', 4 * D - 10 * 60_000, { ...file('architecture-diagram.png'), details: { recipient: 'shivam@secureshare.dev', permission: 'download' } }),
    ev('SHARE_REVOKE', 3 * D + 2 * H, { ...file('architecture-diagram.png'), details: { recipient: 'shivam@secureshare.dev' } }),
    ev('FILE_UPLOAD', 3 * D, { ...file('budget-2026.xlsx'), details: { size_bytes: 82_944 } }),
    ev('FILE_SHARE', 3 * D - 5 * 60_000, { ...file('budget-2026.xlsx'), details: { recipient: 'shivam.ojha@secureshare.dev', permission: 'download' } }),
    ev('LOGIN_FAILED', 2 * D, { success: false, ip: '45.83.64.1', details: { reason: 'Invalid password' } }),
    ev('LOGIN_FAILED', 2 * D - 30_000, { success: false, ip: '45.83.64.1', details: { reason: 'Invalid password' } }),
    ev('ACCESS_DENIED', 30 * H, { user_id: 3, actor_email: 'shivam@secureshare.dev', ...file('architecture-diagram.png'), success: false, visible_to: [1], ip: '117.98.2.14', details: { reason: 'Share revoked' } }),
    ev('LOGIN_SUCCESS', 26 * H),
    ev('FILE_UPLOAD', 1 * D, { ...file('meeting-notes.docx'), details: { size_bytes: 41_210 } }),
    ev('ACCESS_EXPIRED', 20 * H, { user_id: 2, actor_email: 'shivam.ojha@secureshare.dev', ...file('budget-2026.xlsx'), success: false, visible_to: [1], ip: '49.36.12.80', details: { expired_at: ago(1 * D) } }),
    ev('FILE_UPLOAD', 2 * H, { ...file('project-report.pdf'), details: { size_bytes: 2_480_128 } }),
    ev('FILE_SHARE', 90 * 60_000, { ...file('project-report.pdf'), details: { recipient: 'shivam.ojha@secureshare.dev', permission: 'download', expires: '7 days' } }),
    ev('FILE_SHARE', 80 * 60_000, { ...file('project-report.pdf'), details: { recipient: 'shivam@secureshare.dev', permission: 'view' } }),
    ev('FILE_DOWNLOAD', 40 * 60_000, { user_id: 2, actor_email: 'shivam.ojha@secureshare.dev', ...file('project-report.pdf'), visible_to: [1], ip: '49.36.12.80', details: { hmac: 'verified', sha256: 'match' } }),
  ]

  let nId = 0
  const n = (type: NotificationType, title: string, body: string, link: string, at: number, read = false): DbNotification => ({
    id: ++nId,
    user_id: 1,
    type,
    title,
    body,
    link,
    read,
    created_at: ago(at),
  })

  const notifications: DbNotification[] = [
    n('SECURITY_ALERT', 'Integrity check failed on tamper-demo.zip', 'The stored ciphertext did not match its HMAC tag. Download was blocked.', '/app/activity/alerts', 11 * D, true),
    n('SHARE_RECEIVED', 'Shivam shared des-benchmarks.xlsx with you', 'Permission: Can download · Expires in 10 hours', `/app/files/${f('des-benchmarks.xlsx').id}/overview`, 2 * D, true),
    n('SECURITY_ALERT', '2 failed sign-in attempts', 'Someone entered a wrong password for your account from 45.83.64.1.', '/app/activity/alerts', 2 * D),
    n('SHARE_RECEIVED', 'Shivam Ojha shared threat-model.pdf with you', 'Permission: Can download · Expires in 2 days', `/app/files/${f('threat-model.pdf').id}/overview`, 20 * H),
    n('FILE_DOWNLOADED', 'project-report.pdf was downloaded', 'Shivam Ojha downloaded your file. HMAC verified.', `/app/files/${f('project-report.pdf').id}/activity`, 40 * 60_000),
  ]

  return {
    version: VERSION,
    seq: { user: users.length, share: shares.length, audit: auditId, notification: nId },
    users,
    files,
    shares,
    audit,
    notifications,
    contacts: [],
  }
}

let state: DbState | null = null

export function db(): DbState {
  if (state) return state
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as DbState) : null
    state = parsed && parsed.version === VERSION ? parsed : seed()
  } catch {
    state = seed()
  }
  persist()
  return state
}

export function persist() {
  if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function resetDb() {
  state = seed()
  persist()
}

/** Plaintext blobs for files uploaded in this browser session. */
export const blobs = new Map<string, Blob>()
