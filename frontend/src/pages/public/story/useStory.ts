import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { bindFolder } from './bindFolder'
import { between } from './timing'

export const scenes = ['start', 'encryption', 'sharing', 'about', 'contact', 'finale', 'faq']
export type Jump = (index: number, keepFocus?: boolean) => void

// The moving photograph starts at the actual stamp, including when validation has resized the postcard.
function measureStamp(node: HTMLElement) {
  const post = node.querySelector<HTMLElement>('.ss-post')!
  const stamp = node.querySelector<HTMLElement>('.ss-stamp')!
  const image = stamp.querySelector('img')!
  const sea = node.querySelector<HTMLElement>('.ss-sea')!
  const observer = new ResizeObserver(() => {
    const x = post.offsetLeft + stamp.offsetLeft + stamp.offsetWidth / 2
    const y = post.offsetTop + stamp.offsetTop + stamp.offsetHeight / 2
    sea.style.setProperty('--stamp-x', x + 'px')
    sea.style.setProperty('--stamp-y', y + 'px')
    sea.style.setProperty('--stamp-w', image.offsetWidth + 'px')
    sea.style.setProperty('--stamp-h', image.offsetHeight + 'px')
  })
  observer.observe(node.querySelector('.ss-stage')!)
  observer.observe(post)
  observer.observe(stamp)
  return observer
}

/** All layers are a function of scroll position, so reversing never has to restart an animation. */
function paintStory(node: HTMLElement, sections: HTMLElement[], p: number) {
  const set = (key: string, value: number) => node.style.setProperty('--' + key, String(value))
  set('night', between(p, 0.32, 0.68) * (1 - between(p, 1.48, 1.64)))
  set('aperture', between(p, 1.38, 1.56))
  set('light', 1 - between(p, 1.56, 1.8))
  set('tray', between(p, 2.45, 2.87) * (1 - between(p, 3.14, 3.54)))
  set('push', between(p, 4.16, 4.68))
  set('end', between(p, 4.14, 4.2))
  set('surface', p < 4.68 ? 4 : 0)
  set('folder-opacity', 1 - between(p, 4.28, 4.65) + between(p, 4.68, 4.9))
  set('ground', 1 - between(p, 0.03, 0.45) + between(p, 1.66, 2) * (1 - between(p, 2.15, 2.5)) + between(p, 4.81, 5))
  sections.forEach((section, i) => {
    const offset = p - i
    const exit = i === 4 ? between(offset, 0.29, 0.59) : between(offset, 0.16, 0.39)
    const enter = between(offset, -0.46, -0.18)
    const opacity = enter * (1 - exit)
    section.inert = opacity < 0.5
    section.style.visibility = opacity < 0.001 ? 'hidden' : 'visible'
    section.style.opacity = String(opacity)
    section.style.setProperty('--shift', String(i === 4 ? enter - 1 : Math.sign(offset) * (1 - opacity)))
  })
}

export function useStory() {
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const { hash } = useLocation()
  const navigate = useRef<Jump>(() => {})

  useLayoutEffect(() => {
    const node = root.current!
    const sections = Array.from(node.querySelectorAll<HTMLElement>('.ss-view'))
    const faq = node.querySelector<HTMLElement>('.ss-questions')!
    const nav = node.querySelector<HTMLElement>('.ss-nav')!
    const stage = node.querySelector<HTMLElement>('.ss-stage')!
    const track = node.querySelector<HTMLElement>('.ss-scroll')!
    const stops = [...sections, faq]
    // CSS owns the breakpoint, including short landscape displays.
    const pinned = () => getComputedStyle(stage).position === 'sticky'
    let fixed = pinned()
    // Use the actual sticky travel for both scrolling and jumps, including fractional viewport sizes.
    const stride = () => (fixed ? (track.offsetHeight - stage.offsetHeight) / (sections.length - 1) : innerHeight)
    let chapterHeight = stride()
    let viewportHeight = innerHeight
    let viewportWidth = innerWidth
    let model = bindFolder(node, fixed, onScroll)
    const stamp = measureStamp(node)
    let frame = 0,
      current = 0
    let pending: { top: number; target: HTMLElement } | undefined
    function update() {
      frame = 0
      const threshold = Math.min(innerHeight * 0.42, nav.offsetHeight + innerWidth * 0.38)
      const inFaq =
        faq.getBoundingClientRect().top <= threshold || scrollY + innerHeight >= document.documentElement.scrollHeight - 1
      const p = Math.max(0, Math.min(5, scrollY / chapterHeight))
      if (fixed) {
        current = inFaq ? 6 : Math.round(p)
        paintStory(node, sections, node.classList.contains('ss-live') ? p : Math.round(p))
      } else {
        current = inFaq ? 6 : Math.max(0, sections.filter((el) => el.getBoundingClientRect().top <= threshold).length - 1)
      }
      setActive(current)
      model?.update(p)
      if (pending && Math.abs(scrollY - pending.top) < 2) {
        pending.target.focus({ preventScroll: true })
        pending = undefined
      }
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    function jump(id: number, keepFocus = false, instant = false) {
      const index = Math.max(0, Math.min(6, id))
      const target = stops[index]
      const y = fixed && index < 6 ? index * chapterHeight : target.getBoundingClientRect().top + scrollY - nav.offsetHeight
      const top = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight))
      pending = keepFocus && index < 6 ? undefined : { top, target }
      const smooth = !instant && Math.abs(top - scrollY) < chapterHeight * 1.4
      window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' })
      onScroll()
    }
    navigate.current = jump
    function cancelJump() {
      pending = undefined
    }
    function clear() {
      model?.dispose()
      sections.forEach((section) => {
        section.inert = false
        section.removeAttribute('style')
      })
      node.removeAttribute('style')
    }
    function resize() {
      const next = pinned()
      const changedMode = next !== fixed
      if (changedMode) {
        clear()
        fixed = next
        model = bindFolder(node, fixed, onScroll)
      }
      chapterHeight = stride()
      // Keep the chapter across orientation changes without scrolling a phone when its keyboard opens.
      if (changedMode || (fixed ? viewportHeight !== innerHeight : viewportWidth !== innerWidth)) jump(current, true, true)
      viewportHeight = innerHeight
      viewportWidth = innerWidth
      onScroll()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('wheel', cancelJump, { passive: true })
    window.addEventListener('touchstart', cancelJump, { passive: true })
    window.addEventListener('resize', resize)
    update()
    return () => {
      cancelAnimationFrame(frame)
      stamp.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('wheel', cancelJump)
      window.removeEventListener('touchstart', cancelJump)
      window.removeEventListener('resize', resize)
      clear()
    }
  }, [])
  useLayoutEffect(() => {
    const index = scenes.indexOf(hash.slice(1))
    if (index < 0) return
    navigate.current(index)
  }, [hash])
  const jump: Jump = (...args) => navigate.current(...args)
  return { root, active, jump }
}
