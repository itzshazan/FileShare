import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock, Download, Eye, History, KeyRound, Lock, ShieldAlert, ShieldCheck, Users } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Reveal } from './Section'

function BentoCard({ title, text, href, icon, children, className }: { title: string; text: string; href: string; icon: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('group relative flex flex-col overflow-hidden rounded-[24px] border border-line bg-cream p-7 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift', className)}>
      <span className="flex size-11 items-center justify-center rounded-2xl bg-surface text-brand shadow-card [&>svg]:size-5">{icon}</span>
      <h3 className="display mt-5 text-[26px]">{title}</h3>
      <p className="mt-2 max-w-md text-[15.5px] leading-relaxed text-ink-soft">{text}</p>
      <Link to={href} className="mt-4 inline-flex w-fit items-center gap-1.5 text-[15px] font-semibold text-ink after:absolute after:inset-0 hover:text-brand">
        Learn more <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
      </Link>
      {children && <div className="relative mt-6 flex-1">{children}</div>}
    </div>
  )
}

function CipherVisual() {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1400)
    return () => clearInterval(id)
  }, [])
  const rows = ['Q3 budget — confidential', 'Patient list (draft)', 'Exam paper v2']
  return (
    <div className="grid gap-2 rounded-2xl border border-line bg-surface p-4 font-mono text-[12px]">
      {rows.map((r, i) => {
        const enc = (tick + i) % 3 !== 0
        return (
          <div key={r} className="flex items-center gap-3">
            <Lock className={cn('size-3.5 shrink-0 transition-colors', enc ? 'text-success' : 'text-muted')} />
            <span className={cn('truncate transition-colors duration-500', enc ? 'text-muted' : 'font-sans text-[13px] font-medium text-ink')}>
              {enc ? `${(0x9a3f51c0 * (i + 3 + tick)).toString(16).slice(0, 8)} ${(0x7c1e0b94 * (i + 1)).toString(16).slice(0, 8)} 0e…` : r}
            </span>
            <span className={cn('ml-auto shrink-0 rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold', enc ? 'bg-success-soft text-success' : 'bg-ink/[0.06] text-muted')}>
              {enc ? 'ciphertext' : 'plaintext'}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function ShareVisual() {
  const people = [
    { n: 'SO', c: 'bg-[#2a59c1]', name: 'Shivam Ojha', perm: 'Download', icon: Download },
    { n: 'SH', c: 'bg-[#188433]', name: 'Shivam', perm: 'View', icon: Eye },
  ]
  return (
    <div className="space-y-2">
      {people.map((p) => (
        <div key={p.n} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5">
          <span className={cn('flex size-8 items-center justify-center rounded-full text-[12px] font-semibold text-white', p.c)}>{p.n}</span>
          <span className="flex-1 text-[13.5px] font-medium">{p.name}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-1 text-[11.5px] font-semibold text-ink-soft">
            <p.icon className="size-3" />
            {p.perm}
          </span>
        </div>
      ))}
    </div>
  )
}

function TamperVisual() {
  const [bad, setBad] = useState(false)
  useEffect(() => {
    const id = setInterval(() => setBad((b) => !b), 2200)
    return () => clearInterval(id)
  }, [])
  return (
    <div className={cn('rounded-2xl border p-4 transition-colors duration-500', bad ? 'border-danger/30 bg-danger-soft' : 'border-success/30 bg-success-soft')}>
      <div className="flex items-center gap-2 text-[13px] font-semibold">
        {bad ? <ShieldAlert className="size-4 text-danger" /> : <ShieldCheck className="size-4 text-success" />}
        <span className={bad ? 'text-danger' : 'text-success'}>{bad ? 'HMAC mismatch: blocked' : 'HMAC match: verified'}</span>
      </div>
      <p className="mt-2 font-mono text-[11.5px] text-ink-soft">
        7c1e 0b94 <span className={cn('rounded px-0.5 transition-colors', bad && 'bg-danger text-white')}>{bad ? '3f' : 'a2'}</span> 51 … f310
      </p>
    </div>
  )
}

function ExpiryVisual() {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
      <div className="relative flex size-14 items-center justify-center">
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-ink/10" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="97.4" strokeDashoffset="30" strokeLinecap="round" className="text-brand" />
        </svg>
        <Clock className="size-5 text-brand" />
      </div>
      <div className="text-[13px] leading-snug">
        <p className="font-semibold">Expires in 2 days</p>
        <p className="text-muted">Revoke any time, instantly</p>
      </div>
    </div>
  )
}

function AuditVisual() {
  const rows = [
    ['FILE_DOWNLOAD', 'text-success'],
    ['ACCESS_DENIED', 'text-danger'],
    ['FILE_SHARE', 'text-success'],
  ]
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {rows.map(([a, c]) => (
        <div key={a} className="flex items-center justify-between px-3.5 py-2.5 font-mono text-[11.5px]">
          <span className={c}>{a}</span>
          <span className="text-muted">just now</span>
        </div>
      ))}
    </div>
  )
}

function UpgradeVisual() {
  const [aes, setAes] = useState(false)
  useEffect(() => {
    const id = setInterval(() => setAes((a) => !a), 2600)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="rounded-2xl border border-line bg-[#1d1e1c] p-5 font-mono text-[13px] text-white/70">
      <p className="text-white/40"># config.py</p>
      <p className="mt-1">
        CIPHER_SUITE = <span className={cn('rounded px-1.5 py-0.5 transition-colors duration-500', aes ? 'bg-success/25 text-[#7ee29a]' : 'bg-brand/25 text-apricot')}>"{aes ? 'AES-256-GCM' : 'DES-CBC-HMAC-SHA256'}"</span>
      </p>
      <p className="mt-3 flex items-center gap-2 font-sans text-[12.5px] text-white/60">
        <Check className="size-3.5 text-[#7ee29a]" /> Existing files keep decrypting with their stored suite
      </p>
    </div>
  )
}

export function FeatureBento() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <Reveal className="md:col-span-2">
        <BentoCard
          className="h-full"
          icon={<Lock />}
          title="Encrypted at rest"
          text="Every file gets its own random DES key and IV and is encrypted in CBC mode before it ever touches storage. Plaintext is never written to disk."
          href="/features#encryption"
        >
          <CipherVisual />
        </BentoCard>
      </Reveal>
      <Reveal delay={80}>
        <BentoCard className="h-full" icon={<Users />} title="Controlled sharing" text="Share with registered users only, as View or Download." href="/features#sharing">
          <ShareVisual />
        </BentoCard>
      </Reveal>
      <Reveal>
        <BentoCard className="h-full" icon={<ShieldCheck />} title="Tamper detection" text="HMAC-SHA-256 is checked before decryption. One flipped bit blocks the download." href="/features#integrity">
          <TamperVisual />
        </BentoCard>
      </Reveal>
      <Reveal delay={80}>
        <BentoCard className="h-full" icon={<Clock />} title="Expiring access" text="Give access for an hour, a week or forever, and revoke it with one click." href="/features#expiry">
          <ExpiryVisual />
        </BentoCard>
      </Reveal>
      <Reveal delay={160}>
        <BentoCard className="h-full" icon={<History />} title="Full audit trail" text="Logins, downloads, denials and integrity failures, all timestamped." href="/features#audit">
          <AuditVisual />
        </BentoCard>
      </Reveal>
      <Reveal className="md:col-span-3">
        <div className="group relative grid items-center gap-8 overflow-hidden rounded-[24px] border border-line bg-cream p-7 transition-all duration-300 hover:shadow-lift md:grid-cols-2 md:p-10">
          <div>
            <span className="flex size-11 items-center justify-center rounded-2xl bg-surface text-brand shadow-card">
              <KeyRound className="size-5" />
            </span>
            <h3 className="display mt-5 text-[30px]">Upgradeable crypto</h3>
            <p className="mt-2 max-w-md text-[15.5px] leading-relaxed text-ink-soft">
              A cipher-suite layer records which algorithm protected each file, so moving from DES to AES-256 is one configuration change, not a rewrite.
            </p>
            <Link to="/features#upgradeable" className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-semibold after:absolute after:inset-0 hover:text-brand">
              Learn more <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <UpgradeVisual />
        </div>
      </Reveal>
    </div>
  )
}
