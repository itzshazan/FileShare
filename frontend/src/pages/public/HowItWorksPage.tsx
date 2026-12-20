import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PhotoJourney } from './story/PhotoJourney'
import { TopicStory, type StoryTopic } from './story/TopicStory'
import './how-it-works.css'
import {
  AlertTriangle,
  ArrowDown,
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
import { TabPanel, Tabs } from '@/components/ui/Tabs'
import { BitFlipDemo } from '@/components/marketing/BitFlipDemo'

const TABS: { id: StoryTopic; label: string }[] = [
  { id: 'upload', label: 'Upload flow' },
  { id: 'download', label: 'Download flow' },
  { id: 'keys', label: 'Key management' },
  { id: 'integrity', label: 'Integrity check' },
  { id: 'des', label: 'DES explained' },
]

type Step = { icon: typeof Lock; title: string; detail: string }

const UPLOAD: Step[] = [
  { icon: FileText, title: 'Choose file', detail: 'Sent over TLS as multipart/form-data' },
  { icon: Fingerprint, title: 'SHA-256 fingerprint', detail: 'Hash of the plaintext, kept for later comparison' },
  { icon: Shuffle, title: 'Generate keys', detail: 'DES key (8 B) + HMAC key (32 B) + IV (8 B)' },
  { icon: Lock, title: 'DES-CBC encrypt', detail: 'PKCS#7 padded, 64-bit blocks chained with the IV' },
  { icon: ShieldCheck, title: 'HMAC tag', detail: 'HMAC-SHA-256 over IV ‖ ciphertext' },
  { icon: KeyRound, title: 'RSA wraps keys', detail: 'RSA-OAEP-2048 with the server public key' },
  { icon: Cloud, title: 'Store', detail: 'Ciphertext → Supabase Storage · metadata → Postgres' },
]

const DOWNLOAD: Step[] = [
  { icon: UserCheck, title: 'Permission check', detail: 'Owner, or an active, unexpired Download share' },
  { icon: Unlock, title: 'Unwrap keys', detail: 'RSA private key (kept outside the database)' },
  { icon: ShieldCheck, title: 'Verify HMAC first', detail: 'Mismatch → 422, logged, owner notified' },
  { icon: LockKeyhole, title: 'DES-CBC decrypt', detail: 'Only runs after the tag matches' },
  { icon: Fingerprint, title: 'Compare SHA-256', detail: 'Plaintext must match the upload fingerprint' },
  { icon: Send, title: 'Send file', detail: 'Streamed over TLS, FILE_DOWNLOAD logged' },
]

function Flow({ steps }: { steps: Step[] }) {
  return (
    <ol className="guide-flow">
      {steps.map(({ icon: Icon, title, detail }) => (
        <li key={title}>
          <Icon aria-hidden />
          <h4>{title}</h4>
          <p>{detail}</p>
        </li>
      ))}
    </ol>
  )
}

const KEYS = [
  {
    key: 'RSA private key (KEK)',
    size: '2048-bit',
    where: 'Render secret file, passphrase-encrypted',
    life: 'Until rotated (kek-2026-01)',
  },
  { key: 'RSA public key', size: '2048-bit', where: 'Server config', life: 'Same as private key' },
  {
    key: 'DES file key',
    size: '64-bit (56 effective)',
    where: 'Wrapped with RSA in Postgres',
    life: 'Lifetime of the file',
  },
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
      {node(
        'RSA-2048 private key',
        'Outside Supabase · passphrase-protected',
        'bg-ink text-bg',
        <KeyRound className="size-6 text-apricot" />,
      )}
      {arrow('unwraps')}
      <div className="grid grid-cols-2 gap-2">
        {node('DES key', '8 bytes', 'bg-brand text-black', <Lock className="size-5" />)}
        {node('HMAC key', '32 bytes', 'bg-brand text-black', <ShieldCheck className="size-5" />)}
      </div>
      {arrow('protect')}
      {node(
        'Ciphertext + tag',
        'Private bucket for ciphertext · Postgres for the tag',
        'border border-line bg-cream text-ink',
        <Database className="size-5 text-brand" />,
      )}
    </div>
  )
}

function CbcDiagram() {
  const block = (label: string, cls = 'bg-cream border border-line') => (
    <div
      className={cn(
        'flex h-11 min-w-16 items-center justify-center rounded-xl px-3 font-mono text-[13px] font-semibold',
        cls,
      )}
    >
      {label}
    </div>
  )
  return (
    <div className="scrollbar-none overflow-x-auto">
      <div className="flex items-start justify-center gap-2 sm:gap-8">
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
            {block(`C${n}`, 'bg-brand text-black')}
          </div>
        ))}
      </div>
      <p className="mt-5 text-center text-[14px] text-muted">
        Each plaintext block is XOR-ed with the previous ciphertext block (the IV for the first) before encryption.
      </p>
    </div>
  )
}

const THREATS = [
  {
    threat: 'Stolen database',
    protection: 'RSA wraps the file keys. Argon2id hashes the passwords. The RSA private key is not in the database.',
  },
  { threat: 'Stolen storage bucket', protection: 'The bucket holds DES-CBC ciphertext only. No keys, no plaintext.' },
  {
    threat: 'Network sniffing',
    protection: 'In production, TLS protects each connection from the browser through Vercel and FastAPI to Supabase.',
  },
  {
    threat: 'File tampering',
    protection: 'HMAC-SHA-256 is verified before decryption. The server blocks and logs mismatches.',
  },
  { threat: 'Brute-force login', protection: 'Argon2id slows guessing. Five failures lock the account for 15 minutes.' },
  { threat: 'Unauthorised access', protection: 'Owner-only sharing, per-share permissions, expiry and instant revocation.' },
]

const EXPLAINERS = [
  {
    id: 'encryption',
    icon: Lock,
    title: 'Encryption',
    text: 'DES in CBC mode with a fresh random key and IV for every file. Padding uses PKCS#7, so ciphertext is always a multiple of 8 bytes.',
  },
  {
    id: 'key-protection',
    icon: KeyRound,
    title: 'Key protection',
    text: 'File keys are wrapped with RSA-2048 using OAEP padding. Only the server’s private key, stored outside Supabase, can unwrap them.',
  },
  {
    id: 'integrity',
    icon: ShieldCheck,
    title: 'Integrity',
    text: 'SecureShare uses encrypt-then-MAC. It verifies the HMAC-SHA-256 tag over IV ‖ ciphertext before decryption, then compares the SHA-256 fingerprint.',
  },
  {
    id: 'passwords',
    icon: Fingerprint,
    title: 'Passwords',
    text: 'Argon2id with a unique salt per user. Plain passwords are never stored or logged, and repeated failures trigger a lockout.',
  },
  {
    id: 'transport',
    icon: Wifi,
    title: 'Transport',
    text: 'All traffic uses HTTPS with TLS. The browser only talks to /api and never sees Supabase URLs or secret keys.',
  },
]

export function HowItWorksPage() {
  useDocumentTitle('How It Works')
  const { user } = useAuth()
  const { hash } = useLocation()
  const [tabParam, setTab] = useQueryParam('tab')
  const tab = TABS.find((t) => t.id === tabParam)?.id ?? 'upload'

  useEffect(() => {
    if (!tabParam || hash) return
    // Links from the dashboard and file details open the requested explanation directly.
    const frame = requestAnimationFrame(() =>
      document.getElementById('technical-guide')?.scrollIntoView({ behavior: 'instant' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [tabParam, hash])

  return (
    <div className="guide">
      <PhotoJourney />
      <section id="technical-guide" className="guide-section">
        <div className="guide-inner">
          <span className="guide-label">Technical guide</span>
          <h2>
            Inside the folder<span>.</span>
          </h2>
          <Tabs
            tabs={TABS}
            value={tab}
            onChange={(id) => setTab(id, false)}
            label="How it works"
            variant="pill"
            idPrefix="hiw"
            className="guide-tabs"
          />
          <TabPanel key={tab} idPrefix="hiw" activeId={tab}>
            <TopicStory topic={tab} />
            <div className="guide-content">
              {tab === 'upload' && (
                <>
                  <TabIntro
                    title="Upload flow"
                    text="When you press “Encrypt & upload”, SecureShare prepares the photo for private storage."
                  />
                  <Flow steps={UPLOAD} />
                </>
              )}
              {tab === 'download' && (
                <>
                  <TabIntro
                    title="Download flow"
                    text="Integrity is verified before decryption, so a tampered file is never decrypted, let alone served."
                  />
                  <Flow steps={DOWNLOAD} />
                </>
              )}
              {tab === 'keys' && (
                <>
                  <TabIntro
                    title="Key management"
                    text="One RSA key pair protects a separate set of keys for each file. The layers below show how they work together."
                  />
                  <div className="guide-keys">
                    <KeyHierarchy />
                    <div className="guide-store">
                      <table className="w-full text-left">
                        <thead className="bg-cream text-[13px] text-muted">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Key
                            </th>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Size
                            </th>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Stored
                            </th>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Lifetime
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {KEYS.map((k) => (
                            <tr key={k.key}>
                              <th scope="row" className="px-4 py-3 font-semibold">
                                {k.key}
                              </th>
                              <td data-label="Size" className="px-4 py-3 font-mono text-[12.5px]">
                                {k.size}
                              </td>
                              <td data-label="Stored" className="px-4 py-3 text-ink-soft">
                                {k.where}
                              </td>
                              <td data-label="Lifetime" className="px-4 py-3 text-ink-soft">
                                {k.life}
                              </td>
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
                  <TabIntro
                    title="Integrity check"
                    text="Change one bit in the sample data below. The new HMAC no longer matches the stored tag, so the download would stop. This example runs in your browser."
                  />
                  <BitFlipDemo />
                </>
              )}
              {tab === 'des' && (
                <>
                  <TabIntro
                    title="DES explained"
                    text="The Data Encryption Standard is a 16-round Feistel cipher. We use it in Cipher Block Chaining mode."
                  />
                  <div className="guide-stats">
                    {[
                      ['64-bit', 'block size'],
                      ['16', 'Feistel rounds'],
                      ['56-bit', 'effective key'],
                      ['8', 'S-boxes (6 → 4 bits)'],
                    ].map(([v, l]) => (
                      <div key={l}>
                        <p className="guide-stat">{v}</p>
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
          </TabPanel>
        </div>
      </section>

      <section className="guide-section guide-security" id="security-model">
        <div className="guide-inner guide-split">
          <div>
            <span className="guide-label">Security model</span>
            <h2>
              What could go wrong<span>?</span>
            </h2>
            <p className="guide-intro">What could happen to your photo, and how SecureShare responds.</p>
          </div>
          <table>
            <thead>
              <tr>
                <th scope="col">Threat</th>
                <th scope="col">Protection</th>
              </tr>
            </thead>
            <tbody>
              {THREATS.map((t) => (
                <tr key={t.threat}>
                  <th scope="row">{t.threat}</th>
                  <td>{t.protection}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-inner guide-split">
          <div>
            <span className="guide-label">In detail</span>
            <h2>
              Five layers of protection<span>.</span>
            </h2>
          </div>
          <div className="guide-layers">
            {EXPLAINERS.map(({ id, icon: Icon, title, text }) => (
              <article id={id} key={id}>
                <Icon aria-hidden />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
            <article id="limitations">
              <AlertTriangle aria-hidden />
              <div>
                <h3>Limitations</h3>
                <p>
                  DES has a 56-bit effective key. This project uses it for teaching. Encryption happens on the server, so the
                  server can read the file. The service does not provide end-to-end encryption.
                </p>
                <p>
                  Changing one configuration setting switches new uploads to AES-256-GCM. Existing files keep their original
                  encryption.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="guide-cta">
        <div className="guide-inner">
          <h2>
            Your turn<span>.</span>
          </h2>
          <p className="guide-intro">Upload a file, open its Encryption tab and check the activity log after a download.</p>
          <div className="guide-actions">
            <Link className="guide-button" to={user ? '/app/dashboard' : '/register'}>
              {user ? 'Open dashboard' : 'Try it yourself'}
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}

function TabIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="guide-tab-title">
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}
