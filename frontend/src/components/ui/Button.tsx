import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'link'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out select-none disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:translate-y-px'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_6px_18px_-8px_rgb(250_93_0/0.7)]',
  dark: 'bg-ink text-bg hover:bg-ink/85',
  secondary: 'bg-surface text-ink border border-line-strong hover:border-ink/40 hover:bg-cream',
  ghost: 'text-ink hover:bg-ink/5',
  danger: 'bg-danger text-white hover:brightness-95',
  soft: 'bg-brand-soft text-brand hover:bg-brand/15',
  link: 'text-brand hover:text-brand-hover underline-offset-4 hover:underline !px-0 !h-auto',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-[14px] rounded-full',
  md: 'h-10 px-5 text-[15px] rounded-full',
  lg: 'h-[52px] px-7 text-[17px] rounded-full',
}

type Common = {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
  iconRight?: ReactNode
  className?: string
  children?: ReactNode
}

export const buttonClass = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) =>
  cn(base, variants[variant], sizes[size], className)

type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement>

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, iconRight, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  )
})

type LinkButtonProps = Common & { to: string; external?: boolean; onClick?: () => void; 'aria-label'?: string }

export function LinkButton({ to, external, variant = 'primary', size = 'md', icon, iconRight, className, children, ...rest }: LinkButtonProps) {
  const cls = buttonClass(variant, size, className)
  if (external || /^(https?:|mailto:)/.test(to) || to.endsWith('.pdf')) {
    return (
      <a href={to} className={cls} target={to.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer" {...rest}>
        {icon}
        {children}
        {iconRight}
      </a>
    )
  }
  return (
    <Link to={to} className={cls} {...rest}>
      {icon}
      {children}
      {iconRight}
    </Link>
  )
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string; size?: 'sm' | 'md'; tone?: 'default' | 'danger' }

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, size = 'md', tone = 'default', type = 'button', children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'size-8' : 'size-10',
        tone === 'danger' ? 'text-danger hover:bg-danger-soft' : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
        className,
      )}
      title={rest['aria-label']}
      {...rest}
    >
      {children}
    </button>
  )
})
