import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { withMotion } from '@/lib/motion'

interface CountUpProps {
  value: number
  /** How to print the number while it counts (default: whole numbers). */
  format?: (n: number) => string
  duration?: number
  /** Start when scrolled into view (marketing pages) instead of immediately (dashboard). */
  onScroll?: boolean
  className?: string
}

/** Counts up from 0 to `value`. The final value is always the element's aria-label and its text once the count ends. */
export function CountUp({ value, format = (n) => String(Math.round(n)), duration = 1.2, onScroll, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const final = format(value)

  useGSAP(
    () =>
      withMotion(ref.current, () => {
        // Write into the text node React rendered (not textContent), so React keeps owning it.
        const node = ref.current?.firstChild
        if (!node) return
        const set = (text: string) => {
          node.nodeValue = text
        }
        const state = { n: 0 }
        set(format(0))
        gsap.to(state, {
          n: value,
          duration,
          ease: 'power2.out',
          onUpdate: () => set(format(state.n)),
          onComplete: () => set(final),
          scrollTrigger: onScroll ? { trigger: ref.current, start: 'top 90%', once: true } : undefined,
        })
        // if the tween is reverted (unmount) the real value is restored
        return () => set(final)
      }),
    { scope: ref, dependencies: [value] },
  )

  return (
    <span ref={ref} className={className} aria-label={final}>
      {final}
    </span>
  )
}
