import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, Fingerprint, History, LogOut, Monitor, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { formatDate, formatDateTime } from '@/lib/format'
import { useDocumentTitle } from '@/hooks'
import { useTheme, type Theme } from '@/hooks/useTheme'
import { authApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { Preferences } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { useSessionTimer } from '@/auth/useSessionTimer'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button, LinkButton } from '@/components/ui/Button'
import { Field, Input, PasswordInput, Segmented, Select, Switch } from '@/components/ui/Field'
import { Avatar, Card } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Modal'
import { PasswordStrength } from '@/components/ui/PasswordStrength'
import { Tabs } from '@/components/ui/Tabs'

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'security', label: 'Security' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'danger', label: 'Danger zone' },
]

export function SettingsPage() {
  useDocumentTitle('Settings')
  const { tab } = useParams()
  const navigate = useNavigate()
  if (!TABS.some((t) => t.id === tab)) return <Navigate to="/app/settings/profile" replace />
  const current = TABS.find((t) => t.id === tab)!

  return (
    <>
      <PageHeader crumbs={[{ label: 'Settings', to: '/app/settings/profile' }, { label: current.label }]} title="Settings" subtitle="Manage your profile, security and preferences." />
      <Tabs tabs={TABS} value={tab!} onChange={(id) => navigate(`/app/settings/${id}`)} label="Settings sections" idPrefix="settings" className="mb-6" />
      <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-${tab}`} key={tab} className="max-w-3xl animate-fade-up">
        {tab === 'profile' && <ProfileTab />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'preferences' && <PreferencesTab />}
        {tab === 'danger' && <DangerTab />}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ profile */

function ProfileTab() {
  const { user, setUser } = useAuth()
  const schema = z.object({ full_name: z.string().trim().min(2, 'Name must be 2–120 characters').max(120, 'Name must be 2–120 characters') })
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<{ full_name: string }>({ resolver: zodResolver(schema), defaultValues: { full_name: user?.full_name ?? '' } })
  const name = watch('full_name')

  const onSubmit = async (v: { full_name: string }) => {
    try {
      const u = await authApi.updateMe({ full_name: v.full_name.trim() })
      setUser(u)
      reset({ full_name: u.full_name })
      toast.success('Profile saved')
    } catch (e) {
      toast.error(toApiError(e).detail)
    }
  }

  if (!user) return null
  return (
    <Card title="Profile" description="This is how other users see you when you share files.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="mb-8 flex items-center gap-5">
          <Avatar name={name || user.full_name} size="xl" />
          <div>
            <p className="display text-[26px]">{name || user.full_name}</p>
            <p className="text-[14px] text-muted">Your avatar uses your initials and a colour from your name.</p>
          </div>
        </div>
        <div className="space-y-5">
          <Field label="Full name" error={errors.full_name?.message}>
            {(id, d) => <Input id={id} aria-describedby={d} autoComplete="name" invalid={!!errors.full_name} {...register('full_name')} />}
          </Field>
          <Field label="Email" hint="Contact us to change your email address.">
            {(id, d) => <Input id={id} aria-describedby={d} value={user.email} readOnly disabled />}
          </Field>
          <Field label="Member since">{(id) => <Input id={id} value={formatDate(user.created_at)} readOnly disabled />}</Field>
        </div>
        <div className="mt-8 flex justify-end gap-2 border-t border-line pt-5">
          <Button variant="secondary" disabled={!isDirty || isSubmitting} onClick={() => reset()}>
            Cancel
          </Button>
          <Button type="submit" disabled={!isDirty} loading={isSubmitting}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------------------------------------------ security */

const pwSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    new_password: z
      .string()
      .min(10, 'Use at least 10 characters')
      .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use letters and numbers'),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.new_password !== v.current_password, { path: ['new_password'], message: 'Choose a different password' })
type PwValues = z.infer<typeof pwSchema>

function SecurityTab() {
  const { user, logout } = useAuth()
  const { minutesLeft } = useSessionTimer()
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PwValues>({ resolver: zodResolver(pwSchema), defaultValues: { current_password: '', new_password: '', confirm: '' } })
  const pw = watch('new_password')

  const onSubmit = async (v: PwValues) => {
    try {
      await authApi.changePassword({ current_password: v.current_password, new_password: v.new_password })
      toast.success('Password updated, please log in again')
      await logout('password_changed', { silent: true })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 400) setError('current_password', { message: err.detail })
      else if (err.fields?.new_password) setError('new_password', { message: err.fields.new_password })
      else toast.error(err.detail)
    }
  }

  if (!user) return null
  const expiresAt = minutesLeft !== null ? new Date(Date.now() + minutesLeft * 60_000) : null

  return (
    <div className="space-y-6">
      {user.has_password ? (
      <Card title="Change password" description="You’ll be signed out of every session after changing it.">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <Field label="Current password" error={errors.current_password?.message}>
            {(id, d) => <PasswordInput id={id} aria-describedby={d} autoComplete="current-password" invalid={!!errors.current_password} {...register('current_password')} />}
          </Field>
          <Field label="New password" error={errors.new_password?.message}>
            {(id, d) => <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" invalid={!!errors.new_password} {...register('new_password')} />}
          </Field>
          {pw && <PasswordStrength password={pw} email={user.email} />}
          <Field label="Confirm new password" error={errors.confirm?.message}>
            {(id, d) => <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" invalid={!!errors.confirm} {...register('confirm')} />}
          </Field>
          <div className="flex justify-end border-t border-line pt-5">
            <Button type="submit" loading={isSubmitting}>
              Update password
            </Button>
          </div>
        </form>
      </Card>
      ) : (
        <SetPasswordCard email={user.email} />
      )}

      <Card title="Session & sign-in">
        <div className="mb-5 flex gap-3 rounded-2xl bg-success-soft p-4 text-[14px] text-success">
          <Fingerprint className="mt-0.5 size-5 shrink-0" />
          {user.has_password ? (
            <p>
              <span className="font-semibold">Passwords are hashed with Argon2id.</span> We never store or log your plain password.
            </p>
          ) : (
            <p>
              <span className="font-semibold">You signed in with Google.</span> SecureShare never sees your Google password.
            </p>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            ['Last login', user.last_login_at ? `${formatDateTime(user.last_login_at)} · ${user.last_login_ip}` : 'This is your first session'],
            ['Failed attempts since last login', String(user.failed_attempts_since_login ?? 0)],
            ['Session expires', expiresAt ? `${formatDateTime(expiresAt)} (in ${minutesLeft} min)` : '—'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line p-4">
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="mt-1 text-[14.5px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <LinkButton to="/app/activity/sign-ins" variant="secondary" icon={<History className="size-4" />}>
            View sign-in history
          </LinkButton>
          <Button variant="ghost" icon={<LogOut className="size-4" />} onClick={() => void logout('logged_out')}>
            Log out
          </Button>
        </div>
      </Card>
    </div>
  )
}

function SetPasswordCard({ email }: { email: string }) {
  const send = useMutation({
    mutationFn: () => authApi.forgotPassword(email),
    onSuccess: () => toast.success('Check your inbox', { description: `We sent a link to ${email}.` }),
    onError: (e) => toast.error(toApiError(e).detail),
  })
  return (
    <Card title="Password" description="This account signs in with Google, so it has no password.">
      <p className="text-[14.5px] text-ink-soft">
        You don’t need one. If you also want to log in with your e-mail and a password, we’ll send a link to <strong className="text-ink">{email}</strong> to set it.
      </p>
      <Button variant="secondary" className="mt-5" loading={send.isPending} onClick={() => send.mutate()}>
        Email me a link to set a password
      </Button>
    </Card>
  )
}

/* ------------------------------------------------------------------ preferences */

function PreferencesTab() {
  const { user, setUser } = useAuth()
  const { theme, setTheme } = useTheme()
  const [dateFormat, setDateFormat] = useState<'relative' | 'absolute'>(() => (localStorage.getItem('ss.dateFormat') as 'absolute') ?? 'relative')
  const [prefs, setPrefs] = useState<Preferences>(user?.preferences ?? {})

  useEffect(() => setPrefs(user?.preferences ?? {}), [user?.preferences])

  const save = useMutation({
    mutationFn: (p: Preferences) => authApi.updateMe({ preferences: p }),
    onSuccess: (u) => {
      setUser(u)
      toast.success('Preferences saved')
    },
    onError: (e) => {
      toast.error(toApiError(e).detail)
      setPrefs(user?.preferences ?? {})
    },
  })
  const update = (patch: Preferences) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    save.mutate(patch)
  }

  return (
    <div className="space-y-6">
      <Card title="Appearance">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Theme</p>
              <p className="text-[13px] text-muted">Applies to the app. Public pages always use the light theme.</p>
            </div>
            <Segmented<Theme>
              label="Theme"
              value={theme}
              onChange={(t) => {
                setTheme(t)
                toast.success('Theme updated')
              }}
              options={[
                { value: 'light', label: 'Light', icon: <Sun className="size-4" /> },
                { value: 'dark', label: 'Dark', icon: <Moon className="size-4" /> },
                { value: 'system', label: 'System', icon: <Monitor className="size-4" /> },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Date format</p>
              <p className="text-[13px] text-muted">“2 hours ago” or “27 Oct 2026, 10:30”.</p>
            </div>
            <Select
              size="sm"
              aria-label="Date format"
              value={dateFormat}
              onChange={(e) => {
                const v = e.target.value as 'relative' | 'absolute'
                setDateFormat(v)
                localStorage.setItem('ss.dateFormat', v)
                toast.success('Date format updated')
              }}
              options={[
                { value: 'relative', label: 'Relative' },
                { value: 'absolute', label: 'Absolute' },
              ]}
              className="w-44"
            />
          </div>
        </div>
      </Card>

      <Card title="Sharing">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-medium">Default share expiry</p>
            <p className="text-[13px] text-muted">Pre-selected when you share a file.</p>
          </div>
          <Select
            size="sm"
            aria-label="Default share expiry"
            value={prefs.default_expiry ?? 'never'}
            onChange={(e) => update({ default_expiry: e.target.value as Preferences['default_expiry'] })}
            options={[
              { value: 'never', label: 'Never' },
              { value: '1d', label: '1 day' },
              { value: '7d', label: '7 days' },
            ]}
            className="w-44"
          />
        </div>
      </Card>

      <Card title="In-app notifications">
        <div className="divide-y divide-line">
          <Switch label="File shared with me" description="When someone gives you access to a file." checked={prefs.notify_share_received !== false} onChange={(v) => update({ notify_share_received: v })} />
          <Switch label="File downloaded" description="When a recipient downloads one of your files." checked={prefs.notify_downloads !== false} onChange={(v) => update({ notify_downloads: v })} />
          <Switch label="Security alerts" description="Account lockouts and integrity failures." checked={prefs.notify_security !== false} onChange={(v) => update({ notify_security: v })} />
        </div>
        <p className="mt-3 flex items-center gap-2 text-[13px] text-muted">
          <ShieldCheck className="size-4" /> Preferences save automatically.
        </p>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ danger */

function DangerTab() {
  const { user, logout } = useAuth()
  const needsPassword = user?.has_password !== false // Google-only accounts have no password to confirm with
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const del = useMutation({
    mutationFn: () => authApi.deleteAccount({ password, confirm: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Account deleted')
      await logout(null, { silent: true, to: '/' })
    },
    onError: (e) => setError(toApiError(e).detail),
  })

  useEffect(() => {
    if (!open) {
      setConfirm('')
      setPassword('')
      setError(null)
    }
  }, [open])

  return (
    <section className="overflow-hidden rounded-[20px] border-2 border-danger/40 bg-surface">
      <div className="flex items-center gap-3 border-b border-danger/20 bg-danger-soft px-6 py-4">
        <AlertTriangle className="size-5 text-danger" />
        <h2 className="font-semibold text-danger">Danger zone</h2>
      </div>
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-[16px] font-semibold">Delete account</p>
          <p className="mt-1 text-[14.5px] text-ink-soft">
            Permanently deletes all your files (crypto-shredded), shares and notifications. Audit entries are kept anonymised. This can’t be undone.
          </p>
        </div>
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setOpen(true)}>
          Delete account permanently
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        icon={<Trash2 className="size-5" />}
        title="Delete account"
        description="This action is permanent. Your files and shares will be deleted."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} disabled={confirm !== 'DELETE' || (needsPassword && !password)} onClick={() => del.mutate()}>
              Delete account
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <Field
            label={
              <>
                Type <span className="font-mono text-danger">DELETE</span> to confirm
              </>
            }
          >
            {(id) => <Input id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" placeholder="DELETE" />}
          </Field>
          {needsPassword ? (
            <Field label="Current password" error={error ?? undefined}>
              {(id, d) => <PasswordInput id={id} aria-describedby={d} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" invalid={!!error} />}
            </Field>
          ) : (
            error && <p className="text-[13px] text-danger" role="alert">{error}</p>
          )}
        </div>
      </Modal>
    </section>
  )
}
