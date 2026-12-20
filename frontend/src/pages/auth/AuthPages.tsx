import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, ArrowLeft, ArrowUpRight, CheckCircle2, Info, Mail, MailCheck, TimerReset, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { useDocumentTitle } from '@/hooks'
import { useAuth } from '@/auth/AuthContext'
import { authApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import { Button, buttonClass } from '@/components/ui/Button'
import { GoogleIcon } from '@/components/ui/Logo'
import { Checkbox, Field, Input, PasswordInput } from '@/components/ui/Field'
import { PasswordStrength, passwordRules } from '@/components/ui/PasswordStrength'
import { FullPageLoader } from '@/components/ui/Misc'

function AuthCard({ title, description, children, banner }: { title: string; description?: ReactNode; children: ReactNode; banner?: ReactNode }) {
  return (
    <div className="auth-panel animate-fade-up">
      {banner}
      <h1>
        {title}
        {!title.endsWith('?') && <span>.</span>}
      </h1>
      {description && <p>{description}</p>}
      <div className="auth-controls">{children}</div>
    </div>
  )
}

function Banner({ tone, children }: { tone: 'info' | 'success' | 'danger' | 'warning'; children: ReactNode }) {
  const styles = {
    info: ['bg-info-soft text-info', Info],
    success: ['bg-success-soft text-success', CheckCircle2],
    danger: ['bg-danger-soft text-danger', AlertCircle],
    warning: ['bg-warning-soft text-warning', TimerReset],
  } as const
  const [cls, Icon] = styles[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('mb-6 flex items-start gap-3 rounded-2xl px-4 py-3 text-[14.5px] font-medium', cls)}>
      <Icon className="mt-0.5 size-[18px] shrink-0" />
      <span>{children}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ Google sign-in */

const OAUTH_ERRORS: Record<string, string> = {
  google_unavailable: 'Google sign-in is not available right now.',
  google_denied: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in did not complete. Please try again.',
  google_email_unverified: 'Google could not verify that e-mail address, so it cannot be used to sign in.',
  google_email_exists: 'An account with that e-mail already exists. Log in with its password instead (use "Forgot password" if you need to reset it).',
  account_disabled: 'This account has been disabled.',
  account_locked: 'This account is temporarily locked after too many failed attempts. Try again later.',
}

/** "Continue with Google" + an "or" divider. Renders nothing unless the server has Google sign-in configured. */
function GoogleButton({ next }: { next?: string | null }) {
  const { data } = useQuery({ queryKey: ['providers'], queryFn: authApi.providers, staleTime: Infinity, retry: false })
  if (!data?.google) return null
  // A full-page navigation: the browser is sent to Google and comes back through the API (it never talks to Supabase itself).
  const href = `/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ''}`
  return (
    <>
      <a href={href} className={buttonClass('secondary', 'lg', 'w-full')}>
        <GoogleIcon className="size-[18px]" /> Continue with Google
      </a>
      <div className="my-6 flex items-center gap-4 text-[13px] text-muted" role="separator">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
    </>
  )
}

/** Where Google sign-in lands: the server put a session token in the URL fragment. Take it, clear the address bar. */
export function AuthCallbackPage() {
  useDocumentTitle('Signing you in')
  const { loginWithToken } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return // React StrictMode runs effects twice in development; the fragment is gone after the first
    started.current = true
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
    window.history.replaceState(null, '', window.location.pathname) // never leave the token in the address bar/history
    const fail = () => navigate('/login?error=google_failed', { replace: true })
    if (!token) {
      fail()
      return
    }
    const next = params.get('next')
    loginWithToken(token)
      .then(() => navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/app/dashboard', { replace: true }))
      .catch(fail)
  }, [loginWithToken, navigate, params])

  return <FullPageLoader />
}

/* ------------------------------------------------------------------ login */

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})
type LoginValues = z.infer<typeof loginSchema>

const REASONS: Record<string, [string, 'info' | 'success' | 'warning']> = {
  expired: ['Your session expired. Please log in again.', 'warning'],
  logged_out: ['You have been logged out.', 'info'],
  password_changed: ['Password updated. Please log in with your new password.', 'success'],
  password_reset: ['Your password was reset. You can log in now.', 'success'],
}

export function LoginPage() {
  useDocumentTitle('Log in')
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const [lockedFor, setLockedFor] = useState(0)
  const reason = REASONS[params.get('reason') ?? '']
  const oauthError = OAUTH_ERRORS[params.get('error') ?? '']
  const next = params.get('next')

  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  useEffect(() => {
    if (lockedFor <= 0) return
    const id = setTimeout(() => setLockedFor((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [lockedFor])

  const onSubmit = async (v: LoginValues) => {
    setError(null)
    try {
      await login(v.email, v.password)
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/app/dashboard', { replace: true })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 423) {
        setLockedFor(err.retryAfter ?? 15 * 60)
        setError(null)
      } else if (err.status === 422 && err.fields) {
        Object.entries(err.fields).forEach(([k, m]) => setFieldError(k as keyof LoginValues, { message: m }))
      } else {
        setError(err.status === 401 ? 'Invalid email or password' : err.detail)
      }
    }
  }

  const mm = String(Math.floor(lockedFor / 60)).padStart(2, '0')
  const ss = String(lockedFor % 60).padStart(2, '0')

  return (
    <AuthCard
      title="Welcome back"
      description="Log in to manage your files and shared access."
      banner={
        <>
          {reason && <Banner tone={reason[1]}>{reason[0]}</Banner>}
          {oauthError && <Banner tone="danger">{oauthError}</Banner>}
          {params.get('registered') === '1' && <Banner tone="success">Account created. Please log in.</Banner>}
          {lockedFor > 0 && (
            <Banner tone="danger">
              Account locked for 15 minutes after too many failed attempts. Try again in{' '}
              <span className="font-mono tabular-nums">
                {mm}:{ss}
              </span>
              .
            </Banner>
          )}
          {error && <Banner tone="danger">{error}</Banner>}
        </>
      }
    >
      <GoogleButton next={next} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email?.message}>
          {(id, d) => (
            <Input
              leading={<Mail size={18} />}
              id={id}
              type="email"
              autoComplete="email"
              aria-describedby={d}
              invalid={!!errors.email}
              placeholder="you@example.com"
              {...register('email')}
            />
          )}
        </Field>
        <Field
          label="Password"
          error={errors.password?.message}
          aside={
            <Link to="/forgot-password" className="text-[13.5px] font-semibold text-brand hover:underline">
              Forgot password?
            </Link>
          }
        >
          {(id, d) => (
            <PasswordInput
              id={id}
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-describedby={d}
              invalid={!!errors.password}
              {...register('password')}
            />
          )}
        </Field>
        <Button type="submit" size="lg" className="w-full" iconRight={<ArrowUpRight size={22} />} loading={isSubmitting} disabled={lockedFor > 0}>
          Log in
        </Button>
      </form>

      <p className="mt-8 text-center text-[15px] text-ink-soft">
        Don’t have an account?{' '}
        <Link to="/register" className="font-semibold text-brand hover:underline">
          Create one
        </Link>
      </p>
    </AuthCard>
  )
}

/* ------------------------------------------------------------------ register */

const passwordField = z
  .string()
  .min(10, 'Use at least 10 characters')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use letters and numbers')

const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Name must be 2–120 characters').max(120, 'Name must be 2–120 characters'),
    email: z.string().trim().email('Enter a valid email address'),
    password: passwordField,
    confirm: z.string().min(1, 'Please confirm your password'),
    agree: z.boolean().refine((v) => v, 'You must agree to continue'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.password.toLowerCase() !== v.email.toLowerCase(), { path: ['password'], message: 'Password must not be your email' })
type RegisterValues = z.infer<typeof registerSchema>

export function RegisterPage() {
  useDocumentTitle('Create account')
  const { login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', password: '', confirm: '', agree: false },
    mode: 'onTouched',
  })
  const pw = watch('password')
  const email = watch('email')

  const onSubmit = async (v: RegisterValues) => {
    setError(null)
    try {
      await authApi.register({ full_name: v.full_name, email: v.email, password: v.password })
      await login(v.email, v.password)
      localStorage.removeItem('ss.onboardingDismissed')
      toast.success(`Welcome to SecureShare, ${v.full_name.split(' ')[0]}!`, { description: 'Upload your first file to see encryption in action.' })
      navigate('/app/dashboard', { replace: true })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 409) setFieldError('email', { message: 'Email already registered' })
      else if (err.status === 422 && err.fields) Object.entries(err.fields).forEach(([k, m]) => setFieldError(k as keyof RegisterValues, { message: m }))
      else setError(err.detail)
    }
  }

  return (
    <AuthCard title="Get started" description="Create your account with 500 MB of free storage." banner={error && <Banner tone="danger">{error}</Banner>}>
      <GoogleButton />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="auth-signup">
        <Field label="Full name" error={errors.full_name?.message}>
          {(id, d) => (
            <Input
              leading={<UserRound size={18} />}
              id={id}
              placeholder="Your full name"
              autoComplete="name"
              aria-describedby={d}
              invalid={!!errors.full_name}
              {...register('full_name')}
            />
          )}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(id, d) => (
            <Input
              leading={<Mail size={18} />}
              id={id}
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              aria-describedby={d}
              invalid={!!errors.email}
              {...register('email')}
            />
          )}
        </Field>
        <div className="auth-passwords">
          <Field label="Password" error={errors.password?.message}>
            {(id, d) => (
              <PasswordInput
                id={id}
                placeholder="10+ characters"
                autoComplete="new-password"
                aria-describedby={d}
                invalid={!!errors.password}
                {...register('password')}
              />
            )}
          </Field>
          <Field label="Confirm password" error={errors.confirm?.message}>
            {(id, d) => (
              <PasswordInput
                id={id}
                placeholder="Repeat password"
                autoComplete="new-password"
                aria-describedby={d}
                invalid={!!errors.confirm}
                {...register('confirm')}
              />
            )}
          </Field>
        </div>
        {pw && <PasswordStrength password={pw} email={email} />}
        <div>
          <Checkbox
            invalid={!!errors.agree}
            label={
              <>
                I agree to the{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline underline-offset-4 hover:text-brand">
                  Terms
                </a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline underline-offset-4 hover:text-brand">
                  Privacy Policy
                </a>
              </>
            }
            {...register('agree')}
          />
          {errors.agree && (
            <p className="mt-1.5 text-[13px] text-danger" role="alert">
              {errors.agree.message}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" className="w-full" iconRight={<ArrowUpRight size={22} />} loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-[15px] text-ink-soft">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  )
}

/* ------------------------------------------------------------------ forgot / reset */

export function ForgotPasswordPage() {
  useDocumentTitle('Reset password')
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email address') })) })

  const onSubmit = async ({ email }: { email: string }) => {
    try {
      await authApi.forgotPassword(email)
    } finally {
      setSent(true)
    }
  }

  if (sent) {
    return (
      <AuthCard title="Check your inbox" description="If an account exists for that email, a reset link was sent. It expires in 30 minutes.">
        <div className="mb-6 flex justify-center">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-success-soft text-success">
            <MailCheck className="size-8" />
          </span>
        </div>
        <Link to="/login" className="flex items-center justify-center gap-1.5 text-[15px] font-semibold text-brand hover:underline">
          <ArrowLeft className="size-4" /> Back to log in
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Forgot your password?" description="Enter your email to request a reset link.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email?.message}>
          {(id, d) => <Input id={id} type="email" autoComplete="email" aria-describedby={d} invalid={!!errors.email} {...register('email')} />}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
      <Link to="/login" className="mt-6 flex items-center justify-center gap-1.5 text-[14.5px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Back to log in
      </Link>
    </AuthCard>
  )
}

const resetSchema = z
  .object({ password: passwordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })

export function ResetPasswordPage() {
  useDocumentTitle('Set new password')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const [invalid, setInvalid] = useState(!token)
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } })
  const pw = watch('password')

  const onSubmit = async (v: z.infer<typeof resetSchema>) => {
    try {
      await authApi.resetPassword(token, v.password)
      navigate('/login?reason=password_reset', { replace: true })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 400) setInvalid(true)
      else toast.error(err.detail)
    }
  }

  if (invalid) {
    return (
      <AuthCard title="Link invalid or expired" description="Reset links work once and expire after 30 minutes.">
        <Button size="lg" className="w-full" onClick={() => navigate('/forgot-password')}>
          Request a new link
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Set a new password" description="Choose a password you haven’t used here before.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <Field label="New password" error={errors.password?.message}>
          {(id, d) => <PasswordInput id={id} autoComplete="new-password" aria-describedby={d} invalid={!!errors.password} {...register('password')} />}
        </Field>
        {pw && <PasswordStrength password={pw} />}
        <Field label="Confirm password" error={errors.confirm?.message}>
          {(id, d) => <PasswordInput id={id} autoComplete="new-password" aria-describedby={d} invalid={!!errors.confirm} {...register('confirm')} />}
        </Field>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={isSubmitting}
          disabled={
            !passwordRules(pw)
              .slice(0, 3)
              .every((r) => r.ok)
          }
        >
          Set new password
        </Button>
      </form>
    </AuthCard>
  )
}
