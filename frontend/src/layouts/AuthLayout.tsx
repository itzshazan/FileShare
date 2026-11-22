import { useRef } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { useScrollStagger } from '@/lib/motion'
import { Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useForceLight } from '@/hooks/useTheme'

const POINTS = [
  { icon: LockKeyhole, title: 'Encrypted before storage', text: 'A fresh DES key and IV for every file.' },
  { icon: KeyRound, title: 'Keys locked with RSA-2048', text: 'The server never stores a usable key.' },
  { icon: Fingerprint, title: 'Verified on every download', text: 'HMAC-SHA-256 blocks tampered files.' },
]

/** Centered card on a warm gradient, with a brand panel on large screens. */
export function AuthLayout() {
  useForceLight()
  const aside = useRef<HTMLElement>(null)
  useScrollStagger(aside, 'li', { start: null, x: 36, y: 0, stagger: 0.14, delay: 0.35, duration: 0.9 })
  return (
    <div className="grid min-h-screen overflow-x-clip bg-cream lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="flex min-h-screen flex-col">
        <main id="main" className="relative flex flex-1 items-center justify-center px-5 py-10">
          <div className="pointer-events-none absolute left-1/2 top-1/3 -z-0 size-[480px] -translate-x-1/2 rounded-full bg-apricot/30 blur-[100px]" aria-hidden />
          <div className="relative w-full max-w-[440px]">
            <Outlet />
          </div>
        </main>
        <footer className="flex justify-center gap-4 px-6 py-6 text-[14px] text-muted">
          <Link to="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <span aria-hidden>·</span>
          <Link to="/terms" className="hover:text-ink">
            Terms
          </Link>
        </footer>
      </div>

      <aside ref={aside} className="relative hidden overflow-hidden bg-[#1d1e1c] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-brand/40 blur-[110px]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-[360px] rounded-full bg-coral/25 blur-[110px]" aria-hidden />
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-[0.07] [--line:white]" aria-hidden />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[13px] text-white/80">
            <ShieldCheck className="size-4 text-brand" /> Hybrid encryption
          </span>
          <h2 className="display mt-6 text-[48px] text-white">
            Share files.
            <br />
            <span className="italic text-apricot">Not secrets.</span>
          </h2>
        </div>
        <ul className="relative space-y-4">
          {POINTS.map((p) => (
            <li key={p.title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
                <p.icon className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">{p.title}</span>
                <span className="text-[14px] text-white/65">{p.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="relative font-mono text-[12px] text-white/40">DES-CBC · RSA-OAEP-2048 · HMAC-SHA-256 · Argon2id · TLS 1.3</p>
      </aside>
    </div>
  )
}
