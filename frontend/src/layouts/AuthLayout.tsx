import { Link, Outlet, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { LogoMark } from '@/components/ui/Logo'
import { useForceLight } from '@/hooks/useTheme'
import { AuthStory } from '@/pages/auth/AuthStory'
import './auth.css'

export function AuthLayout() {
  useForceLight()
  const pathname = useLocation().pathname.replace(/\/+$/, '').toLowerCase()
  const simple = pathname === '/login' || pathname === '/register'
  return (
    <div className={simple ? 'auth-page auth-simple' : 'auth-page'}>
      {!simple && (
        <header className="auth-header">
          <Link to="/" className="auth-logo" aria-label="SecureShare home" data-intro-logo>
            <LogoMark /> SecureShare
          </Link>
          <nav aria-label="Account">
            <Link to="/" className="auth-back">
              <ArrowLeft size={18} /> Home
            </Link>
            <Link to="/register" className="auth-switch">
              Sign up <ArrowUpRight size={18} />
            </Link>
          </nav>
        </header>
      )}
      <div className="auth-entry">
        <main id="main">
          <Outlet />
        </main>
        {!simple && (
          <footer>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
          </footer>
        )}
      </div>
      <AuthStory key={pathname} route={pathname} />
    </div>
  )
}
