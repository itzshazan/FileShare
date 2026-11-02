import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useDocumentTitle } from '@/hooks'
import { CONTACT_EMAIL } from '@/lib/constants'
import { Button } from '@/components/ui/Button'

const LAST_UPDATED = '27 October 2026'

function LegalLayout({ title, sections }: { title: string; sections: { id: string; title: string; body: ReactNode }[] }) {
  const [active, setActive] = useState(sections[0]!.id)
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (top) setActive(top.target.id)
      },
      { rootMargin: '-20% 0px -70% 0px' },
    )
    sections.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [sections])

  return (
    <>
      <section className="border-b border-line bg-cream">
        <div className="container-x flex flex-col justify-between gap-6 py-16 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-4">Legal</p>
            <h1 className="display text-[48px] sm:text-[60px]">{title}</h1>
            <p className="mt-3 text-ink-soft">Last updated: {LAST_UPDATED}</p>
          </div>
          <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()} className="no-print">
            Print
          </Button>
        </div>
      </section>
      <div className="container-x grid gap-12 py-16 lg:grid-cols-[240px_1fr]">
        <nav aria-label="On this page" className="no-print lg:sticky lg:top-28 lg:self-start">
          <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">On this page</p>
          <ul className="space-y-1 border-l border-line">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className={cn(
                    '-ml-px block border-l-2 py-1.5 pl-4 text-[15px] transition-colors',
                    active === s.id ? 'border-brand font-semibold text-ink' : 'border-transparent text-ink-soft hover:text-ink',
                  )}
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="prose-legal max-w-3xl">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="first:[&>h2]:mt-0">
              <h2>{s.title}</h2>
              {s.body}
            </section>
          ))}
        </article>
      </div>
    </>
  )
}

const contact = (
  <p>
    Questions about this page? Email{' '}
    <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand hover:underline">
      {CONTACT_EMAIL}
    </a>{' '}
    or use the{' '}
    <Link to="/contact" className="font-semibold text-brand hover:underline">
      contact form
    </Link>
    .
  </p>
)

const PRIVACY = [
  {
    id: 'information-collected',
    title: 'What we collect',
    body: (
      <>
        <p>We collect only what the service needs to work:</p>
        <ul>
          <li>Your name and email address, used for your account and for sharing.</li>
          <li>Your password, stored only as an Argon2id hash, never in plain text.</li>
          <li>Files you upload, stored only in encrypted form.</li>
          <li>Security events (sign-ins, uploads, downloads, shares), with IP address and browser user-agent, in the audit log.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'file-protection',
    title: 'How files are protected',
    body: (
      <p>
        Every file is encrypted with DES-CBC using a random key and IV before it is stored. The key is wrapped with RSA-2048, and an HMAC-SHA-256 tag lets us detect any
        modification. The RSA private key is kept outside the database. See{' '}
        <Link to="/how-it-works" className="font-semibold text-brand hover:underline">
          How it works
        </Link>{' '}
        for details.
      </p>
    ),
  },
  {
    id: 'storage',
    title: 'Where data is stored',
    body: (
      <p>
        Account data and file metadata are stored in a Supabase PostgreSQL database, and encrypted files in a private Supabase Storage bucket, in the South Asia (Mumbai) region.
        The application runs on Vercel and Render. All connections use TLS.
      </p>
    ),
  },
  {
    id: 'retention',
    title: 'Retention and deletion',
    body: (
      <>
        <p>Files stay until you delete them. Deleting a file removes the stored ciphertext and destroys its wrapped key (“crypto-shredding”), so it cannot be recovered.</p>
        <p>When you delete your account, your files, shares and notifications are deleted. Audit entries are kept for security purposes but are anonymised.</p>
      </>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: (
      <ul>
        <li>Export your activity log as CSV at any time from the Activity page.</li>
        <li>Update your name in Settings → Profile.</li>
        <li>Delete your account permanently in Settings → Danger zone.</li>
      </ul>
    ),
  },
  { id: 'contact', title: 'Contact', body: contact },
]

const TERMS = [
  {
    id: 'disclaimer',
    title: 'Academic project disclaimer',
    body: (
      <p>
        SecureShare is a student project built for the Network Security course at Manav Rachna University. It demonstrates hybrid encryption and is not a commercial service.
        DES is used for educational reasons and is not considered strong encryption today.
      </p>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    body: (
      <ul>
        <li>Do not upload illegal content, malware or material you do not have the right to share.</li>
        <li>Do not attempt to access other users’ files or accounts.</li>
        <li>Do not overload, scan or attack the service.</li>
      </ul>
    ),
  },
  {
    id: 'file-limits',
    title: 'File size and usage limits',
    body: (
      <p>
        Each file can be up to 25 MB, and each account has 500 MB of storage. Allowed types: PDF, TXT, DOCX, XLSX, PPTX, PNG, JPG, ZIP and CSV. Rate limits apply to sign-in,
        registration, uploads and the contact form.
      </p>
    ),
  },
  {
    id: 'no-warranty',
    title: 'No warranty',
    body: <p>The service is provided “as is”, without warranty of any kind. Keep your own copies of important files.</p>,
  },
  {
    id: 'account-termination',
    title: 'Account termination',
    body: <p>We may suspend accounts that break these terms. You can delete your account at any time from Settings → Danger zone.</p>,
  },
  { id: 'contact', title: 'Contact', body: contact },
]

export function PrivacyPage() {
  useDocumentTitle('Privacy Policy')
  return <LegalLayout title="Privacy Policy" sections={PRIVACY} />
}

export function TermsPage() {
  useDocumentTitle('Terms of Use')
  return <LegalLayout title="Terms of Use" sections={TERMS} />
}
