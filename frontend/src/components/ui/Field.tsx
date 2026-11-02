import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Check, ChevronDown, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-xl border bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted/80 transition-[border-color,box-shadow] duration-150 outline-none focus:border-brand focus:ring-4 focus:ring-brand/12 disabled:opacity-60 disabled:bg-cream'

const border = (invalid?: boolean) => (invalid ? 'border-danger focus:border-danger focus:ring-danger/12' : 'border-line-strong')

interface FieldProps {
  label?: ReactNode
  hint?: ReactNode
  error?: string
  required?: boolean
  className?: string
  children: (id: string, describedBy?: string) => ReactNode
  aside?: ReactNode
}

/** Label + control + hint/error wiring with proper aria attributes. */
export function Field({ label, hint, error, required, className, children, aside }: FieldProps) {
  const id = useId()
  const descId = error || hint ? `${id}-desc` : undefined
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-[14px] font-semibold text-ink">
            {label}
            {required && <span className="ml-0.5 text-brand" aria-hidden>*</span>}
          </label>
          {aside}
        </div>
      )}
      {children(id, descId)}
      {(error || hint) && (
        <p id={descId} role={error ? 'alert' : undefined} className={cn('text-[13px]', error ? 'text-danger' : 'text-muted')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; leading?: ReactNode }

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, invalid, leading, ...rest }, ref) {
  if (leading) {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted">{leading}</span>
        <input ref={ref} aria-invalid={invalid || undefined} className={cn(control, border(invalid), 'h-11 pl-10', className)} {...rest} />
      </div>
    )
  }
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(control, border(invalid), 'h-11', className)} {...rest} />
})

export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(function PasswordInput({ className, invalid, ...rest }, ref) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        ref={ref}
        type={show ? 'text' : 'password'}
        aria-invalid={invalid || undefined}
        className={cn(control, border(invalid), 'h-11 pr-11', className)}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-1.5 my-auto flex size-8 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function Textarea(
  { className, invalid, ...rest },
  ref,
) {
  return <textarea ref={ref} aria-invalid={invalid || undefined} className={cn(control, border(invalid), 'min-h-36 py-3 leading-relaxed', className)} {...rest} />
})

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { invalid?: boolean; options: { value: string; label: string }[]; size?: 'sm' | 'md' }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, invalid, options, size = 'md', ...rest }, ref) {
  return (
    <div className={cn('relative', className)}>
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(control, border(invalid), 'appearance-none pr-10', size === 'sm' ? 'h-9 text-[14px] rounded-full pl-4' : 'h-11')}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  )
})

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; invalid?: boolean }

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, className, invalid, id, ...rest }, ref) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <label htmlFor={inputId} className={cn('group flex cursor-pointer items-start gap-3 text-[14px] text-ink-soft', className)}>
      <span className="relative mt-0.5 flex">
        <input ref={ref} id={inputId} type="checkbox" className="peer sr-only" aria-invalid={invalid || undefined} {...rest} />
        <span
          className={cn(
            'flex size-5 items-center justify-center rounded-md border bg-surface transition-colors peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand/20 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100',
            invalid ? 'border-danger' : 'border-line-strong',
          )}
        >
          <Check className="size-3.5 text-white" strokeWidth={3} />
        </span>
      </span>
      <span className="leading-snug">{label}</span>
    </label>
  )
})

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div>
        <label htmlFor={id} className="text-[15px] font-medium text-ink">
          {label}
        </label>
        {description && <p className="text-[13px] text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50',
          checked ? 'bg-brand' : 'bg-ink/15',
        )}
      >
        <span className={cn('inline-block size-5 rounded-full bg-white shadow transition-transform duration-200', checked ? 'translate-x-6' : 'translate-x-1')} />
      </button>
    </div>
  )
}

/** Segmented control (e.g. Light / Dark / System, List / Grid). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; icon?: ReactNode }[]
  label: string
  size?: 'sm' | 'md'
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line bg-cream p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.icon && !o.label ? o.value : undefined}
          title={o.icon ? o.label || o.value : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full font-medium transition-all',
            size === 'sm' ? 'h-7 px-2.5 text-[13px]' : 'h-9 px-4 text-[14px]',
            value === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}
