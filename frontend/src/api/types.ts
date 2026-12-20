export type Permission = 'view' | 'download'
export type AccessLevel = 'owner' | Permission
export type ShareStatus = 'active' | 'expired' | 'revoked'

export interface Preferences {
  default_expiry?: 'never' | '1d' | '7d'
  notify_share_received?: boolean
  notify_downloads?: boolean
  notify_security?: boolean
}

export interface User {
  id: number
  email: string
  full_name: string
  role: 'user' | 'admin'
  preferences: Preferences
  last_login_at: string | null
  last_login_ip: string | null
  failed_attempts_since_login?: number
  /** false for accounts created with Google: they have no password until they use "Forgot password" */
  has_password: boolean
  google_linked: boolean
  password_changed_at: string | null
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface FileItem {
  id: string
  original_name: string
  content_type: string
  size_bytes: number
  created_at: string
  owner_email: string
  owner_name: string
  permission: AccessLevel
  share_count: number
  shared_with_preview: string[]
  sha256: string
  /** Recipient-only fields */
  share_id?: number
  expires_at?: string | null
  shared_at?: string
}

export interface CryptoInfo {
  cipher_suite: string
  iv_hex: string
  hmac_tag_hex: string
  wrapped_key_size: number
  key_id: string
  ciphertext_size: number
  plaintext_size: number
  storage: string
}

export interface Share {
  id: number
  file_id: string
  file_name: string
  recipient_email: string
  recipient_name: string
  permission: Permission
  expires_at: string | null
  revoked: boolean
  status: ShareStatus
  created_at: string
}

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'ACCOUNT_LOCKED'
  | 'LOGOUT'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET'
  | 'FILE_UPLOAD'
  | 'FILE_UPLOAD_REJECTED'
  | 'FILE_DOWNLOAD'
  | 'FILE_VIEW'
  | 'FILE_RENAME'
  | 'FILE_DELETE'
  | 'FILE_SHARE'
  | 'SHARE_UPDATE'
  | 'SHARE_REVOKE'
  | 'SHARE_REMOVED_BY_RECIPIENT'
  | 'ACCESS_DENIED'
  | 'ACCESS_EXPIRED'
  | 'INTEGRITY_FAILURE'
  | 'ACCOUNT_DELETED'

export interface AuditEvent {
  id: number
  action: AuditAction
  success: boolean
  actor_email: string | null
  is_me: boolean
  file_id: string | null
  file_name: string | null
  ip: string
  user_agent: string
  device: string
  details: Record<string, unknown>
  created_at: string
}

export type NotificationType = 'SHARE_RECEIVED' | 'SHARE_UPDATED' | 'SHARE_REVOKED' | 'FILE_DOWNLOADED' | 'SECURITY_ALERT'

export interface AppNotification {
  id: number
  type: NotificationType
  title: string
  body: string
  link: string
  read: boolean
  created_at: string
}

export interface DashboardSummary {
  user: { full_name: string; last_login_at: string | null; last_login_ip: string | null }
  stats: {
    my_files: number
    storage_used_bytes: number
    storage_quota_bytes: number
    shared_by_me_active: number
    shared_with_me_active: number
    unread_notifications: number
  }
  recent_files: FileItem[]
  recent_shared_with_me: FileItem[]
  alerts_7d: { LOGIN_FAILED: number; ACCESS_DENIED: number; ACCESS_EXPIRED: number; INTEGRITY_FAILURE: number }
  alerts_24h: number
  password_changed_at: string | null
}

export interface ContactPayload {
  name: string
  email: string
  subject: string
  message: string
  website: string
}

export interface ApiError {
  status: number
  detail: string
  fields?: Record<string, string>
  /** Seconds until a locked account can retry (from the Retry-After header). */
  retryAfter?: number
}
