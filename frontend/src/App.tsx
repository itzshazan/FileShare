import { lazy, useEffect, type ComponentType } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { GuestOnly, RequireAuth } from '@/auth/Guards'
import { useAuth } from '@/auth/AuthContext'
import { finishIntro } from '@/lib/intro'
import { ScrollTrigger } from '@/lib/gsap'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AppLayout } from '@/layouts/AppLayout'
import { HomePage } from '@/pages/public/HomePage'
import { HowItWorksPage } from '@/pages/public/HowItWorksPage'
import { PrivacyPage, TermsPage } from '@/pages/public/LegalPages'
import { NotFoundPage } from '@/pages/public/NotFoundPage'
import { AuthCallbackPage, ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from '@/pages/auth/AuthPages'
// App pages are code-split so public visitors don't download them.
const lazyPage = <K extends string>(loader: () => Promise<Record<K, ComponentType<any>>>, name: K) =>
  lazy(() => loader().then((m) => ({ default: m[name] })))
const DashboardPage = lazyPage(() => import('@/pages/app/DashboardPage'), 'DashboardPage')
const FilesPage = lazyPage(() => import('@/pages/app/FilesPage'), 'FilesPage')
const FileDetailsPage = lazyPage(() => import('@/pages/app/FileDetailsPage'), 'FileDetailsPage')
const UploadPage = lazyPage(() => import('@/pages/app/UploadPage'), 'UploadPage')
const ActivityPage = lazyPage(() => import('@/pages/app/ActivityPage'), 'ActivityPage')
const NotificationsPage = lazyPage(() => import('@/pages/app/NotificationsPage'), 'NotificationsPage')
const SettingsPage = lazyPage(() => import('@/pages/app/SettingsPage'), 'SettingsPage')
const HelpPage = lazyPage(() => import('@/pages/app/HelpPage'), 'HelpPage')

/** Scroll to top on page change; scroll to the anchor when the URL has a hash. */
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
      return
    }
    // Homepage chapters share one sticky viewport. The story handles their scroll positions.
    if (pathname === '/') return
    let tries = 0
    let cancelled = false
    const id = window.setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el || ++tries > 20) {
        window.clearInterval(id)
        if (!el) return
        void document.fonts.ready.then(() => {
          if (cancelled) return
          el.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          })
        })
      }
    }, 50)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [pathname, hash])

  // Scroll-linked animations measure the page: re-measure after each route change and once web fonts have loaded.
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh())
    return () => cancelAnimationFrame(id)
  }, [pathname])
  useEffect(() => {
    void document.fonts?.ready.then(() => ScrollTrigger.refresh())
  }, [])
  return null
}

/** Ends the opening animation once the first screen is ready (signed-in state known, so no loader flashes). */
function IntroGate() {
  const { status } = useAuth()
  useEffect(() => {
    if (status !== 'loading') finishIntro()
  }, [status])
  useEffect(() => {
    // A sleeping backend can keep the sign-in check pending: never hold the intro for it.
    const id = window.setTimeout(finishIntro, 1500)
    return () => window.clearTimeout(id)
  }, [])
  return null
}

export default function App() {
  return (
    <>
      <IntroGate />
      <ScrollManager />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="how-it-works" element={<HowItWorksPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route
          element={
            <GuestOnly>
              <AuthLayout />
            </GuestOnly>
          }
        >
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
        </Route>

        {/* Google sign-in lands here with a token in the URL fragment (not behind GuestOnly: it must honour ?next=) */}
        <Route element={<AuthLayout />}>
          <Route path="auth/callback" element={<AuthCallbackPage />} />
        </Route>

        <Route
          path="app"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="files" element={<Navigate to="mine" replace />} />
          <Route path="files/mine" element={<FilesPage tab="mine" />} />
          <Route path="files/shared-with-me" element={<FilesPage tab="shared-with-me" />} />
          <Route path="files/shared-by-me" element={<FilesPage tab="shared-by-me" />} />
          <Route path="files/:fileId/:tab?" element={<FileDetailsPage />} />
          <Route path="upload" element={<UploadPage />} />
          <Route path="activity/:tab?" element={<ActivityPage />} />
          <Route path="notifications/:tab?" element={<NotificationsPage />} />
          <Route path="settings/:tab?" element={<SettingsPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
        </Route>
      </Routes>
    </>
  )
}
