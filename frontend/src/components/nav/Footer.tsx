import { Link } from 'react-router-dom'
import { ArrowUp, Mail } from 'lucide-react'
import { APP_VERSION, CONTACT_EMAIL, GITHUB_URL } from '@/lib/constants'
import { Logo, GithubIcon } from '@/components/ui/Logo'

const COLUMNS: { title: string; links: { label: string; to: string; external?: boolean }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: '/features' },
      { label: 'How it works', to: '/how-it-works' },
      { label: 'Security model', to: '/how-it-works#security-model' },
      { label: 'FAQ', to: '/faq' },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Team', to: '/about#team' },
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
      { label: 'Contact us', to: '/contact' },
      { label: 'Email the team', to: `mailto:${CONTACT_EMAIL}`, external: true },
    ],
  },
]

export const CRYPTO_BADGES = ['DES-CBC', 'RSA-2048', 'HMAC-SHA-256', 'Argon2id', 'TLS']

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-[#1d1e1c] text-white/70">
      <div className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-brand/20 blur-[120px]" aria-hidden />
      <div className="container-x relative pb-10 pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Logo to="/" inverted />
            <p className="display mt-6 max-w-xs text-[34px] text-white">Share files. Not secrets.</p>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Cryptography used">
              {CRYPTO_BADGES.map((b) => (
                <li key={b} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[12px] text-white/80">
                  {b}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white">{col.title}</h2>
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

        <div className="mt-16 flex flex-col gap-4 border-t border-white/10 pt-6 text-[14px] md:flex-row md:items-center md:justify-between">
          <p>© 2026 SecureShare · Network Security Project, Manav Rachna University, Faridabad</p>
          <div className="flex items-center gap-5">
            <span className="text-white/50">Built with React, FastAPI &amp; Supabase · {APP_VERSION}</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-white transition-colors hover:bg-white/10"
            >
              Back to top <ArrowUp className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
