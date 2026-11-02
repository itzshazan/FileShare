import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useInView } from '@/hooks'
import { LinkButton } from '@/components/ui/Button'

export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const { ref, inView } = useInView<HTMLDivElement>()
  return (
    <div
      ref={ref}
      className={cn('transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.7,.2,1)]', inView ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0', className)}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
  className,
  action,
}: {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  align?: 'center' | 'left'
  className?: string
  action?: ReactNode
}) {
  return (
    <Reveal className={cn(align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl', className)}>
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <h2 className="display text-[38px] sm:text-[50px]">{title}</h2>
      {description && <p className="mt-5 text-[18px] leading-relaxed text-ink-soft sm:text-[19px]">{description}</p>}
      {action && <div className={cn('mt-8', align === 'center' && 'flex justify-center')}>{action}</div>}
    </Reveal>
  )
}

export function PageHero({ eyebrow, title, description, children, className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={cn('relative overflow-hidden border-b border-line bg-cream', className)}>
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" aria-hidden />
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[600px] -translate-x-1/2 rounded-full bg-apricot/25 blur-[120px]" aria-hidden />
      <div className="container-x relative py-20 text-center sm:py-24">
        {eyebrow && <p className="eyebrow mb-5 animate-fade-up">{eyebrow}</p>}
        <h1 className="display mx-auto max-w-4xl animate-fade-up text-[44px] sm:text-[64px]">{title}</h1>
        {description && <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-[18px] leading-relaxed text-ink-soft [animation-delay:80ms] sm:text-[20px]">{description}</p>}
        {children && <div className="mt-9 animate-fade-up [animation-delay:160ms]">{children}</div>}
      </div>
    </section>
  )
}

export function CtaBand({
  title = 'Start sharing securely in under a minute.',
  description = 'Create a free account, upload a file and watch it get encrypted, wrapped and verified.',
  primary = { label: 'Create your account', to: '/register' },
  secondary = { label: 'Contact us', to: '/contact' },
}: {
  title?: ReactNode
  description?: ReactNode
  primary?: { label: string; to: string }
  secondary?: { label: string; to: string } | null
}) {
  return (
    <section className="container-x py-20 sm:py-28">
      <Reveal>
        <div className="relative overflow-hidden rounded-[32px] bg-[#1d1e1c] px-6 py-16 text-center text-white sm:px-16 sm:py-20">
          <div className="pointer-events-none absolute -left-24 -top-24 size-[380px] rounded-full bg-brand/45 blur-[110px]" aria-hidden />
          <div className="pointer-events-none absolute -bottom-32 -right-16 size-[380px] rounded-full bg-coral/30 blur-[120px]" aria-hidden />
          <div className="bg-grid pointer-events-none absolute inset-0 opacity-[0.06] [--line:white]" aria-hidden />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="display text-[38px] text-white sm:text-[56px]">{title}</h2>
            <p className="mt-5 text-[18px] text-white/70">{description}</p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <LinkButton to={primary.to} size="lg" iconRight={<ArrowRight className="size-[18px]" />}>
                {primary.label}
              </LinkButton>
              {secondary && (
                <LinkButton to={secondary.to} size="lg" variant="secondary" className="!border-white/20 !bg-white/5 !text-white hover:!bg-white/10">
                  {secondary.label}
                </LinkButton>
              )}
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
