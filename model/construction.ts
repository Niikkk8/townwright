// A building site: scaffolding up the sides, the steel frame of the next floor, a tower crane and the materials lying about.
// Every part is a kit model.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { material, piece } from './kit.ts'
import type { House } from './types.ts'

const STEP = 1.25, MAST = 1.2, SITES = 3
// the factory kit in site colours
const YELLOW = { all: '#f2b52a' }
const SCAFFOLD = { all: '#b9c2cc' }, STEEL = { all: '#c4553a' }, DARK = { all: '#353f49' }, PLANK = { all: '#c89a62' }
const Q = Math.PI / 2
// the road and car packs are drawn much smaller than the town
const at = (name: string, x: number, z: number, s: number, yaw = 0, y = 0) => piece(name, { x, y, z, w: s, h: s, d: s, yaw, raw: true })

// one level of scaffolding on both sides of a building W wide, and along the back
function level(W: number, D: number) {
  const out: THREE.BufferGeometry[] = [], back = -Math.min(D, 3) - 0.35, front = 0.55, deep = front - back, mid = (front + back) / 2
  for (const [a, side] of [[-0.62, 1], [W + 0.62, -1]]) {
    for (const x of [a, a + side * 0.44]) out.push(piece('fac/structure-yellow-medium', { x, z: mid, w: 0.12, h: STEP, d: deep, paint: SCAFFOLD }))
    out.push(piece('fac/box-large', { x: a + side * 0.22, y: STEP - 0.09, z: mid, w: 0.56, h: 0.07, d: deep + 0.1, paint: PLANK }))
  }
  out.push(piece('fac/box-large', { x: W / 2, y: STEP - 0.09, z: back + 0.05, w: W + 0.3, h: 0.07, d: 0.36, paint: PLANK }))
  return mergeGeometries(out)
}
// the bare frame of the floor that is about to exist
function frameTop(W: number, D: number) {
  const out: THREE.BufferGeometry[] = [], back = -Math.min(D, 3) + 0.15, n = Math.max(1, Math.round(W / 1.5))
  for (let i = 0; i <= n; i++) {
    const x = 0.08 + (i * (W - 0.16)) / n
    for (const z of [-0.18, back]) out.push(piece('kit/column-thin', { x, z, w: 0.14, h: 1.05, d: 0.14, paint: STEEL }))
    out.push(piece('kit/column-thin', { x, y: 1.02, z: back, w: 0.12, h: -back - 0.18, d: 0.12, paint: STEEL }).translate(0, 0, -back).rotateX(0))
  }
  for (const z of [-0.18, back]) out.push(piece('kit/column-thin', { x: 0.08, y: 0, w: 0.13, h: W - 0.16, d: 0.13, roll: -Q, paint: STEEL }).translate(0, 1.02, z))
  return mergeGeometries(out)
}
// things on the ground at both ends
function yard(W: number) {
  const L = -1.3, R = W + 1.3, out: THREE.BufferGeometry[] = []
  for (const [x, z] of [[-0.6, 2.0], [0.15, 2.25], [W - 0.15, 2.25], [W + 0.6, 2.0]]) out.push(at('roads/construction-cone', x, z, 5.5))
  for (const x of [L - 0.3, R + 0.3]) out.push(at('roads/construction-barrier', x, 2.05, 4.6, Q), at('roads/construction-light', x + 0.75, 2.1, 3.6))
  out.push(at('car/tractor-shovel', R + 0.5, 0.6, 0.72, -0.9), at('fac/box-large', L - 0.1, 1.2, 0.7, 0.2), at('fac/box-small', L + 0.55, 1.35, 0.7, -0.3), at('fac/box-small', L - 0.1, 1.2, 0.6, 0.6, 0.39), at('nat/log_stack', L - 0.3, 0.2, 1.3, Q))
  return mergeGeometries(out)
}
// a square lattice, one unit tall
const lattice = () => [0, Q].flatMap((yaw) => [-0.26, 0.26].map((x) => piece('fac/structure-yellow-medium', { x, w: 0.12, h: 1, d: 0.62, paint: YELLOW }).rotateY(yaw)))
const mast = () => mergeGeometries(lattice().map((g) => g.scale(1, MAST, 1)))
function jib() {
  const out: THREE.BufferGeometry[] = [], len = 6.4, back = -2.2, n = 6, each = (len - back) / n
  for (let i = 0; i < n; i++) for (const z of [-0.2, 0.2]) out.push(piece('fac/structure-yellow-medium', { w: 0.1, h: each, d: 0.45, roll: -Q, paint: YELLOW }).rotateX(Q).translate(back + i * each, 0.02, z))
  for (let i = 0; i < 3; i++) out.push(piece('fac/box-large', { x: back + 0.3 + i * 0.34, y: -0.55, w: 0.32, h: 0.55, d: 0.7, paint: { all: i % 2 ? '#8d969e' : '#a5aeb6' } }))
  out.push(piece('mod/building-window', { x: 0.6, y: -0.62, z: 0.25, w: 0.75, h: 0.6, d: 0.6, paint: { '15,3': '#f4efe4', '11,2': '#4d7fa3' } }))
  out.push(piece('kit/column-thin', { w: 0.14, h: 1.25, d: 0.14, paint: YELLOW }))
  for (const [x, y] of [[len - 0.4, 0.2], [back + 0.3, 0.1]]) { const run = Math.hypot(x, 1.25 - y); out.push(piece('kit/column-thin', { w: 0.04, h: run, d: 0.04, roll: Math.atan2(-x, y - 1.25), paint: DARK }).translate(0, 1.25, 0)) }
  return mergeGeometries(out)
}
const load = () => mergeGeometries([piece('fac/box-large', { y: -0.7, w: 0.95, h: 0.5, d: 0.6 }), piece('kit/column-thin', { y: -0.22, w: 0.06, h: 0.22, d: 0.06, paint: DARK }), ...[-0.4, 0.4].map((x) => piece('kit/column-thin', { x, y: -0.24, w: 0.035, h: 0.44, d: 0.035, roll: Math.PI - x * 1.9, paint: DARK }))])

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o }

export class Site {
  mat: THREE.MeshStandardMaterial
  w!: number
  o: THREE.Group
  levels: THREE.Mesh[]
  masts: THREE.Mesh[]
  shared: Record<'mast' | 'jib' | 'load' | 'line', THREE.BufferGeometry>
  crane: THREE.Group
  head: THREE.Mesh
  line: THREE.Mesh
  load: THREE.Mesh
  b: House | null
  k: number
  ground!: THREE.Mesh
  top!: THREE.Mesh
  shape!: THREE.BufferGeometry
  constructor(set: THREE.Group) {
    this.mat = material({ moving: true }); this.o = new THREE.Group(); this.o.visible = false; set.add(this.o)
    this.levels = []; this.masts = []; this.shared = { mast: mast(), jib: jib(), load: load(), line: piece('kit/column-thin', { w: 0.03, h: 1, d: 0.03, paint: DARK }).translate(0, -1, 0) }
    this.crane = new THREE.Group(); this.head = mesh(this.shared.jib, this.mat, this.crane); this.line = mesh(this.shared.line, this.mat, this.head); this.load = mesh(this.shared.load, this.mat, this.head); this.o.add(this.crane)
    this.b = null; this.k = 0
  }
  start(b: House) {
    this.b = b; this.k = 0; this.o.visible = true; this.fit(b)
  }
  fit(b: House) { // made to measure, again when new long lines make the building wider
    for (const m of [...this.levels, this.ground, this.top]) if (m) { this.o.remove(m); m.geometry.dispose() }
    this.levels = []; this.w = b.w; this.shape = level(b.w, b.d)
    this.ground = mesh(yard(b.w), this.mat, this.o); this.top = mesh(frameTop(b.w, b.d), this.mat, this.o)
    this.o.traverse((x) => x.layers.set(1))
  }
  update(dt: number, on: boolean, now: number) {
    const b = this.b
    if (!b) return
    this.k = Math.min(1, Math.max(0, this.k + dt * (on ? 1.2 : -0.9)))
    if ((!on && this.k <= 0) || b.gone) { this.b = null; this.o.visible = false; return }
    if (Math.abs(b.w - this.w) > 0.15) this.fit(b)
    const L = b.lot, e = 1 - (1 - this.k) ** 3
    this.o.position.set(L.x, L.y, L.z)
    const want = Math.max(1, Math.ceil((b.high + 0.6) / STEP))
    while (this.levels.length < want) { const m = mesh(this.shape, this.mat, this.o); m.layers.set(1); this.levels.push(m) }
    this.levels.forEach((m, i) => { const s = i < want ? Math.min(1, Math.max(0.001, e * want - i)) : 0.001; m.visible = i < want && e * want > i; m.position.y = i * STEP; m.scale.y = s })
    this.top.position.y = b.high + 0.05; this.top.scale.y = Math.max(0.001, e); this.top.visible = e > 0.05
    this.ground.scale.setScalar(Math.max(0.001, Math.min(1, this.k * 2)))
    const tall = (b.high + 3.6) * e, n = Math.ceil(tall / MAST)
    while (this.masts.length < n) { const m = mesh(this.shared.mast, this.mat, this.crane); m.layers.set(1); this.masts.push(m) }
    this.masts.forEach((m, i) => { m.visible = i < n; m.position.y = i * MAST; m.scale.y = i === n - 1 ? Math.max(0.001, tall / MAST - i) : 1 })
    this.crane.position.set(b.w + 1.15, 0, -Math.min(b.d, 3) - 0.9)
    this.head.position.y = tall; this.head.scale.setScalar(Math.max(0.001, e)); this.head.rotation.y = Math.PI + 0.55 + Math.sin(now * 0.45) * 0.5
    const r = 3.4 + Math.sin(now * 0.6) * 1.1, l = 1.3 + (Math.sin(now * 0.85) * 0.5 + 0.5) * 1.1
    this.line.position.set(r, -0.05, 0); this.line.scale.y = l; this.load.position.set(r, -l, 0); this.load.rotation.y = Math.sin(now * 0.9) * 0.25
  }
}
export const sites = (set: THREE.Group) => Array.from({ length: SITES }, () => new Site(set))
