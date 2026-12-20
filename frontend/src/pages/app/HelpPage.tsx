import { useMemo, useState } from 'react'
import { ArrowUpRight, BookOpen, Keyboard, Search, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDocumentTitle } from '@/hooks'
import { CONTACT_EMAIL } from '@/lib/constants'
import { useUI } from '@/state/ui'
import { SHORTCUTS } from '@/layouts/AppLayout'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button } from '@/components/ui/Button'
import { Accordion } from '@/components/ui/Accordion'
import { Kbd } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Misc'

const GUIDES = [
  {
    id: 'upload',
    title: 'Upload a file',
    steps: [
      'Click “Upload” in the top bar, or press U anywhere in the app.',
      'Drag files into the drop zone or click “browse files”. Up to 25 MB each; PDF, TXT, DOCX, XLSX, PPTX, PNG, JPG, ZIP and CSV are allowed.',
      'Press “Encrypt & upload”. Each file shows Uploading → Encrypting → Encrypted.',
      'Use “Share” or “View” on the finished row, or press “Done”.',
    ],
  },
  {
    id: 'share',
    title: 'Share with expiry',
    steps: [
      'Open the file and go to the Sharing tab (or choose “Share” from the row menu).',
      'Enter the recipient’s email. They must already have a SecureShare account.',
      'Pick “Can download” or “View only”, then choose an expiry: 1 hour, 1 day, 7 days, 30 days, a custom time, or Never.',
      'View only opens PDFs, images, TXT and CSV files in a protected viewer stamped with the viewer’s name, with saving, printing and copying turned off.',
      'Press “Share”. The recipient gets a notification immediately.',
    ],
  },
  {
    id: 'revoke',
    title: 'Revoke access',
    steps: [
      'Go to Files → Shared by me, or open the file’s Sharing tab.',
      'Press “Revoke” next to the person and confirm.',
      'Changed your mind? Press “Undo” in the toast within 5 seconds, or use “Re-activate” later.',
    ],
  },
  {
    id: 'activity',
    title: 'Read the activity log',
    steps: [
      'Open Activity log from the sidebar. Tabs split events into Sign-ins, File activity and Alerts.',
      'Green badges are successful actions; red badges are failures or security alerts.',
      'Press ▸ on a row to see its full details as JSON, including the user agent.',
      'Use “Export CSV” to download the rows you are currently viewing.',
    ],
  },
  {
    id: 'integrity',
    title: 'What does “Integrity check failed” mean?',
    steps: [
      'Every download recomputes the file’s HMAC-SHA-256 tag before decrypting.',
      'If the stored ciphertext changed, even by one bit, the tags don’t match and the download is blocked.',
      'The event is logged as INTEGRITY_FAILURE and the owner is notified. Nothing is decrypted.',
      'If you own the file, re-upload it from your original copy and delete the damaged one.',
    ],
  },
]

export function HelpPage() {
  useDocumentTitle('Help')
  const { setShortcutsOpen } = useUI()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? GUIDES.filter((g) => g.title.toLowerCase().includes(q) || g.steps.some((s) => s.toLowerCase().includes(q))) : GUIDES
  }, [query])

  return (
    <>
      <PageHeader crumbs={[{ label: 'Dashboard', to: '/app/dashboard' }, { label: 'Help' }]} title="Help center" subtitle="Quick guides for everything you can do in SecureShare." />

      <div className="relative mb-8 max-w-2xl">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search help topics…"
          aria-label="Search help topics"
          className="h-12 w-full rounded-full border border-line-strong bg-surface pl-12 pr-4 text-[15.5px] shadow-card outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <BookOpen className="size-5 text-brand" /> Quick guides
          </h2>
          {filtered.length ? (
            <Accordion
              items={filtered.map((g) => ({
                id: `guide-${g.id}`,
                question: g.title,
                answer: (
                  <ol className="space-y-3">
                    {g.steps.map((s, i) => (
                      <li key={s} className="flex gap-3">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[12px] font-bold text-brand">{i + 1}</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                ),
              }))}
              openId={open}
              onToggle={setOpen}
            />
          ) : (
            <Card>
              <p className="text-center text-ink-soft">
                No guides match “{query}”.{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand hover:underline">
                  Email support
                </a>
              </p>
            </Card>
          )}
        </section>

        <aside className="space-y-6">
          <Card title="More help">
            <ul className="space-y-2">
              {[
                { to: '/how-it-works', label: 'How it works', icon: Workflow },
              ].map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="group flex items-center gap-3 rounded-2xl border border-line p-3.5 transition-colors hover:border-ink/20 hover:bg-cream">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                      <l.icon className="size-[18px]" />
                    </span>
                    <span className="flex-1 font-medium">{l.label}</span>
                    <ArrowUpRight className="size-4 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Keyboard shortcuts" action={<Button size="sm" variant="ghost" icon={<Keyboard className="size-4" />} onClick={() => setShortcutsOpen(true)}>Open</Button>}>
            <ul className="space-y-2.5">
              {SHORTCUTS.map(([keys, label]) => (
                <li key={label} className="flex items-center justify-between text-[14px]">
                  <span className="text-ink-soft">{label}</span>
                  <span className="flex gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  )
}
