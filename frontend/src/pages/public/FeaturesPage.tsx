import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Clock, History, KeyRound, Lock, Minus, ShieldCheck, UserCheck, Users, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useDocumentTitle } from '@/hooks'
import { LinkButton } from '@/components/ui/Button'
import { CtaBand, PageHero, Reveal } from '@/components/marketing/Section'

const SECTIONS = [
  { id: 'encryption', label: 'Encryption' },
  { id: 'sharing', label: 'Sharing' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'expiry', label: 'Expiry' },
  { id: 'audit', label: 'Audit' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'upgradeable', label: 'Upgradeable' },
]

function SpecWindow({ title, rows, footer }: { title: string; rows: [string, ReactNode][]; footer?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[22px] border border-line bg-surface shadow-lift">
      <div className="flex items-center gap-2 border-b border-line bg-cream px-4 py-3">
        <span className="size-2.5 rounded-full bg-ink/15" />
        <span className="size-2.5 rounded-full bg-ink/15" />
        <span className="size-2.5 rounded-full bg-ink/15" />
        <span className="ml-2 text-[13px] font-medium text-muted">{title}</span>
      </div>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <dt className="text-[14px] text-muted">{k}</dt>
            <dd className="text-right font-mono text-[13px] font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="border-t border-line bg-cream/60 px-5 py-3.5">{footer}</div>}
    </div>
  )
}

const Ok = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 font-sans text-[13px] font-semibold text-success">
    <Check className="size-4" strokeWidth={3} /> {children}
  </span>
)

const VISUALS: Record<string, ReactNode> = {
  encryption: (
    <SpecWindow
      title="Encryption details · report.pdf"
      rows={[
        ['Cipher', 'DES-CBC'],
        ['Key', '56-bit · random per file'],
        ['IV', '8 B · random per file'],
        ['Padding', 'PKCS#7'],
        ['Stored', 'ciphertext only'],
      ]}
      footer={<Ok>Plaintext never written to disk</Ok>}
    />
  ),
  sharing: (
    <div className="space-y-3 rounded-[22px] border border-line bg-surface p-5 shadow-lift">
      <p className="text-[14px] font-semibold">Share report.pdf</p>
      <div className="rounded-xl border border-line-strong px-3.5 py-2.5 text-[14px] text-muted">shivam.ojha@secureshare.dev</div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border-2 border-brand bg-brand-soft px-3.5 py-2.5 text-[14px] font-semibold text-brand">Can download</div>
        <div className="rounded-xl border border-line-strong px-3.5 py-2.5 text-[14px] text-ink-soft">View only</div>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-cream px-3.5 py-2.5 text-[13px] text-ink-soft">
        <UserCheck className="size-4 text-success" /> Only the owner can share or re-share
      </div>
    </div>
  ),
  integrity: (
    <SpecWindow
      title="Download check · report.pdf"
      rows={[
        ['Scheme', 'Encrypt-then-MAC'],
        ['MAC', 'HMAC-SHA-256 over IV ‖ C'],
        ['Fingerprint', 'SHA-256 of plaintext'],
        ['Order', 'verify → decrypt → compare'],
      ]}
      footer={<Ok>Tampered files are rejected before decryption</Ok>}
    />
  ),
  expiry: (
    <div className="rounded-[22px] border border-line bg-surface p-5 shadow-lift">
      <p className="text-[14px] font-semibold">Access expires</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {['Never', '1 hour', '1 day', '7 days', '30 days', 'Custom'].map((o) => (
          <span key={o} className={cn('rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium', o === '7 days' ? 'border-ink bg-ink text-white' : 'border-line-strong text-ink-soft')}>
            {o}
          </span>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between rounded-2xl bg-cream p-3.5">
        <span className="flex items-center gap-2 text-[14px]">
          <Clock className="size-4 text-brand" /> Expires 3 Nov, 10:00
        </span>
        <span className="rounded-full bg-danger px-3 py-1 text-[12.5px] font-semibold text-white">Revoke</span>
      </div>
    </div>
  ),
  audit: (
    <div className="overflow-hidden rounded-[22px] border border-line bg-surface shadow-lift">
      {[
        ['LOGIN_SUCCESS', 'Chrome on Windows', true],
        ['FILE_UPLOAD', 'report.pdf', true],
        ['ACCESS_DENIED', 'View-only permission', false],
        ['INTEGRITY_FAILURE', 'HMAC mismatch', false],
        ['FILE_DOWNLOAD', 'HMAC verified', true],
      ].map(([a, d, ok]) => (
        <div key={a as string} className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-0">
          <span className={cn('rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-semibold', ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>{a}</span>
          <span className="truncate text-[13px] text-muted">{d}</span>
        </div>
      ))}
    </div>
  ),
  accounts: (
    <SpecWindow
      title="Account security"
      rows={[
        ['Password hash', 'Argon2id'],
        ['Parameters', 'm=64 MiB · t=3 · p=4'],
        ['Lockout', '5 failures → 15 min'],
        ['Session', 'JWT · 30 minutes'],
      ]}
      footer={<Ok>Changing your password signs out every session</Ok>}
    />
  ),
  upgradeable: (
    <div className="rounded-[22px] bg-[#1d1e1c] p-6 font-mono text-[13px] leading-relaxed text-white/70 shadow-lift">
      <p className="text-white/40"># app/crypto/suites.py</p>
      <p>
        <span className="text-coral">SUITES</span> = {'{'}
      </p>
      <p className="pl-4">
        <span className="text-[#7ee29a]">"DES-CBC-HMAC-SHA256"</span>: DesCbcHmac(),
      </p>
      <p className="pl-4">
        <span className="text-[#7ee29a]">"AES-256-GCM"</span>: Aes256Gcm(),
      </p>
      <p>{'}'}</p>
      <p className="mt-3 text-white/40"># new uploads use the active suite</p>
      <p>
        ACTIVE = <span className="rounded bg-brand/25 px-1 text-apricot">"DES-CBC-HMAC-SHA256"</span>
      </p>
    </div>
  ),
}

const DETAILS: { id: string; icon: typeof Lock; title: string; text: string; points: string[]; cta?: { label: string; to: string } }[] = [
  {
    id: 'encryption',
    icon: Lock,
    title: 'Every file, encrypted at rest',
    text: 'Files are encrypted on the server before they are stored. A brand-new key and IV are generated for every upload, so two identical files never produce the same ciphertext.',
    points: ['DES in CBC mode', 'New random key + IV per file', 'PKCS#7 padding', 'Plaintext is never stored'],
    cta: { label: 'How encryption works', to: '/how-it-works?tab=upload' },
  },
  {
    id: 'sharing',
    icon: Users,
    title: 'Sharing you stay in control of',
    text: 'Share a file with any registered user by email. Decide whether they can only view it or also download it, and change your mind at any time.',
    points: ['Registered users only', 'View or Download permission', 'Only the owner can share', 'Recipients can remove shares from their list'],
  },
  {
    id: 'integrity',
    icon: ShieldCheck,
    title: 'Tampering is caught, not served',
    text: 'SecureShare uses encrypt-then-MAC. The HMAC is checked before a single byte is decrypted, and the SHA-256 fingerprint is compared afterwards.',
    points: ['HMAC-SHA-256 over IV ‖ ciphertext', 'SHA-256 fingerprint per file', 'Modified files are rejected and logged', 'Owner is notified immediately'],
    cta: { label: 'See the integrity check', to: '/how-it-works?tab=integrity' },
  },
  {
    id: 'expiry',
    icon: Clock,
    title: 'Access that ends on time',
    text: 'Give someone access for an hour, a week or forever. Expired shares stop working automatically, and you can revoke any share instantly.',
    points: ['Optional expiry date and time', 'Instant revocation', 'Re-activate with a new expiry', 'Expired attempts are logged'],
  },
  {
    id: 'audit',
    icon: History,
    title: 'A complete audit trail',
    text: 'More than thirteen event types cover sign-ins, file actions and security alerts. Filter them, expand the details and export to CSV.',
    points: ['Sign-ins, uploads, downloads, shares', 'Alerts for failed logins and denied access', 'Integrity-failure alerts', 'IP address and device for every event'],
  },
  {
    id: 'accounts',
    icon: UserCheck,
    title: 'Accounts hardened by default',
    text: 'Passwords are hashed with Argon2id, the memory-hard winner of the Password Hashing Competition, and brute-force attempts are stopped by lockout.',
    points: ['Argon2id password hashing', 'Lockout after 5 failed attempts', '30-minute sessions', 'Password change signs out other sessions'],
  },
  {
    id: 'upgradeable',
    icon: KeyRound,
    title: 'Crypto that can grow up',
    text: 'Each file records the cipher suite that protected it. Switching new uploads from DES to AES-256 is a one-line configuration change.',
    points: ['Pluggable cipher-suite layer', 'DES → AES-256 in one config change', 'Old files still decrypt', 'Key ID recorded for rotation'],
  },
]

const COMPARISON = [
  ['Encrypted at rest', false, true],
  ['Per-file keys', false, true],
  ['Tamper detection', false, true],
  ['Expiring shares', 'Sometimes', true],
  ['Audit log', false, true],
  ['Argon2id passwords', 'Rarely', true],
] as const

export function FeaturesPage() {
  useDocumentTitle('Features')
  const [active, setActive] = useState('encryption')

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [])

  return (
    <>
      <PageHero
        eyebrow="Features"
        title={
          <>
            Everything you need to share files <span className="italic text-brand">safely</span>
          </>
        }
        description="Encryption, controlled access, integrity checks and a complete audit trail, designed together rather than bolted on."
      >
        <LinkButton to="/register" size="lg" iconRight={<ArrowRight className="size-[18px]" />}>
          Get started
        </LinkButton>
      </PageHero>

      <nav className="sticky top-[72px] z-30 border-b border-line bg-bg/90 backdrop-blur-xl" aria-label="Feature sections">
        <div className="container-x scrollbar-none flex gap-1.5 overflow-x-auto py-3">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              aria-current={active === s.id ? 'true' : undefined}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-[14.5px] font-medium transition-colors',
                active === s.id ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
              )}
            >
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="container-x divide-y divide-line">
        {DETAILS.map((d, i) => (
          <section key={d.id} id={d.id} className="scroll-mt-36 py-20 sm:py-28">
            <div className={cn('grid items-center gap-12 lg:grid-cols-2 lg:gap-20', i % 2 === 1 && 'lg:[&>*:first-child]:order-2')}>
              <Reveal>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <d.icon className="size-6" />
                </span>
                <h2 className="display mt-6 text-[38px] sm:text-[46px]">{d.title}</h2>
                <p className="mt-4 text-[18px] leading-relaxed text-ink-soft">{d.text}</p>
                <ul className="mt-7 grid gap-3 sm:grid-cols-2">
                  {d.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[15.5px]">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-white">
                        <Check className="size-3" strokeWidth={3.5} />
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
                {d.cta && (
                  <LinkButton to={d.cta.to} variant="secondary" className="mt-8" iconRight={<ArrowRight className="size-4" />}>
                    {d.cta.label}
                  </LinkButton>
                )}
              </Reveal>
              <Reveal delay={120}>
                <div className="relative">
                  <div className="pointer-events-none absolute -inset-8 rounded-full bg-apricot/25 blur-3xl" aria-hidden />
                  <div className="relative">{VISUALS[d.id]}</div>
                </div>
              </Reveal>
            </div>
          </section>
        ))}
      </div>

      {/* Comparison table */}
      <section className="border-t border-line bg-cream py-24 sm:py-28">
        <div className="container-x">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="eyebrow mb-4">Comparison</p>
            <h2 className="display text-[38px] sm:text-[50px]">Not just another upload site</h2>
          </Reveal>
          <Reveal className="mx-auto mt-12 max-w-3xl">
            <div className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-card">
              <table className="w-full text-left">
                <caption className="sr-only">Feature comparison between a typical file upload site and SecureShare</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="px-6 py-5 text-[14px] font-semibold text-muted">Feature</th>
                    <th scope="col" className="px-4 py-5 text-center text-[14px] font-semibold text-muted">Typical upload site</th>
                    <th scope="col" className="bg-brand-soft px-4 py-5 text-center text-[15px] font-semibold text-brand">SecureShare</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map(([f, typical, ours]) => (
                    <tr key={f} className="border-b border-line last:border-0">
                      <th scope="row" className="px-6 py-4 text-[15.5px] font-medium">{f}</th>
                      <td className="px-4 py-4 text-center">
                        {typical === false ? (
                          <X className="mx-auto size-5 text-muted/60" aria-label="No" />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[13.5px] text-muted">
                            <Minus className="size-4" /> {typical}
                          </span>
                        )}
                      </td>
                      <td className="bg-brand-soft/50 px-4 py-4 text-center">
                        {ours && (
                          <span className="mx-auto flex size-7 items-center justify-center rounded-full bg-success text-white" aria-label="Yes">
                            <Check className="size-4" strokeWidth={3} />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      <CtaBand title="Ready to see it for yourself?" primary={{ label: 'Create account', to: '/register' }} secondary={{ label: 'How it works', to: '/how-it-works' }} />
    </>
  )
}
