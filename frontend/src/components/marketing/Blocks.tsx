import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Briefcase, Check, FileText, Fingerprint, GraduationCap, KeyRound, Lock, Mail, School, ShieldCheck, Upload, Share2, Download, Wifi } from 'lucide-react'
import { cn } from '@/lib/cn'
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap'
import { useScrollStagger, withMotion } from '@/lib/motion'
import { CountUp } from '@/components/ui/CountUp'
import { TEAM } from '@/lib/constants'
import { avatarTint } from '@/components/ui/Misc'
import { GithubIcon, LinkedinIcon } from '@/components/ui/Logo'
import { Reveal } from './Section'

/* ------------------------------------------------------------------ trust strip */

const TRUST = [
  { icon: Lock, title: 'DES-CBC', text: 'encryption', anchor: 'encryption' },
  { icon: KeyRound, title: 'RSA-2048', text: 'key protection', anchor: 'key-protection' },
  { icon: Fingerprint, title: 'HMAC-SHA-256', text: 'integrity', anchor: 'integrity' },
  { icon: ShieldCheck, title: 'Argon2id', text: 'passwords', anchor: 'passwords' },
  { icon: Wifi, title: 'TLS', text: 'everywhere', anchor: 'transport' },
]

export function TrustStrip() {
  const ref = useRef<HTMLElement>(null)
  useScrollStagger(ref, 'li', { y: 22, stagger: 0.08, start: 'top 92%' })
  return (
    <section ref={ref} className="border-y border-line bg-bg">
      <div className="container-x py-10">
        <p className="mb-6 text-center text-[14px] font-medium text-muted">Built on proven, openly documented cryptography</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {TRUST.map((t, i) => (
            <li key={t.title} className={cn(i === 4 && 'col-span-2 sm:col-span-1')}>
              <Link
                to={`/how-it-works#${t.anchor}`}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 transition-all hover:-translate-y-0.5 hover:border-ink/20 hover:shadow-card"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                  <t.icon className="size-[18px]" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[15px] font-semibold">{t.title}</span>
                  <span className="text-[13px] text-muted">{t.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ steps */

const STEPS = [
  { icon: Upload, title: 'Upload', text: 'Drop a file up to 25 MB. It travels over TLS and is fingerprinted with SHA-256.', tag: 'TLS · SHA-256' },
  { icon: Lock, title: 'Encrypt', text: 'A random DES key and IV encrypt it in CBC mode; RSA-2048 wraps the key.', tag: 'DES-CBC · RSA-OAEP' },
  { icon: Share2, title: 'Share', text: 'Pick a registered user, choose View or Download, and set an optional expiry.', tag: 'Permissions · Expiry' },
  { icon: Download, title: 'Verify & download', text: 'The HMAC is checked first. Only an untouched file is decrypted and sent.', tag: 'HMAC-SHA-256' },
]

export function StepsSection() {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () =>
      withMotion(ref.current, () => {
        // the dashed line is "drawn" left to right as the section scrolls through the viewport
        gsap.from('[data-line]', { scaleX: 0, transformOrigin: 'left center', ease: 'none', scrollTrigger: { trigger: ref.current, start: 'top 80%', end: 'bottom 60%', scrub: 0.6 } })
        gsap.from('[data-step-icon]', { scale: 0.5, rotation: -15, opacity: 0, stagger: 0.15, ease: 'back.out(2)', duration: 0.7, clearProps: 'transform,opacity', scrollTrigger: { trigger: ref.current, start: 'top 80%', once: true } })
      }),
    { scope: ref },
  )
  return (
    <div ref={ref} className="relative grid gap-5 md:grid-cols-2 lg:grid-cols-4">
      <div data-line className="pointer-events-none absolute left-8 right-8 top-[52px] hidden h-px border-t border-dashed border-ink/20 lg:block" aria-hidden />
      {STEPS.map((s, i) => (
        <Reveal key={s.title} delay={i * 90}>
          <div className="relative h-full rounded-[24px] border border-line bg-surface p-6 transition-shadow hover:shadow-lift">
            <div className="flex items-center justify-between">
              <span data-step-icon className="relative flex size-14 items-center justify-center rounded-2xl bg-ink text-white">
                <s.icon className="size-6" />
              </span>
              <span className="display text-[56px] leading-none text-ink/[0.08]">0{i + 1}</span>
            </div>
            <h3 className="mt-6 text-[20px] font-semibold">{s.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{s.text}</p>
            <span className="mt-5 inline-block rounded-full bg-cream px-3 py-1 font-mono text-[11.5px] text-ink-soft">{s.tag}</span>
          </div>
        </Reveal>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ security model */

export function SecurityModelSplit() {
  const ref = useRef<HTMLDivElement>(null)
  useScrollStagger(ref, 'li', { y: 18, stagger: 0.12, delay: 0.35, start: 'top 75%' })
  const attacker = [
    { label: 'Ciphertext in storage', value: 'e39a410fb7c25d8813fe6a902cd471be075fa9e03b84c61d…' },
    { label: 'Wrapped file key', value: 'MIIBCgKCAQEAu9c3…RSA-OAEP(256 B)…Qw7hIDAQAB' },
    { label: 'Password hash', value: '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHQ$Rdesc…' },
  ]
  const files = [
    { n: 'project-report.pdf', s: '2.4 MB' },
    { n: 'meeting-notes.docx', s: '40 KB' },
    { n: 'budget-2026.xlsx', s: '81 KB' },
  ]
  return (
    <div ref={ref} className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <Reveal from="left">
        <div className="relative h-full overflow-hidden rounded-[28px] bg-[#1d1e1c] p-8 text-white sm:p-10">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-danger/30 blur-[90px]" aria-hidden />
          <p className="relative text-[13px] font-semibold uppercase tracking-[0.08em] text-coral">What an attacker sees</p>
          <h3 className="display relative mt-3 text-[32px] text-white">Noise. Nothing useful.</h3>
          <p className="relative mt-2 text-[15px] text-white/60">Even with a full copy of the database and the storage bucket.</p>
          <ul className="relative mt-8 space-y-3">
            {attacker.map((a) => (
              <li key={a.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-white/45">{a.label}</p>
                <p className="mt-1.5 truncate font-mono text-[13px] text-white/75">{a.value}</p>
              </li>
            ))}
          </ul>
        </div>
      </Reveal>
      <Reveal from="right" delay={100}>
        <div className="relative h-full overflow-hidden rounded-[28px] border border-line bg-cream p-8 sm:p-10">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-apricot/40 blur-[90px]" aria-hidden />
          <p className="relative text-[13px] font-semibold uppercase tracking-[0.08em] text-brand">What you see</p>
          <h3 className="display relative mt-3 text-[32px]">Your files, exactly as you left them.</h3>
          <p className="relative mt-2 text-[15px] text-ink-soft">Verified byte-for-byte against their SHA-256 fingerprint.</p>
          <ul className="relative mt-8 space-y-3">
            {files.map((f) => (
              <li key={f.n} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
                <span className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <FileText className="size-[18px]" />
                </span>
                <span className="flex-1 text-[15px] font-semibold">{f.n}</span>
                <span className="text-[13px] text-muted">{f.s}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11.5px] font-semibold text-success">
                  <Check className="size-3" strokeWidth={3} /> Verified
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Reveal>
    </div>
  )
}

/* ------------------------------------------------------------------ use cases */

const USE_CASES = [
  { icon: GraduationCap, title: 'Students', text: 'Share project files and reports with teammates without leaving copies on random drives.', tags: ['Group projects', 'Lab reports', 'Code archives'], tint: 'from-apricot/50' },
  { icon: School, title: 'Faculty', text: 'Distribute question papers and confidential material with expiry and a full download log.', tags: ['Exam papers', 'Marks sheets', 'Research drafts'], tint: 'from-coral/40' },
  { icon: Briefcase, title: 'Small teams', text: 'Exchange contracts and documents with clear permissions you can revoke at any moment.', tags: ['Contracts', 'Invoices', 'Design files'], tint: 'from-brand/25' },
]

export function UseCases() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {USE_CASES.map((u, i) => (
        <Reveal key={u.title} delay={i * 90}>
          <div className="group relative h-full overflow-hidden rounded-[24px] border border-line bg-surface p-7 transition-all hover:-translate-y-0.5 hover:shadow-lift">
            <div className={cn('pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-gradient-to-br to-transparent blur-2xl transition-opacity group-hover:opacity-100', u.tint)} aria-hidden />
            <span className="relative flex size-12 items-center justify-center rounded-2xl bg-cream text-ink">
              <u.icon className="size-6" />
            </span>
            <h3 className="display relative mt-6 text-[28px]">{u.title}</h3>
            <p className="relative mt-2 text-[15.5px] leading-relaxed text-ink-soft">{u.text}</p>
            <ul className="relative mt-6 flex flex-wrap gap-2">
              {u.tags.map((t) => (
                <li key={t} className="rounded-full border border-line px-3 py-1 text-[13px] text-ink-soft">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ stats band */

export function StatsBand() {
  const stats = [
    { v: '2048', u: '-bit', l: 'RSA key protecting every file key' },
    { v: '256', u: '-bit', l: 'HMAC tag checked before decryption' },
    { v: '5', u: ' tries', l: 'before a 15-minute account lockout' },
    { v: '30', u: ' min', l: 'session lifetime, then sign in again' },
  ]
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[28px] border border-line bg-line lg:grid-cols-4">
      {stats.map((s, i) => (
        <Reveal key={s.l} delay={i * 70} className="bg-surface p-7 sm:p-9">
          <p className="display text-[48px] text-ink sm:text-[64px]">
            <CountUp value={Number(s.v)} onScroll />
            <span className="text-[24px] text-brand sm:text-[30px]">{s.u}</span>
          </p>
          <p className="mt-2 text-[14.5px] text-ink-soft">{s.l}</p>
        </Reveal>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ tech strip */

const TECH = [
  { name: 'React', href: 'https://react.dev' },
  { name: 'TypeScript', href: 'https://www.typescriptlang.org' },
  { name: 'FastAPI', href: 'https://fastapi.tiangolo.com' },
  { name: 'Python', href: 'https://www.python.org' },
  { name: 'Supabase', href: 'https://supabase.com' },
  { name: 'PostgreSQL', href: 'https://www.postgresql.org' },
  { name: 'Tailwind CSS', href: 'https://tailwindcss.com' },
  { name: 'Vite', href: 'https://vite.dev' },
]

export function TechStrip() {
  const wrap = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)

  useGSAP(
    () =>
      withMotion(wrap.current, () => {
        const drift = gsap.to(track.current, { xPercent: -50, ease: 'none', duration: 38, repeat: -1 })
        // scrolling the page nudges the marquee faster, then it settles back to its normal speed
        const trigger = ScrollTrigger.create({
          onUpdate: (self) => {
            const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 350, 5)
            gsap.to(drift, { timeScale: boost, duration: 0.2, overwrite: true, onComplete: () => void gsap.to(drift, { timeScale: 1, duration: 1.4 }) })
          },
        })
        const slow = () => gsap.to(drift, { timeScale: 0.12, duration: 0.5, overwrite: true })
        const normal = () => gsap.to(drift, { timeScale: 1, duration: 0.8, overwrite: true })
        const el = wrap.current!
        el.addEventListener('pointerenter', slow)
        el.addEventListener('pointerleave', normal)
        return () => {
          trigger.kill()
          el.removeEventListener('pointerenter', slow)
          el.removeEventListener('pointerleave', normal)
        }
      }),
    { scope: wrap },
  )

  const row = TECH.map((t) => (
    <a
      key={t.name}
      href={t.href}
      target="_blank"
      rel="noopener noreferrer"
      className="mx-3 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-[16px] font-semibold text-ink-soft transition-colors hover:border-ink/25 hover:text-ink"
    >
      <span className="size-2 rounded-full bg-brand" aria-hidden />
      {t.name}
    </a>
  ))
  return (
    <div ref={wrap} className="relative overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <div ref={track} className="flex w-max">
        <div className="flex">{row}</div>
        <div className="flex" aria-hidden>
          {row}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ team */

export function TeamGrid({ detailed }: { detailed?: boolean }) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {TEAM.map((m, i) => (
        <Reveal key={m.name} delay={i * 90}>
          <article className="group h-full overflow-hidden rounded-[24px] border border-line bg-surface transition-all hover:-translate-y-0.5 hover:shadow-lift">
            <div className="relative flex h-44 items-end justify-center overflow-hidden bg-cream">
              <div className="bg-grid absolute inset-0 opacity-60" aria-hidden />
              <div className={cn('absolute -bottom-20 size-56 rounded-full opacity-25 blur-2xl', avatarTint(m.name))} aria-hidden />
              {m.portrait ? (
                <img src={m.portrait} alt={m.name} loading="lazy" className="relative mb-4 size-36 rounded-full object-cover object-top ring-[5px] ring-surface" />
              ) : (
                <span className={cn('relative mb-4 flex size-36 items-center justify-center rounded-full text-[35px] font-semibold text-white ring-[5px] ring-surface', avatarTint(m.name))}>
                  {m.initials}
                </span>
              )}
            </div>
            <div className="px-6 pb-6 pt-10 text-center">
              <h3 className="display text-[26px]">{m.name}</h3>
              <p className="mt-1 text-[15px] font-semibold text-brand">{m.role}</p>
              {detailed && (
                <>
                  <p className="mt-1 font-mono text-[12.5px] text-muted">{m.roll}</p>
                  <p className="mt-3 text-[14.5px] text-ink-soft">{m.focus}</p>
                  <div className="mt-5 flex justify-center gap-2">
                    {[
                      { href: m.github, label: `${m.name} on GitHub`, icon: <GithubIcon className="size-[18px]" /> },
                      { href: m.linkedin, label: `${m.name} on LinkedIn`, icon: <LinkedinIcon className="size-[18px]" /> },
                      { href: `mailto:${m.email}`, label: `Email ${m.name}`, icon: <Mail className="size-[18px]" /> },
                    ].map((s) => (
                      <a
                        key={s.label}
                        href={s.href}
                        target={s.href.startsWith('mailto:') ? undefined : '_blank'}
                        rel="noopener noreferrer"
                        aria-label={s.label}
                        className="flex size-10 items-center justify-center rounded-full border border-line text-ink-soft transition-colors hover:border-ink hover:bg-ink hover:text-white"
                      >
                        {s.icon}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>
          </article>
        </Reveal>
      ))}
    </div>
  )
}

export function ArrowLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  const external = /^https?:/.test(to)
  const cls = cn('group inline-flex items-center gap-1.5 text-[15.5px] font-semibold text-ink hover:text-brand', className)
  return external ? (
    <a href={to} target="_blank" rel="noopener noreferrer" className={cls}>
      {children} <ArrowUpRight className="size-4" />
    </a>
  ) : (
    <Link to={to} className={cls}>
      {children} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
    </Link>
  )
}
