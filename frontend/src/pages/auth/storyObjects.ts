import {
  BufferGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  ShaderMaterial,
  Shape,
} from 'three'

// Broad studio reflections and fine lathe marks in the same palette as the portal.
function alloy(amber = false) {
  return new ShaderMaterial({
    uniforms: { amber: { value: Number(amber) } },
    vertexShader: `
      varying vec3 n, p;
      void main() {
        n = normalMatrix * normal;
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n, p;
      uniform float amber;
      void main() {
        vec3 normal = normalize(n);
        vec3 r = reflect(vec3(0.,0.,-1.),normal);
        float s = r.y*.58 + r.x*.32 + p.y*.41 + p.x*.21;
        float grain = fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.98,73.73)))*29041.)-.5;
        float polish = .72+.16*cos(5.*s)+.13*cos(9.*s+.5)+.03*grain;
        polish -= .39*exp(-abs(s+.23)*16.)+.18*exp(-abs(s-.74)*22.);
        float band = pow(abs(sin(r.x*4.2+r.y*1.7)),10.);
        vec3 base = mix(vec3(1.,.95,.88), vec3(.74,.86,1.),smoothstep(-.3,.4,s));
        base *= polish * (.56 + .44*abs(normal.z));
        base += vec3(.28,.14,.03) * max(0.,-r.y);
        base += .12*sin(length(p.xy)*480.)*abs(normal.z)*.23;
        base = mix(base, vec3(1.,.31+.23*polish,.015),amber);
        base += .48 * band * (1.-abs(normal.z)) + .37*pow(abs(cos(6.*s)),36.);
        gl_FragColor = vec4(base,1.);
      }`,
  })
}

export function makeKey() {
  const group = new Group()
  const silver = alloy()
  const orange = alloy(true)
  function extrude(shape: Shape, depth: number, bevel: number, material = silver) {
    const geometry = new ExtrudeGeometry(shape, {
      depth,
      curveSegments: 64,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 6,
    })
    const mesh = new Mesh(geometry, material)
    mesh.position.z = -depth / 2
    group.add(mesh)
    return mesh
  }
  function ring(outer: number, inner: number, depth: number, bevel: number, accent = false) {
    const round = new Shape()
    round.absarc(0, 0, outer, 0, Math.PI * 2, false)
    const cut = new Path()
    cut.absarc(0, 0, inner, 0, Math.PI * 2, true)
    round.holes.push(cut)
    extrude(round, depth, bevel, accent ? orange : silver).position.x = -1.32
  }
  ring(1.04, 0.59, 0.21, 0.082)
  ring(0.922, 0.707, 0.37, 0.021, true)
  ring(0.841, 0.786, 0.414, 0.012)

  const blade = new Shape()
  blade.moveTo(-0.46, 0.26)
  for (const [x, y] of [
    [2.19, 0.26],
    [2.52, 0.005],
    [2.36, -0.24],
    [2.19, -0.24],
    [2.04, -0.04],
    [1.88, -0.24],
    [1.65, -0.24],
    [1.51, -0.12],
    [1.34, -0.24],
    [1.15, -0.24],
    [0.98, -0.045],
    [0.83, -0.045],
    [0.69, -0.24],
    [-0.46, -0.24],
  ])
    blade.lineTo(x, y)
  blade.closePath()
  extrude(blade, 0.154, 0.032)
  function block(left: number, right: number, bottom: number, top: number, depth: number, bevel: number) {
    const rect = new Shape()
    rect.moveTo(left, bottom)
    rect.lineTo(left, top)
    rect.lineTo(right, top)
    rect.lineTo(right, bottom)
    rect.closePath()
    extrude(rect, depth, bevel)
  }
  block(-0.35, -0.08, -0.356, 0.356, 0.286, 0.046)
  block(-0.025, 0.055, -0.341, 0.341, 0.267, 0.019)
  block(0.085, 2.175, 0.106, 0.156, 0.226, 0.018)
  return { group, fold: () => {} }
}

// The wing pivots follow the sloping creases from the tip to each side of the keel.
export function makePlane() {
  const group = new Group()
  const paper = new MeshStandardMaterial({ color: 0xfffaf0, side: DoubleSide, roughness: 0.83, flatShading: true })
  const trim = new MeshStandardMaterial({ color: 0xff5804, side: DoubleSide, roughness: 0.57, flatShading: true })
  function facet(parent: Group, points: number[], material = paper) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
    geometry.computeVertexNormals()
    parent.add(new Mesh(geometry, material))
  }
  const wings = [-1, 1].map((side) => {
    const hinge = new Group()
    hinge.position.x = 2.45
    hinge.rotation.z = -side * 0.082
    group.add(hinge)
    const wing = new Group()
    hinge.add(wing)
    const d = 3.56
    const base = [2.45 - d * Math.cos(0.082), side * d * Math.sin(0.082), 0]
    facet(group, [2.45, 0, 0, ...base, -1.85, 0, -0.89], trim)
    facet(group, [2.45, 0, 0, ...base, -1.14, 0, -0.17], paper)
    facet(wing, [0, 0, 0, -d, 0, 0, -4.77, 1.88 * side, 0])
    facet(wing, [0, 0, 0, -4.77, 1.88 * side, 0, -4.87, 2.04 * side, 0], trim)
    facet(wing, [0, 0, 0, -4.87, 2.04 * side, 0, -4.99, 2.23 * side, 0.008])
    return { wing, side }
  })
  return {
    group,
    fold: (angle: number) => {
      for (const { wing, side } of wings) wing.rotation.x = side * angle
    },
  }
}
