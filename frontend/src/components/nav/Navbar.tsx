import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowRight, Menu, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useAuth } from '@/auth/AuthContext'
import { useScrolled } from '@/hooks'
import { Logo } from '@/components/ui/Logo'
import { LinkButton } from '@/components/ui/Button'

export function Navbar() {
  const { status } = useAuth()
  const scrolled = useScrolled()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const authed = status === 'authenticated'

  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <header
      className={cn(
        'sticky top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300',
        scrolled ? 'border-b border-line bg-bg/85 backdrop-blur-xl' : 'border-b border-transparent bg-bg',
      )}
    >
      <nav className="container-x flex h-[72px] items-center justify-between gap-6" aria-label="Main">
        <Logo to="/" intro />

        <div className="hidden items-center gap-2 md:flex">
          {authed ? (
            <LinkButton to="/app/dashboard" iconRight={<ArrowRight className="size-4" />}>
              Go to dashboard
            </LinkButton>
          ) : (
            <>
              <LinkButton to="/login" variant="ghost">
                Log in
              </LinkButton>
              <LinkButton to="/register">Get started</LinkButton>
            </>
          )}
        </div>

        <button
          type="button"
          className="flex size-10 items-center justify-center rounded-full hover:bg-ink/5 md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="mobile-drawer"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </nav>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 top-[72px] z-40 md:hidden', open ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!open}>
        <div className={cn('absolute inset-0 bg-night/30 transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
        <div
          id="mobile-drawer"
          className={cn(
            'absolute inset-x-0 top-0 border-b border-line bg-bg px-5 pb-8 pt-4 shadow-lift transition-transform duration-300',
            open ? 'translate-y-0' : '-translate-y-[110%]',
          )}
        >
          <div className="grid gap-3">
            {authed ? (
              <LinkButton to="/app/dashboard" size="lg">
                Go to dashboard
              </LinkButton>
            ) : (
              <>
                <LinkButton to="/register" size="lg">
                  Get started
                </LinkButton>
                <LinkButton to="/login" variant="secondary" size="lg">
                  Log in
                </LinkButton>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
