import { useEffect, useState } from 'react'
import { Check, FileText, Fingerprint, KeyRound, Loader2, Lock, ShieldCheck, Shuffle, UploadCloud } from 'lucide-react'
import { cn } from '@/lib/cn'

const STEPS = [
  { icon: Fingerprint, label: 'SHA-256 fingerprint', detail: 'a3f9 51c0 … 8e2d c21e' },
  { icon: Shuffle, label: 'Random DES key + IV', detail: 'key 8 B · iv 8 B · hmac 32 B' },
  { icon: Lock, label: 'DES-CBC encrypt', detail: '2,480,136 B ciphertext' },
  { icon: ShieldCheck, label: 'HMAC-SHA-256 tag', detail: 'tag 7c1e 0b94 … f310' },
  { icon: KeyRound, label: 'RSA-2048 wraps keys', detail: 'wrapped 256 B · kek-2026-01' },
]

const HEX = 'e3 9a 41 0f b7 c2 5d 88 13 fe 6a 90 2c d4 71 be 07 5f a9 e0 3b 84 c6 1d 92 f7 48 0a 6e b1 d3 25 7c '

/** Product-window mockup of the upload pipeline, animated step by step. */
export function HeroVisual() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const done = step > STEPS.length
    const id = setTimeout(() => setStep(done ? 0 : step + 1), done ? 2600 : step === 0 ? 900 : 850)
    return () => clearTimeout(id)
  }, [step])

  const progress = Math.min(100, (step / STEPS.length) * 100)
  const finished = step >= STEPS.length

  return (
    <div className="relative mx-auto w-full max-w-[560px]" aria-label="Animated preview: a file is fingerprinted, encrypted, tagged and its keys wrapped" role="img">
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-gradient-to-tr from-apricot/50 via-brand/15 to-transparent blur-3xl" aria-hidden />

      {/* window */}
      <div className="relative overflow-hidden rounded-[22px] border border-line bg-surface shadow-[0_40px_100px_-30px_rgb(29_30_28/0.35)]">
        <div className="flex items-center gap-2 border-b border-line bg-cream px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <div className="ml-3 flex flex-1 items-center gap-2 rounded-full bg-surface px-3 py-1 text-[12px] text-muted">
            <Lock className="size-3 text-success" /> secureshare.app/app/upload
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] font-medium text-muted">Upload files</p>
              <p className="text-[17px] font-semibold">Encrypt &amp; upload</p>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors duration-500',
                finished ? 'bg-success-soft text-success' : 'bg-brand-soft text-brand',
              )}
            >
              {finished ? <Check className="size-3.5" strokeWidth={3} /> : <Loader2 className="size-3.5 animate-spin" />}
              {finished ? 'Encrypted' : 'Encrypting'}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-cream/70 p-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#d6452f]/10 text-[#d6452f]">
              <FileText className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-[14px]">
                <span className="truncate font-semibold">project-report.pdf</span>
                <span className="text-muted">2.4 MB</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
                <div className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </div>

          <ol className="mt-4 space-y-1.5">
            {STEPS.map((s, i) => {
              const state = i < step ? 'done' : i === step ? 'active' : 'todo'
              return (
                <li
                  key={s.label}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 transition-all duration-500',
                    state === 'active' && 'bg-brand-soft',
                    state === 'todo' && 'opacity-45',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-500',
                      state === 'done' ? 'bg-success text-white' : state === 'active' ? 'bg-brand text-white' : 'bg-ink/[0.07] text-muted',
                    )}
                  >
                    {state === 'done' ? <Check className="size-4" strokeWidth={3} /> : <s.icon className="size-3.5" />}
                  </span>
                  <span className="flex-1 text-[14px] font-medium">{s.label}</span>
                  <span className="hidden font-mono text-[11.5px] text-muted sm:block">{state === 'todo' ? '—' : s.detail}</span>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="relative overflow-hidden border-t border-line bg-[#1d1e1c] py-2.5">
          <div className="flex w-max animate-marquee whitespace-nowrap font-mono text-[11px] text-white/45">
            <span className="px-2">{HEX.repeat(4)}</span>
            <span className="px-2">{HEX.repeat(4)}</span>
          </div>
        </div>
      </div>

      {/* floating cards */}
      <div className="absolute -left-4 bottom-6 hidden animate-[fade-up_.8s_.4s_both] items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-lift sm:flex lg:-left-12">
        <span className="flex size-8 items-center justify-center rounded-full bg-success-soft text-success">
          <ShieldCheck className="size-4" />
        </span>
        <span className="text-[13px] leading-tight">
          <span className="block font-semibold">HMAC verified</span>
          <span className="text-muted">Download allowed</span>
        </span>
      </div>

      <div className="absolute -bottom-8 -right-3 hidden w-64 animate-[fade-up_.8s_.7s_both] rounded-2xl border border-line bg-surface p-4 shadow-lift sm:block lg:-right-10">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-[#2a59c1] text-[13px] font-semibold text-white">SO</span>
          <div className="min-w-0 text-[13px] leading-tight">
            <p className="font-semibold">Shared with Shivam Ojha</p>
            <p className="text-muted">shivam.ojha@…</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11.5px] font-semibold text-info">Can download</span>
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11.5px] font-semibold text-warning">Expires in 7 days</span>
        </div>
      </div>

      <div className="absolute -top-6 right-8 hidden animate-[fade-up_.8s_.2s_both] items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[12.5px] font-semibold shadow-lift md:flex">
        <UploadCloud className="size-4 text-brand" /> Plaintext never stored
      </div>
    </div>
  )
}
