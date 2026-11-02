import type { ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Binary,
  Cloud,
  Database,
  FileText,
  Fingerprint,
  KeyRound,
  Lock,
  LockKeyhole,
  Send,
  ShieldCheck,
  Shuffle,
  Unlock,
  UserCheck,
  Wifi,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { useDocumentTitle, useQueryParam } from '@/hooks'
import { Button } from '@/components/ui/Button'
import { TabPanel, Tabs } from '@/components/ui/Tabs'
import { BitFlipDemo } from '@/components/marketing/BitFlipDemo'
import { CtaBand, PageHero, Reveal, SectionHeading } from '@/components/marketing/Section'

const TABS = [
  { id: 'upload', label: 'Upload flow' },
  { id: 'download', label: 'Download flow' },
  { id: 'keys', label: 'Key management' },
  { id: 'integrity', label: 'Integrity check' },
  { id: 'des', label: 'DES explained' },
]

type Step = { icon: typeof Lock; title: string; detail: string; tone?: 'brand' | 'dark' | 'success' }

const UPLOAD: Step[] = [
  { icon: FileText, title: 'Choose file', detail: 'Sent over TLS as multipart/form-data' },
  { icon: Fingerprint, title: 'SHA-256 fingerprint', detail: 'Hash of the plaintext, kept for later comparison' },
  { icon: Shuffle, title: 'Generate keys', detail: 'DES key (8 B) + HMAC key (32 B) + IV (8 B)', tone: 'brand' },
  { icon: Lock, title: 'DES-CBC encrypt', detail: 'PKCS#7 padded, 64-bit blocks chained with the IV', tone: 'brand' },
  { icon: ShieldCheck, title: 'HMAC tag', detail: 'HMAC-SHA-256 over IV ‖ ciphertext' },
  { icon: KeyRound, title: 'RSA wraps keys', detail: 'RSA-OAEP-2048 with the server public key', tone: 'dark' },
  { icon: Cloud, title: 'Store', detail: 'Ciphertext → Supabase Storage · metadata → Postgres', tone: 'success' },
]

const DOWNLOAD: Step[] = [
  { icon: UserCheck, title: 'Permission check', detail: 'Owner, or an active, unexpired Download share' },
  { icon: Unlock, title: 'Unwrap keys', detail: 'RSA private key (kept outside the database)', tone: 'dark' },
  { icon: ShieldCheck, title: 'Verify HMAC first', detail: 'Mismatch → 422, logged, owner notified', tone: 'brand' },
  { icon: LockKeyhole, title: 'DES-CBC decrypt', detail: 'Only runs after the tag matches', tone: 'brand' },
  { icon: Fingerprint, title: 'Compare SHA-256', detail: 'Plaintext must match the upload fingerprint' },
  { icon: Send, title: 'Send file', detail: 'Streamed over TLS, FILE_DOWNLOAD logged', tone: 'success' },
]

function Flow({ steps }: { steps: Step[] }) {
  const tone = (t?: Step['tone']) =>
    t === 'brand' ? 'bg-brand text-white' : t === 'dark' ? 'bg-ink text-bg' : t === 'success' ? 'bg-success text-white' : 'bg-cream text-ink'
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="relative animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="flex h-full gap-4 rounded-[20px] border border-line bg-surface p-5 transition-shadow hover:shadow-card">
            <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', tone(s.tone))}>
              <s.icon className="size-5" />
            </span>
            <div>
              <p className="text-[12px] font-semibold text-muted">Step {i + 1}</p>
              <p className="text-[16px] font-semibold">{s.title}</p>
              <p className="mt-1 text-[14px] leading-snug text-ink-soft">{s.detail}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

const KEYS = [
  { key: 'RSA private key (KEK)', size: '2048-bit', where: 'Render secret file, passphrase-encrypted', life: 'Until rotated (kek-2026-01)' },
  { key: 'RSA public key', size: '2048-bit', where: 'Server config', life: 'Same as private key' },
  { key: 'DES file key', size: '64-bit (56 effective)', where: 'Wrapped with RSA in Postgres', life: 'Lifetime of the file' },
  { key: 'HMAC key', size: '256-bit', where: 'Wrapped with RSA in Postgres', life: 'Lifetime of the file' },
  { key: 'IV', size: '64-bit', where: 'Postgres (not secret)', life: 'Per file, never reused' },
  { key: 'JWT signing secret', size: '256-bit', where: 'Backend environment variable', life: 'Sessions last 30 minutes' },
]

function KeyHierarchy() {
  const node = (title: string, sub: string, cls: string, icon: ReactNode) => (
    <div className={cn('flex items-center gap-3 rounded-2xl px-5 py-4', cls)}>
      {icon}
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-[13px] opacity-75">{sub}</p>
      </div>
    </div>
  )
  const arrow = (label: string) => (
    <div className="flex items-center justify-center gap-2 py-2 text-[12.5px] font-medium text-muted">
      <ArrowDown className="size-4" /> {label}
    </div>
  )
  return (
    <div className="mx-auto max-w-md">
      {node('RSA-2048 private key', 'Outside Supabase · passphrase-protected', 'bg-ink text-bg', <KeyRound className="size-6 text-apricot" />)}
      {arrow('unwraps')}
      <div className="grid grid-cols-2 gap-3">
        {node('DES key', '8 bytes', 'bg-brand text-white', <Lock className="size-5" />)}
        {node('HMAC key', '32 bytes', 'bg-brand text-white', <ShieldCheck className="size-5" />)}
      </div>
      {arrow('protect')}
      {node('Ciphertext + tag', 'Supabase Storage · private bucket', 'border border-line bg-cream text-ink', <Database className="size-5 text-brand" />)}
    </div>
  )
}

function CbcDiagram() {
  const block = (label: string, cls = 'bg-cream border border-line') => (
    <div className={cn('flex h-11 min-w-16 items-center justify-center rounded-xl px-3 font-mono text-[13px] font-semibold', cls)}>{label}</div>
  )
  return (
    <div className="scrollbar-none overflow-x-auto">
      <div className="flex min-w-[560px] items-start justify-center gap-6">
        {[1, 2, 3].map((n) => (
          <div key={n} className="flex flex-col items-center gap-2">
            {block(`P${n}`)}
            <ArrowDown className="size-4 text-muted" />
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted">{n === 1 ? 'IV' : `C${n - 1}`}</span>
              <span className="flex size-8 items-center justify-center rounded-full border-2 border-ink font-bold">⊕</span>
            </div>
            <ArrowDown className="size-4 text-muted" />
            {block('DESₖ', 'bg-ink text-bg')}
            <ArrowDown className="size-4 text-muted" />
            {block(`C${n}`, 'bg-brand text-white')}
          </div>
        ))}
      </div>
      <p className="mt-5 text-center text-[14px] text-muted">Each plaintext block is XOR-ed with the previous ciphertext block (the IV for the first) before encryption.</p>
    </div>
  )
}

const THREATS = [
  { threat: 'Stolen database', protection: 'File keys are RSA-wrapped; passwords are Argon2id hashes. The RSA private key is not in the database.' },
  { threat: 'Stolen storage bucket', protection: 'The bucket holds DES-CBC ciphertext only. No keys, no plaintext.' },
  { threat: 'Network sniffing', protection: 'TLS on every hop: browser → Vercel → FastAPI → Supabase.' },
  { threat: 'File tampering', protection: 'HMAC-SHA-256 is verified before decryption; mismatches are blocked and logged.' },
  { threat: 'Brute-force login', protection: 'Argon2id slows guessing; 5 failures lock the account for 15 minutes.' },
  { threat: 'Unauthorised access', protection: 'Owner-only sharing, per-share permissions, expiry and instant revocation.' },
]

const EXPLAINERS = [
  { id: 'encryption', icon: Lock, title: 'Encryption', text: 'DES in CBC mode with a fresh random key and IV for every file. Padding uses PKCS#7, so ciphertext is always a multiple of 8 bytes.' },
  { id: 'key-protection', icon: KeyRound, title: 'Key protection', text: 'File keys are wrapped with RSA-2048 using OAEP padding. Only the server’s private key, stored outside Supabase, can unwrap them.' },
  { id: 'integrity', icon: ShieldCheck, title: 'Integrity', text: 'Encrypt-then-MAC: an HMAC-SHA-256 tag over IV ‖ ciphertext is checked before decryption, then the SHA-256 fingerprint is compared.' },
  { id: 'passwords', icon: Fingerprint, title: 'Passwords', text: 'Argon2id with a unique salt per user. Plain passwords are never stored or logged, and repeated failures trigger a lockout.' },
  { id: 'transport', icon: Wifi, title: 'Transport', text: 'All traffic uses HTTPS with TLS. The browser only talks to /api and never sees Supabase URLs or secret keys.' },
]

export function HowItWorksPage() {
  useDocumentTitle('How It Works')
  const [tabParam, setTab] = useQueryParam('tab', 'upload')
  const tab = TABS.some((t) => t.id === tabParam) ? tabParam : 'upload'
  const index = TABS.findIndex((t) => t.id === tab)
  const go = (i: number) => setTab(TABS[i]!.id, false)

  return (
    <>
      <PageHero
        eyebrow="How it works"
        title={
          <>
            Follow a file through <span className="italic text-brand">SecureShare</span>
          </>
        }
        description="From upload through encryption, sharing and a verified download. Every step, every key, and what happens if something goes wrong."
      />

      <section className="container-x py-16 sm:py-20">
        <Tabs tabs={TABS} value={tab} onChange={(id) => setTab(id, false)} label="How it works" variant="pill" idPrefix="hiw" className="mx-auto" />

        <TabPanel idPrefix="hiw" activeId={tab} className="mt-10">
          <div key={tab} className="animate-fade-up">
            {tab === 'upload' && (
              <>
                <TabIntro title="Upload flow" text="What happens in the few hundred milliseconds after you press “Encrypt & upload”." />
                <Flow steps={UPLOAD} />
              </>
            )}
            {tab === 'download' && (
              <>
                <TabIntro title="Download flow" text="Integrity is verified before decryption, so a tampered file is never decrypted, let alone served." />
                <Flow steps={DOWNLOAD} />
              </>
            )}
            {tab === 'keys' && (
              <>
                <TabIntro title="Key management" text="A two-level hierarchy: one RSA key-encryption key protects a unique set of keys for every file." />
                <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.4fr]">
                  <KeyHierarchy />
                  <div className="overflow-x-auto rounded-[20px] border border-line bg-surface">
                    <table className="w-full min-w-[560px] text-left text-[14px]">
                      <thead className="bg-cream text-[13px] text-muted">
                        <tr>
                          <th scope="col" className="px-4 py-3 font-semibold">Key</th>
                          <th scope="col" className="px-4 py-3 font-semibold">Size</th>
                          <th scope="col" className="px-4 py-3 font-semibold">Stored</th>
                          <th scope="col" className="px-4 py-3 font-semibold">Lifetime</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {KEYS.map((k) => (
                          <tr key={k.key}>
                            <th scope="row" className="px-4 py-3 font-semibold">{k.key}</th>
                            <td className="px-4 py-3 font-mono text-[12.5px]">{k.size}</td>
                            <td className="px-4 py-3 text-ink-soft">{k.where}</td>
                            <td className="px-4 py-3 text-ink-soft">{k.life}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
            {tab === 'integrity' && (
              <>
                <TabIntro title="Integrity check" text="Flip a single bit of the stored ciphertext and watch the HMAC change completely. That is exactly how a tampered download gets blocked." />
                <BitFlipDemo />
              </>
            )}
            {tab === 'des' && (
              <>
                <TabIntro title="DES explained" text="The Data Encryption Standard is a 16-round Feistel cipher. We use it in Cipher Block Chaining mode." />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['64-bit', 'block size'],
                    ['16', 'Feistel rounds'],
                    ['56-bit', 'effective key'],
                    ['8', 'S-boxes (6 → 4 bits)'],
                  ].map(([v, l]) => (
                    <div key={l} className="rounded-[20px] border border-line bg-cream p-6">
                      <p className="display text-[44px]">{v}</p>
                      <p className="text-[14.5px] text-ink-soft">{l}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-6 rounded-[24px] border border-line bg-surface p-6 sm:p-8">
                  <p className="mb-6 flex items-center gap-2 text-[16px] font-semibold">
                    <Binary className="size-5 text-brand" /> CBC mode
                  </p>
                  <CbcDiagram />
                </div>
              </>
            )}
          </div>

          <div className="mt-10 flex justify-between gap-3">
            {index > 0 ? (
              <Button variant="secondary" icon={<ArrowLeft className="size-4" />} onClick={() => go(index - 1)}>
                Prev
              </Button>
            ) : (
              <span />
            )}
            {index < TABS.length - 1 && (
              <Button variant="dark" iconRight={<ArrowRight className="size-4" />} onClick={() => go(index + 1)}>
                Next: {TABS[index + 1]!.label}
              </Button>
            )}
          </div>
        </TabPanel>
      </section>

      {/* Security model */}
      <section id="security-model" className="scroll-mt-24 border-y border-line bg-cream py-24">
        <div className="container-x">
          <SectionHeading eyebrow="Security model" title="Threats we planned for" description="What an attacker could try, and what stops them." />
          <Reveal className="mx-auto mt-12 max-w-4xl">
            <div className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-card">
              <table className="w-full text-left">
                <thead className="border-b border-line">
                  <tr>
                    <th scope="col" className="w-1/3 px-6 py-4 text-[13px] font-semibold uppercase tracking-wider text-muted">Threat</th>
                    <th scope="col" className="px-6 py-4 text-[13px] font-semibold uppercase tracking-wider text-muted">Protection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {THREATS.map((t) => (
                    <tr key={t.threat}>
                      <th scope="row" className="px-6 py-5 align-top text-[15.5px] font-semibold">
                        <span className="flex items-center gap-2.5">
                          <AlertTriangle className="size-4 shrink-0 text-brand" /> {t.threat}
                        </span>
                      </th>
                      <td className="px-6 py-5 text-[15px] leading-relaxed text-ink-soft">{t.protection}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Explainers (anchor targets for the Home trust strip) */}
      <section className="container-x py-24">
        <SectionHeading eyebrow="In detail" title="The five layers of protection" />
        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {EXPLAINERS.map((e, i) => (
            <Reveal key={e.id} delay={i * 60} className={cn(i === 3 && 'lg:col-start-1')}>
              <article id={e.id} className="h-full scroll-mt-28 rounded-[24px] border border-line bg-surface p-7 target:border-brand target:shadow-lift">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <e.icon className="size-5" />
                </span>
                <h3 className="display mt-5 text-[26px]">{e.title}</h3>
                <p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">{e.text}</p>
              </article>
            </Reveal>
          ))}
          <Reveal delay={300}>
            <article id="limitations" className="h-full scroll-mt-28 rounded-[24px] border border-warning/30 bg-warning-soft p-7">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-warning text-white">
                <AlertTriangle className="size-5" />
              </span>
              <h3 className="display mt-5 text-[26px]">Limitations</h3>
              <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-ink-soft">
                <li>DES has a 56-bit key and is used here for academic purposes.</li>
                <li>This is server-side encryption, not end-to-end encryption.</li>
                <li>The design upgrades to AES-256 with one configuration change.</li>
              </ul>
            </article>
          </Reveal>
        </div>
      </section>

      <CtaBand
        title="See it run on your own files."
        description="Upload something, open its Encryption tab and check the activity log."
        primary={{ label: 'Try it yourself', to: '/register' }}
        secondary={{ label: 'Read the FAQ', to: '/faq' }}
      />
    </>
  )
}

function TabIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-8 max-w-2xl">
      <h2 className="display text-[34px] sm:text-[40px]">{title}</h2>
      <p className="mt-2 text-[17px] text-ink-soft">{text}</p>
    </div>
  )
}

