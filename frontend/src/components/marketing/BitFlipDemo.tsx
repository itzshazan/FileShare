import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw, ShieldAlert, ShieldCheck, Zap } from 'lucide-react'
import { cn } from '@/lib/cn'
import { gsap, useGSAP } from '@/lib/gsap'
import { withMotion } from '@/lib/motion'
import { Button } from '@/components/ui/Button'

const toHex = (buf: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')

async function hmac(key: CryptoKey, data: Uint8Array) {
  return toHex(await crypto.subtle.sign('HMAC', key, data as BufferSource))
}

/**
 * Interactive integrity demo. Uses real HMAC-SHA-256 (WebCrypto) over random
 * bytes; flipping one bit changes the recomputed tag completely.
 */
export function BitFlipDemo() {
  const original = useMemo(() => crypto.getRandomValues(new Uint8Array(64)), [])
  const [bytes, setBytes] = useState(() => new Uint8Array(original))
  const [flipped, setFlipped] = useState<number | null>(null)
  const [key, setKey] = useState<CryptoKey | null>(null)
  const [storedTag, setStoredTag] = useState('')
  const [computedTag, setComputedTag] = useState('')

  useEffect(() => {
    void crypto.subtle
      .generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
      .then(async (k) => {
        setKey(k as CryptoKey)
        const tag = await hmac(k as CryptoKey, original)
        setStoredTag(tag)
        setComputedTag(tag)
      })
  }, [original])

  useEffect(() => {
    if (key) void hmac(key, bytes).then(setComputedTag)
  }, [bytes, key])

  const flip = () => {
    const i = Math.floor(Math.random() * bytes.length)
    const next = new Uint8Array(bytes)
    next[i] = next[i]! ^ (1 << Math.floor(Math.random() * 8))
    setBytes(next)
    setFlipped(i)
  }
  const reset = () => {
    setBytes(new Uint8Array(original))
    setFlipped(null)
  }

  const ok = storedTag !== '' && storedTag === computedTag
  const verdict = useRef<HTMLDivElement>(null)
  const seen = useRef(false)

  // The verdict shakes when the tags stop matching and pops back when they match again.
  useGSAP(
    () =>
      withMotion(verdict.current, () => {
        if (!storedTag) return
        if (!seen.current) {
          seen.current = true
          return
        }
        if (ok) gsap.fromTo(verdict.current, { scale: 0.96 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' })
        else gsap.fromTo(verdict.current, { x: -10 }, { x: 0, duration: 0.7, ease: 'elastic.out(1, 0.25)' })
      }),
    { dependencies: [ok, storedTag] },
  )

  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-cream px-5 py-4 sm:px-6">
        <div>
          <p className="text-[15px] font-semibold">Stored ciphertext (IV ‖ C)</p>
          <p className="text-[13px] text-muted">64 bytes shown · HMAC-SHA-256 computed live in your browser</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={<Zap className="size-4" />} onClick={flip}>
            Flip a bit
          </Button>
          <Button size="sm" variant="secondary" icon={<RotateCcw className="size-4" />} onClick={reset} disabled={flipped === null}>
            Reset
          </Button>
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_320px]">
        <div className="grid grid-cols-8 gap-1.5 font-mono text-[13px] sm:gap-2" aria-label="Ciphertext bytes">
          {Array.from(bytes).map((b, i) => {
            const changed = b !== original[i]
            return (
              <span
                key={i}
                className={cn(
                  'flex h-8 items-center justify-center rounded-md transition-all duration-300',
                  changed ? 'scale-110 bg-danger text-white shadow-lg' : 'bg-cream text-ink-soft',
                  flipped === i && changed && 'animate-[pulse-ring_1.2s_ease-out]',
                )}
              >
                {b.toString(16).padStart(2, '0')}
              </span>
            )
          })}
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-line p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Stored tag</p>
            <p className="mt-1 break-all font-mono text-[12px] text-ink-soft">{storedTag || '…'}</p>
          </div>
          <div className={cn('rounded-2xl border p-4 transition-colors', ok ? 'border-line' : 'border-danger/40 bg-danger-soft')}>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Recomputed tag</p>
            <p className={cn('mt-1 break-all font-mono text-[12px]', ok ? 'text-ink-soft' : 'text-danger')}>{computedTag || '…'}</p>
          </div>
          <div
            ref={verdict}
            role="status"
            aria-live="polite"
            className={cn(
              'flex items-center gap-3 rounded-2xl p-4 text-[15px] font-semibold transition-colors duration-300',
              ok ? 'bg-success-soft text-success' : 'bg-danger text-white',
            )}
          >
            {ok ? <ShieldCheck className="size-5 shrink-0" /> : <ShieldAlert className="size-5 shrink-0" />}
            {ok ? 'HMAC match: decrypting & downloading' : 'HMAC mismatch: download blocked'}
          </div>
        </div>
      </div>
    </div>
  )
}
