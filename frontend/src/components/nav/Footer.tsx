import { Link } from 'react-router-dom'
import { ArrowUp, Mail } from 'lucide-react'
import { APP_VERSION, CONTACT_EMAIL, GITHUB_URL } from '@/lib/constants'
import { Logo, GithubIcon } from '@/components/ui/Logo'

const COLUMNS: { title: string; links: { label: string; to: string; external?: boolean }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', to: '/how-it-works' },
      { label: 'Security model', to: '/how-it-works#security-model' },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'Synopsis (PDF)', to: '/docs/synopsis.pdf', external: true },
      { label: 'GitHub repository', to: GITHUB_URL, external: true },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Log in', to: '/login' },
      { label: 'Create account', to: '/register' },
      { label: 'Dashboard', to: '/app/dashboard' },
    ],
  },
  {
    title: 'Legal & Contact',
    links: [
      { label: 'Privacy Policy', to: '/privacy' },
      { label: 'Terms of Use', to: '/terms' },
      { label: 'Email the team', to: `mailto:${CONTACT_EMAIL}`, external: true },
    ],
  },
]

export const CRYPTO_BADGES = ['DES-CBC', 'RSA-2048', 'HMAC-SHA-256', 'Argon2id', 'TLS']

export function Footer() {
  return (
    <footer className="bg-[#100f0d] text-[#f7f4ef]">
      <div className="container-x pb-8 pt-14">
        <div className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <div>
            <Logo to="/" inverted className="[&>img]:size-11 [&>span]:text-3xl [&>span]:font-extrabold [&>span]:tracking-[-0.05em]" />
            <p className="mt-4 text-lg tracking-tight text-white/75">Share files. Keep control.</p>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Cryptography used">
              {CRYPTO_BADGES.map((b) => (
                <li key={b} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[12px] text-white/80">
                  {b}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-4 [&_a:hover]:text-[#ff803a]">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-[#aaa7a2]">{col.title}</h2>
                <ul className="mt-4 space-y-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {l.external ? (
                        <a
                          href={l.to}
                          target={l.to.startsWith('mailto:') ? undefined : '_blank'}
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[15px] transition-colors hover:text-white"
                        >
                          {l.to.startsWith('mailto:') && <Mail className="size-3.5 shrink-0" />}
                          {l.to === GITHUB_URL && <GithubIcon className="size-3.5 shrink-0" />}
                          {l.label}
                        </a>
                      ) : (
                        <Link to={l.to} className="text-[15px] transition-colors hover:text-white">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-white/25 pt-6 text-sm text-white/75 md:flex-row md:items-center md:justify-between">
          <p>© 2026 SecureShare · Network Security Project, Manav Rachna University, Faridabad</p>
          <div className="flex flex-wrap items-center gap-5">
            <span>Built with React, FastAPI &amp; Supabase · {APP_VERSION}</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 font-semibold text-black transition-colors hover:bg-white"
            >
              Back to top <ArrowUp className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
