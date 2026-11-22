import { useRef, type ReactNode } from 'react'
import { gsap, useGSAP } from '@/lib/gsap'
import { withMotion } from '@/lib/motion'

/** Soft fade (optionally with a small rise) whenever `routeKey` changes. */
export function PageTransition({ children, routeKey, y = 0 }: { children: ReactNode; routeKey: string; y?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () =>
      withMotion(ref.current, () => {
        gsap.from(ref.current, { opacity: 0, y, duration: 0.45, ease: 'power2.out', clearProps: 'transform,opacity' })
      }),
    { dependencies: [routeKey], scope: ref },
  )
  return <div ref={ref}>{children}</div>
}
