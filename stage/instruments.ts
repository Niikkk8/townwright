// The real things on the drawing: what a draughtsman holds. Drawn things are lines; these are solid, lit and heavy.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOOK } from './look.ts'
import { rgb } from './ink.ts'

export const CALM = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (u: number) => { u = clamp(u); return u * u * (3 - 2 * u) }
export const out = (u: number) => 1 - (1 - clamp(u)) ** 3

// ---- shapes: every part is painted by vertex, so an instrument is one or two meshes
export const BRASS = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.27 })
export const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.42 })
export const paint = (g: THREE.BufferGeometry, hex: string) => {
  const p = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = p.attributes.position!.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  p.setAttribute('color', new THREE.BufferAttribute(a, 3)); p.deleteAttribute('uv')
  return p
}
export const weld = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts)
export const lathe = (points: [r: number, y: number][], n = 28) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n)
const GOLD = '#d3a24a', GOLD2 = '#a87a30', STEEL = '#d7dde4'
export { GOLD, GOLD2, STEEL }

let kit: { stamp: THREE.BufferGeometry; eraser: THREE.BufferGeometry; pencil: THREE.BufferGeometry } | undefined
export const shapes = () => (kit ??= {
  // a wooden stamp: rubber, block, brass collar, turned handle. Its rubber is 1 by 0.5 and it stands on y = 0
  stamp: weld(
    paint(new RoundedBoxGeometry(0.98, 0.05, 0.48, 2, 0.012).translate(0, 0.025, 0), '#8f2f25'),
    paint(new RoundedBoxGeometry(1.04, 0.15, 0.54, 3, 0.035).translate(0, 0.12, 0), '#8a5a2f'),
    paint(new THREE.BoxGeometry(1.045, 0.012, 0.545).translate(0, 0.12, 0), '#6d431f'),
    paint(lathe([[0.001, 0.19], [0.15, 0.19], [0.155, 0.215], [0.13, 0.235]]), '#caa050'),
    paint(lathe([[0.13, 0.235], [0.075, 0.27], [0.06, 0.33], [0.075, 0.4], [0.12, 0.47], [0.15, 0.55]]), '#7c4a22'),
    paint(lathe([[0.15, 0.55], [0.154, 0.565], [0.15, 0.58]]), '#4e2c12'),
    paint(lathe([[0.15, 0.58], [0.158, 0.64], [0.14, 0.71], [0.09, 0.76], [0.001, 0.775]]), '#925c2e'),
  ),
  // a rubber, half out of its card sleeve. 1 long, its working end at x = -0.5
  eraser: weld(
    paint(new RoundedBoxGeometry(1, 0.36, 0.3, 4, 0.07), '#f3efe6'),
    paint(new RoundedBoxGeometry(0.6, 0.385, 0.325, 2, 0.02).translate(0.2, 0, 0), '#1c4a8a'),
    paint(new THREE.BoxGeometry(0.1, 0.39, 0.33).translate(-0.03, 0, 0), '#d8d1bf'),
    paint(new THREE.BoxGeometry(0.035, 0.392, 0.332).translate(0.06, 0, 0), '#d9472f'),
  ),
  // a pencil lying along x, its point at 0
  pencil: weld(
    paint(new THREE.ConeGeometry(0.012, 0.045, 10).rotateZ(Math.PI / 2).translate(0.0225, 0, 0), '#c22d16'),
    paint(new THREE.CylinderGeometry(0.0125, 0.034, 0.1, 6).rotateZ(Math.PI / 2).translate(0.095, 0, 0), '#e3bd86'),
    paint(new THREE.CylinderGeometry(0.034, 0.034, 0.85, 6).rotateZ(Math.PI / 2).translate(0.57, 0, 0), '#c8321c'),
    paint(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12).rotateZ(Math.PI / 2).translate(1.0, 0, 0), '#caa050'),
  ),
})

// ---- shadows on the paper, all of them in one draw. Things ask for one each frame; it is what gives them weight.
const DARK = { room: 160, wide: 8 }
export class Shade {
  data: THREE.InstancedInterleavedBuffer
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  n: number
  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry()
    g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(DARK.room * DARK.wide), DARK.wide, 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('ends', new THREE.InterleavedBufferAttribute(this.data, 4, 0)); g.setAttribute('how', new THREE.InterleavedBufferAttribute(this.data, 4, 4))
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `
attribute vec4 ends, how; varying vec2 q; flat varying vec3 k;
void main(){
  vec2 a = ends.xy, b = ends.zw, d = b - a; float l = length(d); d = l > .001 ? d / l : vec2(1., 0.);
  float w = how.x; q = vec2(mix(-w, l + w, position.x), position.y * w); k = vec3(l, w, how.y);
  vec2 p = a + d * q.x + vec2(-d.y, d.x) * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .022, p.y, 1.);
}`, fragmentShader: `
varying vec2 q; flat varying vec3 k;
void main(){ float d = length(vec2(q.x - clamp(q.x, 0., k.x), q.y)) / k.y, a = smoothstep(1., .15, d) * k.z; if (a < .01) discard; gl_FragColor = vec4(.012, .035, .085, a); }` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.n = 0; scene.add(this.mesh)
  }
  // the shadow of a rod from a to b (points in the world), lit from the upper left like the buildings
  rod(a: THREE.Vector3, b: THREE.Vector3, width: number, dark = 0.6) {
    if (this.n >= DARK.room) return
    const high = Math.max(0, Math.min(a.y, b.y)), o = this.n++ * DARK.wide, k = this.data.array
    k[o] = a.x + a.y * 0.42; k[o + 1] = a.z - a.y * 0.3; k[o + 2] = b.x + b.y * 0.42; k[o + 3] = b.z - b.y * 0.3
    k[o + 4] = width * (1 + high * 0.35); k[o + 5] = dark / (1 + high * 0.45)
  }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.data.needsUpdate = true; this.n = 0 }
}

interface Crumb {
  life: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  spin: number
  size: number
  lying?: boolean
}
// ---- what a rubber leaves: 240 bits that fall, bounce once and lie on the paper for a while
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color()
export class Crumbs {
  list: Crumb[]
  next: number
  alive: boolean
  mesh: THREE.InstancedMesh
  constructor(scene: THREE.Scene, n = 240) {
    this.list = Array.from({ length: n }, () => ({ life: 0 } as Crumb)); this.next = 0; this.alive = false
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0).scale(1, 0.5, 0.62), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n)
    this.mesh.frustumCulled = false; this.mesh.visible = false
    M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, C.set('#fff')) }
    scene.add(this.mesh)
  }
  drop(at: THREE.Vector3, push: THREE.Vector3, colour: string, size: number) {
    const i = this.next, c = this.list[i]; this.next = (i + 1) % this.list.length
    Object.assign(c, { x: at.x, y: at.y, z: at.z, vx: push.x, vy: push.y, vz: push.z, size, life: 8 + Math.random() * 1.5, rx: Math.random() * 6, ry: Math.random() * 6, spin: 6 + Math.random() * 9 })
    this.mesh.setColorAt(i, C.set(colour)); this.mesh.instanceColor!.needsUpdate = true; this.alive = true
  }
  update(dt: number) {
    if (!this.alive) return
    let any = false
    this.list.forEach((c, i) => {
      if (c.life <= 0) return
      any = true; c.life -= dt
      if (!c.lying) {
        c.vy -= 13 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.spin * dt; c.ry += c.spin * dt * 0.7
        if (c.y < c.size * 0.4) { c.y = c.size * 0.4; if (c.vy < -1.6) { c.vy *= -0.24; c.vx *= 0.5; c.vz *= 0.5; c.spin *= 0.5 } else { c.lying = true; c.rx = 0 } }
      }
      M.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E.set(c.rx, c.ry, 0)), S.setScalar(c.size * clamp(c.life / 0.8)))
      this.mesh.setMatrixAt(i, M)
      if (c.life <= 0) c.lying = false
    })
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = this.alive = any
  }
  clear() { for (const c of this.list) { c.life = 0; c.lying = false } this.mesh.visible = this.alive = false }
}

export type PrintRow = [text: string, tall: number]
/** Where a stamp comes down: its middle, width, turn and ink. */
export interface Print { x: number; z: number; w: number; yaw?: number; colour: string }
// ---- what a stamp leaves. One picture holds 32 of them, one draw shows them; the oldest is given up for the 33rd.
const CELL = [512, 256] as const, GRID = [4, 8] as const, ROOM = 32, WIDE = 12
export class Prints {
  renderer: THREE.WebGLRenderer
  keys: Map<string, number>
  next: number
  map: THREE.Texture
  data: THREE.InstancedInterleavedBuffer
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.renderer = renderer; this.keys = new Map(); this.next = 0
    this.map = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: CELL[0] * GRID[0], height: CELL[1] * GRID[1] }))
    this.map.anisotropy = 8; renderer.initTexture(this.map)
    const g = new THREE.InstancedBufferGeometry()
    g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(ROOM * WIDE), WIDE, 1).setUsage(THREE.DynamicDrawUsage)
    let at = 0; for (const [name, n] of [['at', 4], ['size', 4], ['hue', 4]] as const) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, n, at)); at += n }
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: this.map } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `
attribute vec4 at, size, hue; varying vec2 u, w; flat varying vec4 c;
void main(){ // at: x, y, z, turn. size: width, depth, cell
  vec2 p = (position.xy - .5) * size.xy; float a = cos(at.w), b = sin(at.w); w = p; c = hue;
  u = (vec2(mod(size.z, ${GRID[0]}.), floor(size.z / ${GRID[0]}. + .001)) + position.xy) / vec2(${GRID[0]}., ${GRID[1]}.);
  gl_Position = hue.a <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at.x + p.x * a - p.y * b, at.y, at.z - p.y * a - p.x * b, 1.);
}`, fragmentShader: `
uniform sampler2D map; varying vec2 u, w; flat varying vec4 c;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main(){ // rubber never prints evenly: thin patches, and specks it missed
  float a = texture2D(map, u).a, seed = c.a * 7.;
  a *= smoothstep(.1, .42, n(w * 2.1 + seed) * .6 + n(w * 7. + seed) * .4) * .35 + .65;
  a *= smoothstep(.13, .24, n(w * 15. + seed)) * smoothstep(.06, .12, n(w * 34. - seed));
  if (a < .02) discard;
  gl_FragColor = vec4(c.rgb, a);
}` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; scene.add(this.mesh)
  }
  // rows: [[text, height in the cell], ...] one under the other inside a double border
  put(key: string, rows: PrintRow[], { x, z, w, yaw = 0, colour }: Print) {
    let i = this.keys.get(key)
    if (i === undefined) { i = this.next; this.next = (i + 1) % ROOM; for (const [k, v] of this.keys) if (v === i) this.keys.delete(k); this.keys.set(key, i) }
    const c = Object.assign(document.createElement('canvas'), { width: CELL[0], height: CELL[1] }), g = c.getContext('2d')!
    g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = 'round'
    g.lineWidth = 11; g.beginPath(); g.roundRect(12, 12, CELL[0] - 24, CELL[1] - 24, 20); g.stroke()
    g.lineWidth = 4; g.beginPath(); g.roundRect(27, 27, CELL[0] - 54, CELL[1] - 54, 10); g.stroke()
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    const all = rows.reduce((s, r) => s + r[1], 0), gap = (CELL[1] - 66 - all) / (rows.length + 1)
    let y = 33
    for (const [text, tall] of rows) {
      y += gap + tall
      g.font = `400 ${tall / 0.7}px "${LOOK.face}", system-ui`; const wide = g.measureText(text).width, fit = Math.min(1, (CELL[0] - 84) / wide)
      g.save(); g.translate(CELL[0] / 2, y); g.scale(fit, 1); g.lineWidth = tall * 0.1; g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore()
    }
    const t = new THREE.CanvasTexture(c)
    this.renderer.copyTextureToTexture(t, this.map, null, new THREE.Vector2((i % GRID[0]) * CELL[0], Math.floor(i / GRID[0]) * CELL[1])); t.dispose()
    this.data.array.set([x, 0.03, z, yaw, w, w / 2, i, 0, ...rgb(colour), 0.5 + (i % 17) / 40], i * WIDE)
    this.sent()
  }
  drop(key: string) { const i = this.keys.get(key); if (i === undefined) return; this.data.array[i * WIDE + 11] = 0; this.keys.delete(key); this.sent() }
  sent() { this.data.needsUpdate = true; this.mesh.geometry.instanceCount = ROOM; this.mesh.visible = this.keys.size > 0 }
  clear() { this.data.array.fill(0); this.keys.clear(); this.next = 0; this.sent() }
}

export type Tool = THREE.Mesh & { moved?: boolean }
// ---- things that come down, do one job and go. Each keeps a few bodies and lends them out.
export class Pool {
  free: Tool[]
  all: Tool[]
  constructor(scene: THREE.Scene, shape: THREE.BufferGeometry, n: number) { this.free = []; this.all = Array.from({ length: n }, () => { const m = new THREE.Mesh(shape, PAINT); m.visible = false; m.frustumCulled = false; scene.add(m); this.free.push(m); return m }) }
  take() { const m = this.free.pop(); if (m) { m.visible = true; m.rotation.set(0, 0, 0) } return m ?? null }
  give(m: Tool | null | undefined) { if (m && !this.free.includes(m)) { m.visible = false; this.free.push(m) } }
}
