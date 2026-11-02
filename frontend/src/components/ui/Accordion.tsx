import { useId, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface AccordionItemDef {
  id: string
  question: ReactNode
  answer: ReactNode
  extra?: ReactNode
}

/** Single-open accordion. `openId` is controlled so pages can sync it with the URL hash. */
export function Accordion({
  items,
  openId,
  onToggle,
  variant = 'card',
}: {
  items: AccordionItemDef[]
  openId: string | null
  onToggle: (id: string | null) => void
  variant?: 'card' | 'plain'
}) {
  return (
    <div className={cn(variant === 'card' ? 'space-y-3' : 'divide-y divide-line border-y border-line')}>
      {items.map((item) => (
        <AccordionRow key={item.id} item={item} open={openId === item.id} onToggle={() => onToggle(openId === item.id ? null : item.id)} variant={variant} />
      ))}
    </div>
  )
}

function AccordionRow({ item, open, onToggle, variant }: { item: AccordionItemDef; open: boolean; onToggle: () => void; variant: 'card' | 'plain' }) {
  const panelId = useId()
  return (
    <div
      id={item.id}
      className={cn(
        'scroll-mt-32 transition-colors',
        variant === 'card' && cn('rounded-[18px] border bg-surface', open ? 'border-ink/20 shadow-card' : 'border-line hover:border-ink/20'),
      )}
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn('flex w-full items-center justify-between gap-6 text-left text-[17px] font-semibold text-ink', variant === 'card' ? 'px-6 py-5' : 'py-5')}
        >
          {item.question}
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
              open ? 'rotate-45 border-brand bg-brand text-white' : 'border-line-strong text-ink-soft',
            )}
            aria-hidden
          >
            <Plus className="size-4" />
          </span>
        </button>
      </h3>
      <div id={panelId} role="region" hidden={!open} className={cn('text-[15.5px] leading-relaxed text-ink-soft', variant === 'card' ? 'px-6 pb-6' : 'pb-6 pr-12')}>
        {item.answer}
        {item.extra}
      </div>
    </div>
  )
}
