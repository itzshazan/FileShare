import { DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { makePlane } from '../../auth/storyObjects'
import { between } from './timing'

// The plane is a separate articulated model. The illustration stays at its native aspect ratio.
export function createFlight(canvas: HTMLCanvasElement, initialPosition: number) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) return
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const scene = new Scene()
  const camera = new OrthographicCamera(0, 16, 3, 0, 0.1, 100)
  camera.position.z = 20
  const plane = makePlane()
  const sun = new DirectionalLight(0xfff5e6, 2.45)
  sun.position.set(-3, 6, 4)
  scene.add(plane.group, sun, new HemisphereLight(0xfcfdff, 0x7590b7, 1.8))
  plane.group.scale.setScalar(0.46)

  let frame = 0,
    started = 0,
    current = -1.5,
    origin = current,
    destination = current
  function draw(now: number) {
    frame = 0
    const t = Math.max(0, (now - started) / 1000)
    const u = between(t, 0, 1.23)
    const rise = Math.sin(u * Math.PI)
    const exit = destination < origin
    // On replay the plane exits to the right before coming in from the left.
    const distance = destination - origin + (exit ? 20 : 0)
    current = origin + distance * u
    if (current > 18) current -= 20
    const rest = between(t, 1.2, 4.9)
    const glide = (1 - rest) * Math.sin(2.3 * t)
    plane.group.position.set(current, 1.61 + 0.54 * rise + 0.088 * glide, 0)
    plane.group.rotation.set(
      -1.04 + 0.44 * rise + 0.08 * glide,
      0.42 - 0.5 * rise,
      0.32 + 0.22 * Math.sin(2 * Math.PI * u) + 0.05 * glide,
      'ZXY',
    )
    plane.fold(0.38 + 0.17 * rise + 0.05 * glide)
    renderer.render(scene, camera)
    if (t < 5) frame = requestAnimationFrame(draw)
  }
  function move(position: number) {
    origin = current
    destination = 16 * position
    started = performance.now()
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    renderer.render(scene, camera)
  }
  const bounds = new ResizeObserver(resize)
  bounds.observe(canvas)
  plane.group.position.x = current
  resize()
  move(initialPosition)
  canvas.addEventListener('webglcontextrestored', resize)
  return {
    move,
    dispose() {
      canvas.removeEventListener('webglcontextrestored', resize)
      bounds.disconnect()
      cancelAnimationFrame(frame)
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
