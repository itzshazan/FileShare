import { useRef, type RefObject } from 'react'
import { gsap, useGSAP } from './gsap'

/**
 * Run `setup` inside a gsap.context, so everything it creates is reverted by the returned cleanup.
 * Animations always run (they are not switched off by the operating system's "reduce motion" setting).
 * Use it as the body of useGSAP:  useGSAP(() => withMotion(ref.current, () => { ...tweens... }), { scope: ref })
 */
export function withMotion(scope: Element | null, setup: () => void | (() => void)) {
  const ctx = gsap.context(setup, scope ?? undefined)
  return () => ctx.revert()
}

interface StaggerOptions {
  y?: number
  x?: number
  scale?: number
  stagger?: number
  duration?: number
  /** ScrollTrigger start position. Pass null to play immediately instead of on scroll. */
  start?: string | null
  delay?: number
}

/** Children matching `selector` rise into view with a stagger when `scope` scrolls in (once). */
export function useScrollStagger(scope: RefObject<HTMLElement | null>, selector: string, o: StaggerOptions = {}) {
  const { y = 28, x = 0, scale = 1, stagger = 0.09, duration = 0.8, start = 'top 85%', delay = 0 } = o
  useGSAP(
    () =>
      withMotion(scope.current, () => {
        const items = gsap.utils.toArray<HTMLElement>(selector, scope.current)
        if (!items.length) return
        gsap.from(items, {
          opacity: 0,
          y,
          x,
          scale,
          duration,
          stagger,
          delay,
          scrollTrigger: start ? { trigger: scope.current, start, once: true } : undefined,
          clearProps: 'transform,opacity',
        })
      }),
    { scope },
  )
}

/** Like useScrollStagger, but for lists that arrive from the API: animates once, the first time `ready` becomes true. */
export function useReadyStagger(scope: RefObject<HTMLElement | null>, selector: string, ready: boolean, o: StaggerOptions = {}) {
  const { y = 14, stagger = 0.05, duration = 0.5 } = o
  const done = useRef(false)
  useGSAP(
    () => {
      if (!ready || done.current) return
      done.current = true
      return withMotion(scope.current, () => {
        const items = gsap.utils.toArray<HTMLElement>(selector, scope.current)
        if (items.length) gsap.from(items, { opacity: 0, y, stagger, duration, clearProps: 'transform,opacity' })
      })
    },
    { scope, dependencies: [ready] },
  )
}
