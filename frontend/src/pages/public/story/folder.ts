import {
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  WebGLRenderer,
  MathUtils,
  Vector3,
  type Texture,
} from 'three'
import { acrylic, metal } from './materials'
import { between, phase } from './timing'

function rounded(w: number, height: number, tab = false, radius = 0.25) {
  const path = new Shape()
  const x = w / 2,
    y = height,
    r = radius
  path.moveTo(-x + r, 0)
  path.lineTo(x - r, 0)
  path.quadraticCurveTo(x, 0, x, r)
  path.lineTo(x, y - r)
  path.quadraticCurveTo(x, y, x - r, y)
  if (tab) {
    path.lineTo(-1.15, y)
    path.bezierCurveTo(-1.55, y, -1.51, y + 0.8, -2.1, y + 0.8)
    path.lineTo(-x + 0.62, y + 0.8)
    path.quadraticCurveTo(-x, y + 0.8, -x, y + 0.16)
  } else {
    path.lineTo(-x + r, y)
    path.quadraticCurveTo(-x, y, -x, y - r)
  }
  path.lineTo(-x, r)
  path.quadraticCurveTo(-x, 0, -x + r, 0)
  return path
}

function card(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const image = document.createElement('canvas')
  image.width = 900
  image.height = Math.floor((900 * h) / w)
  const ctx = image.getContext('2d')!
  ctx.scale(900 / w, 900 / w)
  paint(ctx)
  const map = new CanvasTexture(image)
  map.colorSpace = SRGBColorSpace
  map.repeat.set(1 / w, 1 / h)
  map.offset.set(0.5, 0)
  map.anisotropy = 4
  return new Mesh(new ShapeGeometry(rounded(w, h, false, 0.15)), new MeshBasicMaterial({ map, side: DoubleSide }))
}

const deg = MathUtils.degToRad
const mix = MathUtils.lerp

/** A single articulated model in pixel units, viewed through an orthographic product camera. */
export function createFolder(canvas: HTMLCanvasElement, photo: HTMLImageElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 500000)
  camera.position.z = 250000
  const folder = new Group()
  scene.add(folder)
  const orange = acrylic(false)
  const glass = acrylic(true)
  const brushed = metal(true)
  const rim = metal(false)
  function shell(height: number, isFront: boolean) {
    const geo = new ExtrudeGeometry(rounded(10, height, !isFront, 0.42), {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.088,
      bevelSize: 0.085,
      bevelSegments: 10,
      curveSegments: 16,
    })
    const material = isFront ? glass : orange
    material.uniforms.h.value = height
    const plate = new Mesh(geo, material)
    folder.add(plate)
    return plate
  }
  const back = shell(6.55, false)
  const front = shell(5.92, true)
  front.renderOrder = 2
  back.position.set(0, -3.48, -0.42)
  front.position.set(0, -3.48, 0.35)
  const lock = new Group()
  front.add(lock)
  lock.position.set(3.58, 1.43, 0.22)
  const barrel = new Mesh(new CylinderGeometry(0.78, 0.8, 0.22, 96), rim)
  barrel.rotation.x = Math.PI / 2
  lock.add(barrel)
  const face = new Mesh(new CircleGeometry(1, 128), brushed)
  face.scale.setScalar(0.777)
  face.position.z = 0.119
  lock.add(face)
  const paper = card(9.32, 6.48, (ctx) => {
    ctx.fillStyle = '#e5ddce'
    ctx.fillRect(0, 0, 10, 7)
    ctx.fillStyle = '#fffaf3'
    ctx.fillRect(0.04, 0.05, 9.24, 6.39)
    ctx.fillStyle = '#45413e'
    for (let n = 0; n < 18; n++) ctx.fillRect(0.45, 0.56 + n * 0.295, n % 4 === 0 ? 6.7 : 8.28, n === 0 ? 0.035 : 0.017)
  })
  const arch = card(7.4, 5.12, (ctx) => {
    ctx.fillStyle = '#bbb5af'
    ctx.fillRect(0, 0, 8, 6)
    ctx.fillStyle = '#fffefa'
    ctx.fillRect(0.022, 0.015, 7.36, 5.09)
    ctx.drawImage(
      photo,
      photo.naturalWidth * 0.245,
      0,
      photo.naturalWidth * 0.755,
      photo.naturalHeight,
      0.22,
      0.2,
      6.96,
      4.68,
    )
  })
  const music = card(4.05, 3.48, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 4, 4)
    g.addColorStop(0, '#49423e')
    g.addColorStop(1, '#141316')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4.05, 3.48)
    ctx.fillStyle = '#fff'
    for (let i = 0; i < 33; i++) {
      const t = i / 32
      const s = 0.046 + Math.abs(Math.sin(17 * t) * Math.sin(Math.PI * t)) * (0.65 + 0.22 * Math.sin(72 * t))
      ctx.fillRect(0.31 + i * 0.106, 0.86 - s / 2, 0.035, s)
    }
  })
  folder.add(paper, arch, music)
  const center = new Vector3()
  let width = 1,
    height = 1

  function resize(w: number, h: number) {
    width = w
    height = h
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h / 2
    camera.bottom = -h / 2
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio, 2450 / w))
    renderer.setSize(w, h, false)
  }

  function draw(progress: number, mouseX: number, mouseY: number, time: number) {
    // Switch from macro to wide while the keyhole fills the viewport.
    const macro = progress >= 1 && progress < 1.56
    const a = phase(macro ? 1 : progress)
    if (a.index === 0) a.t = between(progress, 0.32, 0.8)
    if (a.index === 1 && !macro) a.t = 0.86 + 0.14 * between(progress, 1.56, 1.84)
    const zoom = between(progress, 0.32, 0.8)
    const dive = macro ? between(progress, 1.22, 1.54) : 0
    const reveal = between(progress, 1.56, 1.86)
    const shut = between(progress, 0.09, 0.35)
    const dark = progress < 1.56 ? zoom : 0
    const opened = 1 - shut + reveal
    const scale = (values: number[]) => mix(values[a.index], values[a.index + 1], a.t)
    const w = width,
      h = height
    const pointer = scale([1, 0.12, 0.26, 0.08, 0.15, 0.8])
    const compact = w <= 760
    const s = scale([
      compact ? Math.min(w * 0.81, h * 0.99) : Math.min(w * 0.45, h * 0.8),
      Math.min(h * 3.18, w * 1.65),
      Math.min(w * 0.5, h * 0.86),
      Math.min(w * 0.665, h * 1.26),
      Math.min(w * 0.83, h * 1.52),
      Math.min(w * 0.315, h * 0.6),
    ])
    const objWidth = s * (1 + 10 * dive)
    const x = scale([compact ? 0.5 : 0.716, 0.224, 0.69, 0.5, 0.5, 0.701])
    const y = scale([0.5, 0.5, 0.519, 0.5 + Math.min(0.183, (0.103 * w) / h), 0.512, 0.505])
    const beta = Math.sin(time * 1.55)
    folder.rotation.set(
      deg(scale([10, 0, 7, 76, 4, 6]) - mouseY * 6 * pointer),
      deg(scale([-21, -10, -13, 0, -4, -20]) + mouseX * 9 * pointer + beta * pointer),
      deg(scale([-5, 16, -5, 0, 3, -5]) + 1.45 * mouseX * pointer),
      'ZXY',
    )
    folder.scale.setScalar(objWidth / 10)
    folder.scale.y *= scale([1, 1, 1, 1, 0.618, 1])
    lock.position.x = scale([3.58, 3.58, 3.58, 3.58, 4.28, 3.58])
    const discScale = scale([1, 1, 0.61, 0.59, 0.53, 0.95])
    lock.scale.set(discScale, discScale * scale([1, 1, 1, 1, 1.6, 1]), discScale)
    const first = 1 - between(progress, 0.06, 0.3)
    const sound = 1 - between(progress, 0.02, 0.26)
    const docs = scale([1, 0, 1, 0, 0, 0.51]) * opened
    const cover = scale([1, 0, 0.45, 0.15, 0, 0.12]) * opened
    front.rotation.x = deg(27 * cover)
    back.rotation.x = deg(-11 * cover)
    // The objects are separate solid plates and cards, each with its own hinge or slide.
    paper.position.set(-0.25, -3.22 + 1.12 * first, -0.16)
    paper.scale.y = 0.83 + 0.17 * first
    paper.rotation.set(-0.135 * cover, 0, 0.205 * first)
    arch.position.set(-0.035, -2.99 + 1.74 * docs + 0.2 * between(progress, 4.5, 4.9), 0.075)
    arch.rotation.set(0.026 * cover, 0, 0.205 * docs)
    music.position.set(2.27, -2.25 + 2 * sound, 0.23)
    music.rotation.set(0.17 * cover, 0, 0.172 * sound)
    paper.visible = first > 0.04
    music.visible = sound > 0.04
    arch.visible = docs > 0.06
    brushed.uniforms.turn.value = (shut - reveal) * Math.PI * 2
    glass.uniforms.dark.value = dark
    orange.uniforms.dark.value = dark
    folder.position.set(0, 0, 0)
    const aim = macro ? between(progress, 1.2, 1.38) : 0
    // Aim at the round opening in the lock instead of the centre of its metal housing.
    face.localToWorld(center.set(0, 0.105 * aim, 0))
    folder.position.x = (mix(x, 0.5, aim) - 0.5) * w - dark * center.x
    folder.position.y = (0.5 - mix(y, 0.5, aim)) * h - dark * center.y + beta * pointer * h * 0.009
    renderer.render(scene, camera)
  }
  /** The guide follows one photograph as the folder closes and opens again. */
  function drawJourney(step: number, time: number) {
    const close = between(step, 0.06, 0.76)
    const release = between(step, 1.19, 1.91)
    const sealed = close - release
    const bob = Math.sin(time * 1.4)
    const span = Math.min(width * 0.87, height * 0.81) * (1 + sealed * 0.05 - release * 0.13)
    folder.scale.setScalar(span / 10)
    folder.rotation.set(
      deg(7 + 4 * sealed),
      deg(-22 + 42 * close - 34 * release + bob * 1.8),
      deg(-7 + 12 * close - 9 * release),
      'ZXY',
    )
    folder.position.set(0, span * (-0.105 + sealed * 0.1 - 0.082 * release + 0.012 * bob), 0)
    const open = 1 - sealed
    front.rotation.x = deg(26 * open)
    back.rotation.x = deg(-12 * open)
    brushed.uniforms.turn.value = Math.PI * 2 * (between(step, 0.5, 0.95) - between(step, 1.02, 1.38))
    paper.visible = music.visible = false
    arch.visible = sealed < 0.99
    arch.scale.setScalar(1.1)
    arch.position.set(-0.07, -3.27 + open * (3.61 + 1.88 * release + bob * 0.072), 0.08)
    arch.rotation.set(0, 0, deg(open * (14 - 16 * release)))
    renderer.render(scene, camera)
  }
  return {
    resize,
    draw,
    drawJourney,
    dispose() {
      const textures = new Set<Texture>()
      scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return
        obj.geometry.dispose()
        if (obj.material.map) textures.add(obj.material.map)
        obj.material.dispose()
      })
      textures.forEach((t) => t.dispose())
      renderer.dispose()
    },
  }
}
