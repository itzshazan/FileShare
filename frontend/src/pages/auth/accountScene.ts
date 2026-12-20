import { DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { between } from '@/pages/public/story/timing'
import { makeKey, makePlane } from './storyObjects'

const secondsPerScene = 6
export function startAccountScene(canvas: HTMLCanvasElement, kind: 'login' | 'signup', onChapter: (index: number) => void) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) return
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 1, 20000)
  const plane = kind === 'signup'
  const object = plane ? makePlane() : makeKey()
  const model = object.group
  scene.add(model)
  if (plane) {
    const sun = new DirectionalLight(0xfff2db, 2.35)
    sun.position.set(-3, 5, 3)
    scene.add(sun, new HemisphereLight(0xf4faff, 0xb3c6e2, 1.55))
  }
  let width = 1,
    height = 1,
    compact = false,
    visible = false,
    frame = 0,
    last = 0,
    time = 0
  let previousChapter = -1,
    progress = 0,
    pointerX = 0,
    pointerY = 0,
    x = 0,
    y = 0
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!height || !width) return
    compact = innerWidth <= 760
    renderer.setPixelRatio(Math.min(1.7, devicePixelRatio, 1600 / Math.max(width, height)))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.z = height / (2 * Math.tan(Math.PI / 10))
    camera.updateProjectionMatrix()
    run()
  }

  function draw(now: number) {
    frame = 0
    if (!visible || document.hidden || context!.isContextLost()) return
    const dt = !last ? 0 : Math.min((now - last) * 0.001, 0.15)
    last = now
    time += dt
    const easing = 1 - Math.exp(-dt * 6)
    x += (pointerX - x) * easing
    y += (pointerY - y) * easing
    const playhead = (time / secondsPerScene) % 3
    const chapter = Math.floor(playhead)
    const fraction = playhead - chapter
    if (chapter !== previousChapter) {
      previousChapter = chapter
      onChapter(chapter)
    }
    const target = chapter + (((chapter + 1) % 3) - chapter) * between(fraction, 0.67, 1)
    progress += (target - progress) * (1 - Math.exp(-dt * 5))
    const entry = 1 - between(time, 0, 1.75)
    const first = between(progress, 0, 1)
    const second = between(progress, 1, 2)
    const wave = Math.sin(time * 1.18)
    const drift = Math.sin(time * 0.74)
    // A shorter panorama sits above the form on phones. Keep the whole object in view.
    const span = compact ? Math.min(width * 0.47, height * (plane ? 0.78 : 0.97)) : Math.min(width * 0.55, height * 0.435)
    const center = compact ? (plane ? 0.43 : 0.5) : plane ? 0.325 : 0.337
    if (plane) {
      object.fold(0.18 + entry * 0.96 + first * 0.48 - second * 0.54 + 0.04 * wave)
      model.rotation.set(
        -0.86 + 0.38 * first - 0.62 * second + 0.1 * drift + y * 0.25,
        0.14 - 0.61 * first + 0.79 * second + 0.22 * x,
        0.39 + 0.18 * first - 0.33 * second + 0.075 * wave - entry * 0.74,
        'ZXY',
      )
      model.position.set(
        span * (0.04 + 0.137 * first - 0.26 * second - entry * 0.82 + x * 0.06),
        height * (0.5 - center) + span * (0.018 * wave - 0.12 * entry + 0.08 * first - 0.15 * second - y * 0.046),
        span * (-0.55 * entry - 0.38 * first + 0.44 * second),
      )
      model.scale.setScalar(span / 5.4)
    } else {
      model.rotation.set(
        0.18 + 0.27 * first + second * Math.PI * 2 + 0.09 * wave + y * 0.28,
        -0.3 + 0.97 * first - 0.52 * second + 0.1 * drift + x * 0.36,
        -0.66 + 0.71 * first - 1.06 * second - 0.7 * entry + 0.06 * drift,
        'ZXY',
      )
      model.position.set(
        (x * 0.037 - 0.015 - 0.18 * entry) * span,
        height * (0.5 - center) + span * (0.025 * wave - 0.08 * entry - 0.055 * first + 0.08 * second - y * 0.06),
        span * (-0.76 * entry + 0.12 * first - 0.57 * second),
      )
      model.scale.setScalar(span / 5)
    }
    renderer.render(scene, camera)
    run()
  }
  function run() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function pointer(event: PointerEvent) {
    if (event.pointerType === 'touch' || !visible) return
    pointerX = (2 * event.clientX) / innerWidth - 1
    pointerY = (2 * event.clientY) / innerHeight - 1
  }
  function lost(event: Event) {
    event.preventDefault()
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    last = 0
    run()
  })
  const sizing = new ResizeObserver(resize)
  visibility.observe(canvas)
  sizing.observe(canvas)
  window.addEventListener('pointermove', pointer)
  document.addEventListener('visibilitychange', run)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', run)
  resize()
  return {
    dispose() {
      visibility.disconnect()
      sizing.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', pointer)
      document.removeEventListener('visibilitychange', run)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', run)
      scene.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return
        mesh.geometry.dispose()
        mesh.material.dispose()
      })
      renderer.dispose()
    },
  }
}
