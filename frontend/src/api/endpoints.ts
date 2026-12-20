import { http } from './client'
import type {
  AppNotification,
  AuditEvent,
  ContactPayload,
  CryptoInfo,
  DashboardSummary,
  FileItem,
  Paged,
  Permission,
  Preferences,
  Share,
  ShareStatus,
  TokenResponse,
  User,
} from './types'

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export const authApi = {
  register: (body: { full_name: string; email: string; password: string }) => data<User>(http.post('/auth/register', body)),
  login: (body: { email: string; password: string }) => data<TokenResponse>(http.post('/auth/login', body)),
  logout: () => data<{ detail: string }>(http.post('/auth/logout')),
  me: () => data<User>(http.get('/auth/me')),
  updateMe: (body: { full_name?: string; preferences?: Preferences }) => data<User>(http.patch('/auth/me', body)),
  changePassword: (body: { current_password: string; new_password: string }) =>
    data<{ detail: string }>(http.post('/auth/change-password', body)),
  deleteAccount: (body: { password: string; confirm: 'DELETE' }) => data<void>(http.delete('/auth/me', { data: body })),
  refresh: () => data<TokenResponse>(http.post('/auth/refresh')),
  providers: () => data<{ google: boolean }>(http.get('/auth/providers')),
  forgotPassword: (email: string) => data<{ detail: string }>(http.post('/auth/forgot-password', { email })),
  resetPassword: (token: string, new_password: string) =>
    data<{ detail: string }>(http.post('/auth/reset-password', { token, new_password })),
}

export const dashboardApi = {
  summary: () => data<DashboardSummary>(http.get('/dashboard/summary')),
}

export interface FileListParams {
  q?: string
  type?: string
  sort?: 'created_at' | 'name' | 'size'
  order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

export const filesApi = {
  list: (params: FileListParams) => data<Paged<FileItem>>(http.get('/files', { params })),
  sharedWithMe: (params: { q?: string; page?: number }) => data<Paged<FileItem>>(http.get('/files/shared-with-me', { params })),
  get: (id: string) => data<FileItem>(http.get(`/files/${id}`)),
  rename: (id: string, original_name: string) => data<FileItem>(http.patch(`/files/${id}`, { original_name })),
  remove: (id: string) => data<void>(http.delete(`/files/${id}`)),
  cryptoInfo: (id: string) => data<CryptoInfo>(http.get(`/files/${id}/crypto-info`)),
  activity: (id: string, page = 1) => data<Paged<AuditEvent>>(http.get(`/files/${id}/activity`, { params: { page } })),
  upload: (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData()
    form.append('file', file)
    return data<FileItem>(
      http.post('/files', form, {
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      }),
    )
  },
  download: async (id: string) => {
    const res = await http.get<Blob>(`/files/${id}/download`, { responseType: 'blob' })
    return res.data
  },
  /** The verified file for the protected viewer (view access is enough; never cached). */
  view: async (id: string) => {
    const res = await http.get<Blob>(`/files/${id}/view`, { responseType: 'blob' })
    return res.data
  },
  shares: (id: string) => data<Share[]>(http.get(`/files/${id}/shares`)),
  share: (id: string, body: { recipient_email: string; permission: Permission; expires_at: string | null }) =>
    data<Share>(http.post(`/files/${id}/shares`, body)),
}

export const sharesApi = {
  outgoing: (params: { status?: ShareStatus | ''; page?: number }) => data<Paged<Share>>(http.get('/shares/outgoing', { params })),
  update: (id: number, body: { permission?: Permission; expires_at?: string | null; revoked?: boolean }) =>
    data<Share>(http.patch(`/shares/${id}`, body)),
  remove: (id: number) => data<void>(http.delete(`/shares/${id}`)),
}

export type AuditCategory = 'all' | 'sign-ins' | 'files' | 'alerts'
export type AuditRange = 'today' | '7d' | '30d' | 'all'

export const auditApi = {
  list: (params: { category: AuditCategory; type?: string; range?: AuditRange; page?: number }) =>
    data<Paged<AuditEvent>>(http.get('/audit', { params })),
}

export const notificationsApi = {
  list: (params: { unread?: boolean; limit?: number; page?: number }) => data<Paged<AppNotification>>(http.get('/notifications', { params })),
  unreadCount: () => data<{ count: number }>(http.get('/notifications/unread-count')),
  read: (id: number) => data<void>(http.post(`/notifications/${id}/read`)),
  unread: (id: number) => data<void>(http.post(`/notifications/${id}/unread`)),
  readAll: () => data<void>(http.post('/notifications/read-all')),
}

export const contactApi = {
  send: (body: ContactPayload) => data<{ detail: string }>(http.post('/contact', body)),
}
