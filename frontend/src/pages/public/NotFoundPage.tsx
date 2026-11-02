import { ArrowLeft, LayoutDashboard, LifeBuoy } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { useDocumentTitle } from '@/hooks'
import { LinkButton } from '@/components/ui/Button'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  const { status } = useAuth()
  return (
    <section className="relative overflow-hidden bg-cream">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_60%)]" aria-hidden />
      <div className="container-x relative flex min-h-[70vh] flex-col items-center justify-center py-24 text-center">
        <div className="relative" aria-hidden>
          <p className="display select-none text-[160px] leading-none text-ink/[0.07] sm:text-[220px]">404</p>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="rotate-[-6deg] rounded-2xl border border-line bg-surface px-5 py-3 font-mono text-[14px] shadow-lift">
              <span className="text-danger">HMAC mismatch:</span> page not found
            </div>
          </div>
        </div>
        <h1 className="display mt-6 text-[44px] sm:text-[56px]">Page not found</h1>
        <p className="mt-3 max-w-md text-[18px] text-ink-soft">The page you’re looking for doesn’t exist, or it was moved.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <LinkButton to="/" icon={<ArrowLeft className="size-4" />}>
            Go home
          </LinkButton>
          {status === 'authenticated' && (
            <LinkButton to="/app/dashboard" variant="dark" icon={<LayoutDashboard className="size-4" />}>
              Go to dashboard
            </LinkButton>
          )}
          <LinkButton to="/contact" variant="secondary" icon={<LifeBuoy className="size-4" />}>
            Contact support
          </LinkButton>
        </div>
      </div>
    </section>
  )
}
