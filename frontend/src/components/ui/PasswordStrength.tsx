import { Check, X } from 'lucide-react'
import { cn } from '@/lib/cn'

export function passwordRules(pw: string, email = '') {
  return [
    { id: 'len', label: '10+ characters', ok: pw.length >= 10 },
    { id: 'letter', label: 'A letter', ok: /[a-z]/i.test(pw) },
    { id: 'number', label: 'A number', ok: /\d/.test(pw) },
    { id: 'email', label: 'Not your email', ok: pw.length > 0 && (!email || pw.toLowerCase() !== email.toLowerCase()) },
  ]
}

export function passwordScore(pw: string): number {
  if (!pw) return 0
  let score = 0
  if (pw.length >= 10) score++
  if (pw.length >= 14) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^a-z0-9]/i.test(pw)) score++
  return Math.min(4, Math.max(1, score - (pw.length < 10 ? 1 : 0)))
}

const LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong']
const COLORS = ['bg-ink/10', 'bg-danger', 'bg-warning', 'bg-[#8bbf3c]', 'bg-success']

export function PasswordStrength({ password, email }: { password: string; email?: string }) {
  const score = passwordScore(password)
  const rules = passwordRules(password, email)
  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className={cn('h-1.5 rounded-full transition-colors duration-300', i <= score ? COLORS[score] : 'bg-ink/10')} />
          ))}
        </div>
        <span className="w-14 text-right text-[13px] font-semibold text-ink-soft">{LABELS[score] || ' '}</span>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rules.map((r) => (
          <li key={r.id} className={cn('flex items-center gap-2 text-[13px] transition-colors', r.ok ? 'text-success' : 'text-muted')}>
            <span className={cn('flex size-4 items-center justify-center rounded-full', r.ok ? 'bg-success text-white' : 'bg-ink/10')}>
              {r.ok ? <Check className="size-2.5" strokeWidth={3.5} /> : <X className="size-2.5" strokeWidth={3} />}
            </span>
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
