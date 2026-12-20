import { useRef, type ReactNode, type RefObject } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { gsap, useGSAP } from '@/lib/gsap'
import { withMotion } from '@/lib/motion'
import { LinkButton } from '@/components/ui/Button'

type RevealFrom = 'up' | 'left' | 'right' | 'scale' | 'none'

const FROM: Record<RevealFrom, gsap.TweenVars> = {
  up: { y: 32 },
  left: { x: -56 },
  right: { x: 56 },
  scale: { scale: 0.94, y: 18 },
  none: {},
}

/** Fades/slides its children in once, when they scroll into view. */
export function Reveal({ children, className, delay = 0, from = 'up' }: { children: ReactNode; className?: string; delay?: number; from?: RevealFrom }) {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () =>
      withMotion(ref.current, () => {
        gsap.from(ref.current, {
          opacity: 0,
          ...FROM[from],
          duration: 0.9,
          delay: delay / 1000,
          clearProps: 'transform,opacity', // leave no inline styles behind (hover transforms etc. keep working)
          scrollTrigger: { trigger: ref.current, start: 'top 90%', once: true },
        })
      }),
    { scope: ref },
  )

  return (
    <div ref={ref} className={className}>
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

/** Sequenced entrance for a hero block. Children opt in with data-hero="eyebrow|title|lead|cta". */
function useHeroIntro(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () =>
      withMotion(scope.current, () => {
        const tl = gsap.timeline({ defaults: { duration: 0.85 } })
        const add = (key: string, from: gsap.TweenVars, at: string | number) => {
          const el = scope.current?.querySelector(`[data-hero="${key}"]`)
          if (el) tl.from(el, { opacity: 0, ...from, clearProps: 'transform,opacity' }, at)
        }
        add('eyebrow', { y: 16 }, 0)
        add('title', { y: 34 }, 0.1)
        add('lead', { y: 22 }, 0.3)
        add('cta', { y: 18 }, 0.45)

        // the soft glow drifts slower than the page: parallax
        const blob = scope.current?.querySelector('[data-parallax]')
        if (blob) {
          gsap.to(blob, { yPercent: 28, ease: 'none', scrollTrigger: { trigger: scope.current, start: 'top top', end: 'bottom top', scrub: true } })
        }
      }),
    { scope },
  )
}

export function PageHero({ eyebrow, title, description, children, className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; children?: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null)
  useHeroIntro(ref)
  return (
    <section ref={ref} className={cn('relative overflow-hidden border-b border-line bg-cream', className)}>
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" aria-hidden />
      <div data-parallax className="pointer-events-none absolute -top-40 left-1/2 size-[600px] -translate-x-1/2 rounded-full bg-apricot/25 blur-[120px]" aria-hidden />
      <div className="container-x relative py-20 text-center sm:py-24">
        {eyebrow && (
          <p data-hero="eyebrow" className="eyebrow mb-5">
            {eyebrow}
          </p>
        )}
        <h1 data-hero="title" className="display mx-auto max-w-4xl text-[44px] sm:text-[64px]">
          {title}
        </h1>
        {description && (
          <p data-hero="lead" className="mx-auto mt-6 max-w-2xl text-[18px] leading-relaxed text-ink-soft sm:text-[20px]">
            {description}
          </p>
        )}
        {children && (
          <div data-hero="cta" className="mt-9">
            {children}
          </div>
        )}
      </div>
    </section>
  )
}

export function CtaBand({
  title = 'Start sharing securely in under a minute.',
  description = 'Create a free account, upload a file and watch it get encrypted, wrapped and verified.',
  primary = { label: 'Create your account', to: '/register' },
  secondary = { label: 'How it works', to: '/how-it-works' },
}: {
  title?: ReactNode
  description?: ReactNode
  primary?: { label: string; to: string }
  secondary?: { label: string; to: string } | null
}) {
  const band = useRef<HTMLDivElement>(null)

  // the two glows drift in opposite directions as the band scrolls past
  useGSAP(
    () =>
      withMotion(band.current, () => {
        const trigger = { trigger: band.current, start: 'top bottom', end: 'bottom top', scrub: true }
        gsap.fromTo('[data-blob="a"]', { yPercent: -25, xPercent: -10 }, { yPercent: 25, xPercent: 10, ease: 'none', scrollTrigger: trigger })
        gsap.fromTo('[data-blob="b"]', { yPercent: 25, xPercent: 10 }, { yPercent: -25, xPercent: -10, ease: 'none', scrollTrigger: trigger })
      }),
    { scope: band },
  )

  return (
    <section className="container-x py-20 sm:py-28">
      <Reveal from="scale">
        <div ref={band} className="relative overflow-hidden rounded-[32px] bg-[#1d1e1c] px-6 py-16 text-center text-white sm:px-16 sm:py-20">
          <div data-blob="a" className="pointer-events-none absolute -left-24 -top-24 size-[380px] rounded-full bg-brand/45 blur-[110px]" aria-hidden />
          <div data-blob="b" className="pointer-events-none absolute -bottom-32 -right-16 size-[380px] rounded-full bg-coral/30 blur-[120px]" aria-hidden />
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
