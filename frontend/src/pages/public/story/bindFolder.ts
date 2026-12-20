import { between } from './timing'

type Model = ReturnType<typeof import('./folder').createFolder>

/** Keep the static artwork in place until the first successful WebGL frame. */
export function bindFolder(root: HTMLElement, pinned: boolean, onChange: () => void) {
  const canvas = root.querySelector('canvas')!
  const hero = root.querySelector<HTMLElement>('.ss-s0')!
  const stage = root.querySelector<HTMLElement>('.ss-stage')!
  const photo = root.querySelector<HTMLImageElement>('.ss-stamp img')!
  let model: Model | undefined
  let disposed = false,
    lost = false,
    visible = true
  let frame = 0,
    last = 0,
    p = 0,
    x = 0,
    y = 0,
    mx = 0,
    my = 0

  function draw(now: number) {
    frame = 0
    if (!model || lost || !visible || document.hidden) return
    const ease = 1 - Math.exp(-Math.min(64, now - last) / 125)
    last = now
    mx += (x - mx) * ease
    my += (y - my) * ease
    model.draw(p, mx, my, now / 1000)
    if (!root.classList.contains('ss-live')) {
      root.classList.add('ss-live')
      onChange()
    }
    if (p < 0.3 || p > 4.8 || Math.abs(x - mx) + Math.abs(y - my) > 0.005) render()
  }
  function render() {
    if (model && !frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    // On compact layouts only the hero needs a drawing buffer. Its origin tracks the bottom of the copy.
    if (!pinned) {
      const gap = hero.getBoundingClientRect().bottom - hero.querySelector('.ss-actions')!.getBoundingClientRect().bottom
      const height = stage.clientWidth <= 760 ? Math.min(stage.clientWidth * 0.94, gap) : hero.offsetHeight
      canvas.style.height = height + 'px'
      canvas.style.top = hero.offsetHeight - height + 'px'
    }
    model?.resize(canvas.clientWidth, canvas.clientHeight)
    render()
  }
  function pointer(e: PointerEvent) {
    if (!visible || e.pointerType === 'touch') return
    x = (e.clientX / innerWidth) * 2 - 1
    y = (e.clientY / innerHeight) * 2 - 1
    render()
  }
  function onLost(e: Event) {
    e.preventDefault()
    lost = true
    root.classList.remove('ss-live')
    onChange()
  }
  function onRestore() {
    lost = false
    render()
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) render()
  })
  observer.observe(canvas)
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(pinned ? stage : hero)
  window.addEventListener('pointermove', pointer)
  document.addEventListener('visibilitychange', render)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestore)
  Promise.all([import('./folder'), photo.decode()])
    .then(([api]) => {
      if (disposed || !canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })) return
      model = api.createFolder(canvas, photo)
      resize()
    })
    .catch(() => root.classList.remove('ss-live'))

  return {
    update(progress: number) {
      p = pinned ? progress : 0
      if (!pinned) y = between(scrollY, 0, innerHeight)
      render()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      observer.disconnect()
      window.removeEventListener('pointermove', pointer)
      document.removeEventListener('visibilitychange', render)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestore)
      model?.dispose()
      root.classList.remove('ss-live')
      canvas.removeAttribute('style')
    },
  }
}
