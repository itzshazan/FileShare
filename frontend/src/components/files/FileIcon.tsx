import { cn } from '@/lib/cn'
import { fileKind } from '@/lib/fileIcons'

export function FileIcon({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const { icon: Icon, tint } = fileKind(name)
  const s = { sm: 'size-8 rounded-lg [&>svg]:size-4', md: 'size-10 rounded-xl [&>svg]:size-5', lg: 'size-14 rounded-2xl [&>svg]:size-7' }[size]
  return (
    <span className={cn('flex shrink-0 items-center justify-center', tint, s, className)} aria-hidden>
      <Icon />
    </span>
  )
}
