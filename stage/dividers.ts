// The agent on the drawing: a pair of brass dividers. It walks as dividers do, one point planted while the other swings round it.
// N is the needle, P the pencil point, H the hinge and K the knee of the pencil leg: four places decide the whole pose.
import * as THREE from 'three'
import { WIDE } from './screens.ts'
import { LOOK } from './look.ts'
import { STYLE, run, seg } from './ink.ts'
import { BRASS, GOLD, GOLD2, PAINT, STEEL, clamp, lathe, out, paint, smooth, weld } from './instruments.ts'
import type { World } from './world.ts'
import type { AgentState } from '../types/protocol.ts'
import type { Building, Seg, Spot } from './types.ts'
import type { Ink } from './ink.ts'
import type { Shade } from './instruments.ts'
import type { Sounds } from './sound.ts'

const LEG = 1.5, PENCIL = 0.42, FAR = 12 // the length of a leg; further than FAR it leaps instead of walking
const RINGS = 5, TURN = 0.75 // circles drawn while a command runs, seconds for each
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const alive = new Set<Dividers>()

type Part = 'head' | 'face' | 'ring' | 'eyes' | 'needle' | 'thigh' | 'rod' | 'lead' | 'wood'
type Parts = Record<Part, THREE.BufferGeometry>
let made: Parts | undefined
const parts = (): Parts => (made ??= (() => {
  const bar = (top: number, foot: number, from: number, to: number, deep: number, hex: string) => paint(new THREE.CylinderGeometry(top, foot, from - to, 4, 1).rotateY(Math.PI / 4).scale(1, 1, deep).translate(0, (from + to) / 2, 0), hex)
  const eye = (x: number) => paint(new THREE.CapsuleGeometry(0.034, 0.05, 6, 14).scale(1, 1, 0.45).translate(x, 0, 0), '#ffffff')
  return {
    // the hinge: a wheel with a milled rim, and the handle you would twirl
    head: weld(
      paint(new THREE.CylinderGeometry(0.265, 0.265, 0.1, 40, 1, true).rotateX(Math.PI / 2), GOLD), paint(new THREE.TorusGeometry(0.262, 0.026, 10, 44).translate(0, 0, 0.05), GOLD), paint(new THREE.TorusGeometry(0.262, 0.026, 10, 44).translate(0, 0, -0.05), GOLD2),
      paint(new THREE.CylinderGeometry(0.255, 0.255, 0.02, 40).rotateX(Math.PI / 2).translate(0, 0, -0.05), GOLD2),
      paint(new THREE.CylinderGeometry(0.07, 0.11, 0.12, 20).translate(0, 0.31, 0), GOLD2),
      paint(lathe([[0.001, 0.36], [0.085, 0.36], [0.09, 0.385], [0.06, 0.41], [0.05, 0.44], [0.062, 0.47], [0.068, 0.53], [0.066, 0.59], [0.05, 0.63], [0.001, 0.65]], 24), GOLD),
      ...[0.46, 0.49, 0.52, 0.55, 0.58].map((y) => paint(new THREE.TorusGeometry(0.067, 0.006, 6, 24).rotateX(Math.PI / 2).translate(0, y, 0), GOLD2)),
    ),
    face: paint(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 40).rotateX(Math.PI / 2).translate(0, 0, 0.055), '#050d1c'),
    ring: new THREE.TorusGeometry(0.205, 0.024, 10, 44).translate(0, 0, 0.066), // enamel in the agent's own colour
    eyes: weld(eye(-0.072), eye(0.072)),
    // legs run from 0 down to -1 and are stretched to length
    needle: weld(bar(0.088, 0.05, -0.1, -0.62, 0.7, GOLD), bar(0.05, 0.034, -0.62, -0.84, 0.7, GOLD), paint(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16).translate(0, -0.83, 0), GOLD2), paint(new THREE.ConeGeometry(0.024, 0.17, 12).rotateX(Math.PI).translate(0, -0.915, 0), STEEL)),
    thigh: weld(bar(0.088, 0.058, -0.16, -1, 0.7, GOLD), paint(new THREE.CylinderGeometry(0.058, 0.058, 0.1, 20).rotateX(Math.PI / 2).translate(0, -1, 0), GOLD2)),
    rod: paint(new THREE.CylinderGeometry(0.03, 0.03, 1, 12).translate(0, -0.5, 0), '#8e99a6'),
    // the pencil: its point at 0, the rest above it
    lead: weld(paint(new THREE.ConeGeometry(0.009, 0.034, 10).rotateX(Math.PI).translate(0, 0.017, 0), '#20242c'), paint(new THREE.CylinderGeometry(0.026, 0.0095, 0.075, 8).translate(0, 0.071, 0), '#e8c48f'), paint(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 16).translate(0, PENCIL - 0.03, 0), '#c0924a')),
    wood: new THREE.CylinderGeometry(0.026, 0.026, PENCIL - 0.15, 8).translate(0, 0.108 + (PENCIL - 0.15) / 2, 0),
  }
})())

/** Needle, pencil point, hinge and knee. */
type Joint = 'N' | 'P' | 'H' | 'K'
type Pose = Record<Joint, THREE.Vector3>
type Stance = 'ground' | 'edge' | 'wall' | 'air'
/** Where to be, and how to stand there. */
interface Place { mode: Stance; at: THREE.Vector3; key?: string }
/** On its way: step by step, or in one leap. */
interface Walk { kind: 'walk'; mode: Stance; at: number; n: number; u: number; swing: 'fa' | 'fb'; from: THREE.Vector3; to: THREE.Vector3[]; span: number }
interface Leap { kind: 'leap'; mode: Stance; from: THREE.Vector3; to: THREE.Vector3; u: number; prep: number; span: number; far: number; drop?: boolean }
/** Down a wall: the two points, which one moves, and how far it has got. */
interface Reading { a: number; b: number; k: number; up: number; lift: number; now?: number; a0?: number; b0?: number | null }

const X = V(), Y = V(), Z = V(), B = new THREE.Matrix4(), A1 = V(), A2 = V()
// stand a part so that its y runs from b to a, its front as near to `front` as that allows
function stand(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3) {
  Y.subVectors(a, b).normalize(); X.crossVectors(Y, front); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y)
  o.quaternion.setFromRotationMatrix(B.makeBasis(X, Y, Z))
}

export class Dividers {
  wide: number
  colour: string
  s: number
  mixing: number
  fa: THREE.Vector3
  fb: THREE.Vector3
  scene: THREE.Scene
  parent: Dividers | null
  file: Building | null
  state: AgentState
  slot: number
  spin: number
  leaving: number
  gone: boolean
  sweep: ((at: THREE.Vector3, colour: string) => void) | null
  t: number
  size: number
  id: string
  body: THREE.Group
  head: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  needle: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  thigh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  rod: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  lead: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  wood: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  root: THREE.Object3D
  goal: THREE.Vector3
  tag: HTMLElement
  N: THREE.Vector3
  P: THREE.Vector3
  H: THREE.Vector3
  K: THREE.Vector3
  from: Pose
  mix: number
  want: Pose
  dip: number
  look: THREE.Vector3
  gaze: number[]
  marks: { x: number; z: number; t: number }[]
  axis: THREE.Vector3
  key: string | undefined
  trip: Walk | Leap | null
  mode: Stance
  side: number
  wait: number
  wrote?: { f: Building; y: number }
  ring_?: { at: THREE.Vector3; t: number; s: number; fresh: boolean; k?: number } | null
  bob?: number
  tilt!: THREE.Vector3 | null
  path?: { pts: Spot[]; t: number; done?: boolean } | null
  ny!: number | null
  reading?: Reading | null
  reach?: number
  split?: number
  dt!: number
  raise?: number
  ringSlot!: number
  nyTo!: number
  hop!: number
  nyFrom!: number
  ticks?: Spot[]
  grown?: number
  popped!: boolean
  left!: THREE.Vector3
  home!: boolean
  stale?: number
  traced!: boolean
  tied!: string | null
  rub!: number
  static kit: { ink: Ink; sound: Sounds; shade: Shade } | null = null // ink, sound and shade, given by works.ts before the first agent
  constructor(source: unknown, scene: THREE.Scene, colour: string, start: THREE.Vector3, parent: Dividers | null = null) {
    this.scene = scene; this.colour = colour; this.parent = parent; this.file = null; this.state = 'think'; this.slot = 0; this.spin = 0; this.leaving = 0; this.gone = false; this.sweep = null
    this.t = Math.random() * 9; this.size = parent ? 0.72 : 1; this.s = this.size; this.id = 'div' + Math.random().toString(36).slice(2)
    const p = parts(), tint = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).multiplyScalar(0.55), roughness: 0.36, metalness: 0 })
    this.body = new THREE.Group()
    const add = <M extends THREE.Material>(g: THREE.BufferGeometry, m: M) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.body.add(o); return o }
    this.head = add(p.head, BRASS); this.face = add(p.face, PAINT); this.ring = add(p.ring, tint); this.eyes = add(p.eyes, new THREE.MeshBasicMaterial({ color: '#fff8e6', toneMapped: false }))
    this.needle = add(p.needle, BRASS); this.thigh = add(p.thigh, BRASS); this.rod = add(p.rod, BRASS); this.lead = add(p.lead, PAINT); this.wood = add(p.wood, tint)
    scene.add(this.body)
    this.root = new THREE.Object3D(); this.goal = start.clone().setY(0)
    this.tag = Object.assign(document.createElement('div'), { className: 'tag' }); this.tag.style.setProperty('--c', colour); this.tag.append(document.createElement('b'), document.createElement('span')); document.getElementById('tags')!.append(this.tag)
    const g = this.goal, s = this.s
    this.N = V(g.x - 0.3 * s, 0, g.z); this.P = V(g.x + 0.3 * s, 0, g.z); this.H = V(g.x, LEG * s, g.z); this.K = V(g.x, LEG * s, g.z)
    this.from = { N: V(), P: V(), H: V(), K: V() }; this.mix = 1; this.mixing = 0.25; this.want = { N: V(), P: V(), H: V(), K: V() }
    this.fa = this.N.clone(); this.fb = this.P.clone() // where its points are planted
    this.dip = 0; this.look = V(0, 0, 1); this.gaze = [0, 0]; this.wide = 0.6 * s; this.marks = []; this.axis = V(0, 1, 0)
    this.key = ''; this.trip = null; this.mode = 'ground'; this.side = 1
    this.wait = parent?.H ? 1.5 : 0
    if (parent?.H) parent.split = 1.5
    else { this.trip = { kind: 'leap', from: V(g.x + 5, 13, g.z + 7), to: g.clone(), u: 0, prep: 0, span: 0.75, mode: 'ground', far: 9, drop: true }; this.H.set(g.x + 5, 14, g.z + 7) }
    this.root.position.copy(this.H)
  }
  // ---- where to be
  // others at work on the same file: the one whose pencil is moving comes first
  rank() {
    const by = this.file!.by?.bot as Dividers | undefined, here = [...alive].filter((o) => o.file === this.file && !o.leaving)
    if (by && here.includes(by)) { here.splice(here.indexOf(by), 1); here.unshift(by) }
    return Math.max(0, here.indexOf(this))
  }
  aim(world: World): Place {
    const f = this.file, open = f && f.shown !== null && f.roll > 0 && !f.rolling
    if (!f?.tower || !f.pos || !world.files.has(f.path)) {
      if (this.parent && !this.parent.gone && !this.parent.leaving) { const p = this.parent.goal, open = !!this.parent.file /* its page is up: keep to the right of it */, k = open || this.slot % 2 ? 1 : -1; return { mode: 'ground', at: V(p.x + k * (1.7 + (open ? this.slot : Math.floor(this.slot / 2)) * 1.3), 0, p.z + 0.9) } }
      return { mode: 'ground', at: this.goal.clone().setY(0) }
    }
    const n = this.rank()
    if (open && f.by?.bot === this && (this.state === 'write' || this.state === 'think')) { const at = this.edge(world, f); at.y = Math.max(0.05, at.y - 0.8 * this.s); return { mode: 'edge', at, key: 'edge ' + f.path } }
    if (this.state === 'read' && f.tower.top > 1.6) return { mode: 'wall', at: V(f.pos.x + f.tower.wide / 2 + 0.04, Math.max(0.6, f.tower.top * 0.92 - n * 1.6), f.pos.z + 0.16), key: `wall ${f.path} ${n}` }
    if (this.state === 'wait') return { mode: 'ground', at: V(f.pos.x + 3.1, 0, f.pos.z + 2.4 + n * 1.5) }
    if (this.state === 'run') return { mode: 'ground', at: V(f.pos.x + 2.75 + n * 2.4, 0, f.pos.z + 2.3) }
    return { mode: 'ground', at: V(f.pos.x + 3.3 - (n % 2) * 0.2, 0, f.pos.z + 0.6 + n * 1.5) }
  }
  edge(world: World, f: Building) { const s = world.size(f), y = f.typing ? world.at(f, f.typing.line).y : this.wrote?.f === f ? this.wrote.y : s.y; return V(f.node.position.x + WIDE / 2 + 0.03, y, f.node.position.z + s.z + 0.03) }

  // ---- getting there
  blend(seconds: number) { for (const k of 'NPHK' as Iterable<Joint>) this.from[k].copy(this[k]); this.mix = 0; this.mixing = seconds }
  start(goal: Place) {
    const here = this.mode === 'ground' ? V().lerpVectors(this.fa, this.fb, 0.5) : this.N.clone(), far = Math.hypot(goal.at.x - here.x, goal.at.z - here.z)
    this.key = goal.key; this.goal.copy(goal.at); this.ring_ = null
    if (goal.mode === 'ground' && this.mode === 'ground' && here.y < 0.1 && far < FAR) {
      if (far < 0.25) return
      // the point nearer to where it is going stays down, the other swings
      const lead = this.fb.distanceTo(goal.at) < this.fa.distanceTo(goal.at), still = lead ? this.fb : this.fa, d = V().subVectors(goal.at, still).setY(0), n = Math.max(1, Math.min(6, Math.ceil(d.length() / (1.45 * this.s))))
      this.trip = { kind: 'walk', mode: 'ground', at: 0, n, u: 0, swing: lead ? 'fa' : 'fb', from: (lead ? this.fa : this.fb).clone(), to: Array.from({ length: n }, (_, i) => still.clone().addScaledVector(d, (i + 1) / n)), span: Math.min(0.29, 1.65 / n) }
      return
    }
    const high = Math.abs(goal.at.y - here.y)
    this.trip = { kind: 'leap', mode: goal.mode, from: here, to: goal.at.clone(), u: 0, prep: 0.2, span: clamp(0.36 + (far + high * 0.6) * 0.02, 0.4, 1.05), far: far + high * 0.5 }
    this.blend(0.16)
  }
  step(dt: number) {
    const t = this.trip as Walk, a = this[t.swing], still = t.swing === 'fa' ? this.fb : this.fa, to = t.to[t.at]
    t.u += dt / t.span
    const u = Math.min(1, t.u), e = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2
    const a0 = Math.atan2(t.from.z - still.z, t.from.x - still.x), a1 = Math.atan2(to.z - still.z, to.x - still.x), r0 = Math.hypot(t.from.x - still.x, t.from.z - still.z), r1 = Math.hypot(to.x - still.x, to.z - still.z)
    let turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))
    if (Math.abs(turn) > 1.2 && Math.sign(turn) !== this.side) turn += this.side * Math.PI * 2 // left, right, left, right
    const k = a0 + turn * e, r = r0 + (r1 - r0) * e
    a.set(still.x + Math.cos(k) * r, Math.sin(Math.PI * u) * 0.3 * this.s, still.z + Math.sin(k) * r)
    this.bob = Math.sin(Math.PI * u) * 0.07 * this.s; this.tilt = V(still.x - a.x, 0, still.z - a.z).multiplyScalar(0.1 * Math.sin(Math.PI * u))
    if (u < 1) return
    a.copy(to); this.prick(a); Dividers.kit?.sound.tick(); this.dip = 0.35; this.side = -this.side; this.bob = 0; this.tilt = null
    t.at++; t.u = 0
    if (t.at >= t.n) { this.trip = null; this.wide = this.fa.distanceTo(this.fb); return }
    t.swing = t.swing === 'fa' ? 'fb' : 'fa'; t.from = this[t.swing].clone()
  }
  leap(dt: number) {
    const t = this.trip as Leap, s = this.s, o = this.want
    if (t.prep > 0) { // knees shut, down, and
      t.prep -= dt
      const k = smooth(1 - t.prep / 0.2), c = t.from
      o.N.set(c.x - 0.07 * s, c.y, c.z); o.P.set(c.x + 0.07 * s, c.y, c.z); o.H.set(c.x, c.y + LEG * s * (1 - 0.24 * k), c.z)
      if (t.prep <= 0) { Dividers.kit?.sound.hop(); this.prick(c); this.path = { pts: [], t: 0 } }
      return
    }
    t.u = Math.min(1, t.u + dt / t.span)
    const u = t.u, a = t.from, b = t.to, wide = t.mode === 'edge' ? 1.4 + Math.max(0, b.x - a.x) * 0.5 : 0 /* round the page, never across it */, high = Math.min(6, 0.7 + t.far * 0.2), at = (q: number, v: THREE.Vector3) => { v.lerpVectors(a, b, q); if (t.drop) v.y = a.y + (b.y - a.y) * q * q; else v.y += Math.sin(Math.PI * q) * high; v.x += Math.sin(Math.PI * q) * wide; return v }
    at(u, A1)
    // it leaves points last and lands points first; a long one is worth a somersault
    const go = A2.set(b.x - a.x, 0, b.z - a.z), flat = go.length(); if (flat > 0.01) go.divideScalar(flat); else go.set(1, 0, 0)
    const flip = t.far > 15 && !t.drop, lean = clamp(t.far / 14, 0.15, 0.85), roll = -lean + lean * 1.65 * smooth(u) + (flip ? Math.PI * 2 * smooth((u - 0.12) / 0.72) : 0) - (u > 0.8 ? lean * 0.65 * smooth((u - 0.8) / 0.2) : 0)
    const px = go.x * Math.sin(roll), pz = go.z * Math.sin(roll), py = -Math.cos(roll), L = LEG * s
    o.H.set(A1.x - px * L * smooth(u * 6), A1.y - py * L, A1.z - pz * L * smooth(u * 6))
    if (flip) { const k = 0.5 * L * smooth(u * 5) * smooth((1 - u) * 5); o.H.x += px * k; o.H.y += (py + 1) * k; o.H.z += pz * k } // turning about its middle, not its toes
    const open = 0.05 * s + 0.16 * s * smooth((u - 0.75) * 4)
    A2.set(px, py, pz).multiplyScalar(L).add(o.H)
    o.N.set(A2.x - open, A2.y, A2.z); o.P.set(A2.x + open, A2.y, A2.z)
    if (this.path) { const n = Math.floor(u * 22); while (this.path.pts.length <= n) this.path.pts.push(at(this.path.pts.length / 22, V()).toArray()) }
    if (u < 1) return
    this.trip = null; this.mode = t.mode; this.dip = 1; Dividers.kit?.sound.tick(1.6)
    if (this.path) this.path.done = true
    if (t.mode === 'ground') { const w = 0.3 * s; this.wide = w * 2; this.fa.set(b.x - w, 0, b.z); this.fb.set(b.x + w, 0, b.z); this.prick(this.fa); this.prick(this.fb) }
    this.ny = null; this.reading = null; this.reach = 0; this.blend(0.2)
  }

  // ---- what it does when it is there. Each fills this.want
  stood() { // on its two points
    const s = this.s, o = this.want, t = this.t
    if (!this.trip) { // open or shut about the middle
      const wide = this.split! > 0 ? 0.6 + (LEG * 1.88 - 0.6) * smooth((1.5 - this.split!) / 0.4) * smooth(this.split! / 0.3) : this.state === 'done' ? 0.13 : 0.62 + Math.sin(t * 0.8) * 0.2 + Math.sin(t * 2.1) * 0.05
      this.wide += (wide * s - this.wide) * (1 - Math.exp(-this.dt * (this.split! > 0 ? 16 : this.state === 'done' ? 14 : 5)))
      const m = A1.lerpVectors(this.fa, this.fb, 0.5), d = A2.subVectors(this.fb, this.fa).setY(0); if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize()
      if (Math.abs(d.x) < 0.98) { const k = Math.sign(d.x) || 1, q = Math.min(1, this.dt * 3); d.x += (k - d.x) * q; d.z *= 1 - q; d.normalize() } // side on to the street, so both legs are seen
      this.fa.copy(m).addScaledVector(d, -this.wide / 2); this.fb.copy(m).addScaledVector(d, this.wide / 2)
    }
    o.N.copy(this.fa); o.P.copy(this.fb)
    const gap = Math.hypot(o.N.x - o.P.x, o.N.z - o.P.z) / 2, L = LEG * s
    o.H.lerpVectors(o.N, o.P, 0.5); o.H.y = Math.sqrt(Math.max(0.02, L * L - gap * gap)) + (this.bob ?? 0)
    if (this.tilt) o.H.add(this.tilt)
    if (this.trip || this.split! > 0) return
    if (this.state === 'wait') { // the pencil leg goes up, like a hand, and waves
      const w = Math.sin(t * 7) * 0.13 * s, up = this.raise = (this.raise ?? 0) + (1 - (this.raise ?? 0)) * Math.min(1, this.dt * 7)
      o.H.set(o.N.x + 0.16 * s, LEG * 0.97 * s + Math.abs(Math.sin(t * 3.5)) * 0.05 * s, o.N.z)
      o.K.set(o.H.x + 0.62 * s, o.H.y + (0.32 * up - 0.3) * s, o.H.z + 0.05); o.P.set(o.H.x + (0.62 + 0.12 * up) * s + w, o.H.y + (1.35 * up - 0.7) * s, o.H.z + 0.08)
      return
    }
    this.raise = 0
    if (this.state !== 'done') { // from one foot to the other
      const k = Math.sin(t * 2.3), up = Math.max(0, Math.abs(k) - 0.35) * 0.2 * s
      o.H.x += k * 0.2 * s; if (k > 0) o.N.y += up; else o.P.y += up
      o.H.y -= Math.abs(k) * 0.03 * s
    } else if (this.spin > 0) { const b = Math.sin(Math.PI * smooth(1 - this.spin)); o.H.z += b * L * 0.62; o.H.y -= b * L * 0.24 } // a bow, to you
    else o.H.y += Math.sin(t * 1.6) * 0.012 * s
  }
  circles() { // a command is running: needle down, and round
    const s = this.s, o = this.want
    this.ring_ ??= { at: V().lerpVectors(this.fa, this.fb, 0.5).setY(0), t: 0, s, fresh: true }
    const q = this.ring_, all = RINGS * TURN, rest = 0.55
    q.t += this.dt
    if (q.t > all + rest) { q.t = 0; q.s = s; q.fresh = true }
    const p = Math.min(RINGS, q.t / TURN), i = Math.min(RINGS - 1, Math.floor(p)), f = p - i, e = f * 0.72 + smooth(f) * 0.28, r = (0.42 + i * 0.27 + (i < RINGS - 1 ? smooth((f - 0.86) / 0.14) * 0.27 : 0)) * q.s, a = -e * Math.PI * 2 + 0.6
    o.N.copy(q.at); o.P.set(q.at.x + Math.cos(a) * r, 0, q.at.z + Math.sin(a) * r)
    o.H.set(q.at.x + Math.cos(a) * r * 0.32, Math.sqrt(Math.max(0.1, (LEG * s) ** 2 - (r / 2) ** 2)), q.at.z + Math.sin(a) * r * 0.32)
    this.fa.copy(o.N); this.fb.copy(o.P); this.wide = r
    const k = Dividers.kit
    if (!k) return
    if (q.fresh) {
      q.fresh = false; this.ringSlot ||= k.ink.slot()
      const segs: Seg[] = []
      for (let n = 0; n < RINGS; n++) {
        const R = (0.42 + n * 0.27) * q.s, last = n === RINGS - 1, pt = (d: number, R_ = R) => [Math.cos(0.6 - d) * R_, 0.02, Math.sin(0.6 - d) * R_]
        segs.push(...run(Array.from({ length: 41 }, (_, j) => pt((j / 40) * Math.PI * 2)), { from: n / RINGS, to: (n + 0.985) / RINGS, px: last ? 2.4 : 2, colour: last ? this.colour : LOOK.line2 }))
        if (last) for (let j = 0; j < 36; j++) { const u = (n + j / 36) / RINGS, d = (j / 36) * Math.PI * 2; segs.push(seg(pt(d), pt(d, R + (j % 3 ? 0.07 : 0.15) * q.s), { px: 1.2, colour: LOOK.line2, from: u, to: u + 0.01 })) }
      }
      for (const [x, z] of [[1, 0], [0, 1]]) segs.push(seg([-x * 1.75 * q.s, 0.02, -z * 1.75 * q.s], [x * 1.75 * q.s, 0.02, z * 1.75 * q.s], { px: 1, style: STYLE.centre, colour: LOOK.line3 }))
      if (this.ringSlot) { k.ink.move(this.ringSlot, { x: q.at.x, z: q.at.z }); k.ink.set(this.id + ' rings', this.ringSlot, segs) }
    }
    if (this.ringSlot) k.ink.state(this.ringSlot, { drawn: (i + e) / RINGS, alpha: q.t > all ? 1 - (q.t - all) / rest : 1 })
    if (Math.floor(q.t / 0.09) !== q.k) { q.k = Math.floor(q.t / 0.09); if (q.t < all) k.sound.scratch(0.4) }
  }
  written(world: World) { // on the edge of the sheet, its pencil leg let out as far as the line being written
    const f = this.file, s = this.s, o = this.want, e = this.edge(world, f!), t = f!.typing, live = !!t && t.n >= 0 && f!.roll >= 1, y = e.y, foot = Math.max(0.05, y - 0.8 * s)
    // the needle stays where it is until the pencil has gone too far from it
    if (this.ny === null || this.ny === undefined) this.ny = this.nyTo = foot
    if (Math.abs(this.nyTo - foot) > 0.36 * s && !(this.hop > 0)) { this.nyFrom = this.ny; this.nyTo = foot; this.hop = 1; Dividers.kit?.sound.tick() }
    let skip = 0
    if (this.hop > 0) { this.hop = Math.max(0, this.hop - this.dt / 0.2); this.ny = this.nyFrom + (this.nyTo - this.nyFrom) * smooth(1 - this.hop); skip = Math.sin(Math.PI * this.hop) }
    o.N.set(e.x + skip * 0.14 * s, this.ny, e.z)
    this.reach = (this.reach ?? 0) + ((live ? 1 : 0) - (this.reach ?? 0)) * (1 - Math.exp(-this.dt * (live ? 14 : 8)))
    o.H.set(e.x + 0.6 * s, y + 0.5 * s + Math.sin(this.t * 2) * 0.012, e.z + 0.24 * s)
    if (live) {
      const c = world.at(f!, t.line, clamp(t.shown(t.line), 0, 80))
      this.wrote = { f: f!, y: c.y }
      A1.set(e.x - 0.16 + Math.sin(this.t * 41) * 0.008, c.y - 0.012 + Math.sin(this.t * 53) * 0.02, c.z + 0.012 + Math.max(0, Math.sin(this.t * 27)) * 0.012)
      o.K.set(e.x + 1.0 * s, y - 0.01, e.z + 0.1); o.H.x += Math.sin(this.t * 9) * 0.008 - 0.06
    } else { // the leg hangs beside the page
      A1.set(e.x + 0.5 * s, y - 0.62 * s + Math.sin(this.t * 1.7) * 0.05, e.z + 0.2)
      o.K.set(e.x + 0.86 * s, y - 0.02 * s, e.z + 0.16); o.H.y += Math.max(0, Math.sin(this.t * 1.1)) * 0.05
    }
    // straight out along its own line, where nothing has been written yet
    o.P.lerpVectors(A2.set(e.x + 0.5 * s, live ? y : A1.y, e.z + 0.16), A1, this.reach)
  }
  readOver() { // down the corner of the building, a line at a time, like a measuring worm
    const f = this.file, s = this.s, o = this.want, x = f!.node.position.x + f!.tower.wide / 2 + 0.04, z = f!.node.position.z + 0.16, top = f!.tower.top * f!.grow
    const r = (this.reading ??= { a: Math.min(top - 0.1, this.goal.y + 0.4 * s), b: Math.min(top - 0.1, this.goal.y + 0.4 * s) - 0.3 * s, k: 0, up: 0, lift: 0 })
    r.k += this.dt
    const pace = 0.18, one = 0.084 * Math.max(1, s * 0.8)
    if (r.up > 0) { // the point behind comes up to the one in front
      r.up = Math.max(0, r.up - this.dt / 0.24); r.now = r.a0! + (r.b + 0.3 * s - r.a0!) * smooth(1 - r.up)
      if (r.up === 0) { r.a = r.b + 0.3 * s; r.k = 0; Dividers.kit?.sound.tick() }
    } else if (r.k > pace) {
      r.k -= pace; r.b0 = r.b; r.b -= one; r.lift = 1
      ;(this.ticks ??= []).push([x, r.b, z, this.t]); if (this.ticks.length > 30) this.ticks.shift()
      if (r.b < 0.12) { r.b0 = null; r.a = top - 0.1; r.b = r.a - 0.3 * s; this.ticks = []; this.blend(0.35) } else if (r.a - r.b > 1.15 * s) { r.up = 1; r.a0 = r.now = r.a }
    }
    r.lift = Math.max(0, r.lift - this.dt / 0.13)
    const ya = r.up > 0 ? r.now : r.a, yb = r.b + (r.b0 ? (r.b0 - r.b) * smooth(r.lift) : 0), gap = Math.abs(ya! - yb) / 2
    o.N.set(x + Math.sin(Math.PI * r.up) * 0.3 * s, ya!, z); o.P.set(x + Math.sin(Math.PI * r.lift) * 0.07 * s, yb, z)
    o.H.set(x + Math.sqrt(Math.max(0.05, (LEG * s * 0.8) ** 2 - gap * gap)), (ya! + yb) / 2, z + 0.12)
  }
  hatch() { // a helper comes out of the hinge of whoever sends it
    const p = this.parent, s = this.s, o = this.want, t = 1.5 - this.wait, pop = clamp((t - 0.45) / 0.3), back = 1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2, drop = smooth((t - 0.8) / 0.4)
    this.grown = Math.max(0.001, back); this.mode = 'air'; this.mix = 1
    if (pop > 0 && !this.popped) { this.popped = true; Dividers.kit?.sound.click() }
    o.H.set(p!.H.x, p!.H.y + 0.3 * p!.s + (0.3 + drop * (LEG - 0.2)) * s * back, p!.H.z + 0.05)
    // its legs are folded up beside the handle, and swing down
    const a = (1 - drop) * 2.85 + drop * 0.2
    for (const [v, k] of [[o.N, -1], [o.P, 1]] as [THREE.Vector3, number][]) v.set(o.H.x + k * Math.sin(a) * LEG * s * back, o.H.y - Math.cos(a) * LEG * s * back, o.H.z)
  }
  leave(dt: number) {
    const s = this.s, o = this.want, p = this.parent
    if (!this.left) { this.left = this.H.clone(); this.trip = null; this.path = null; this.ring_ = null; this.mode = 'air'; this.blend(0.15) }
    this.leaving += dt
    const t = this.leaving
    if (p?.H && !p.gone && !p.leaving) { // up, over, on to the hinge it came from; then it folds and goes in
      const u = smooth(t / 0.72), fold = smooth((t - 0.72) / 0.34), a = 0.08 + fold * 2.75
      A1.copy(p.H).y += (0.3 * p.s + LEG * s) * (1 - fold) + 0.2 * fold
      o.H.lerpVectors(this.left, A1, u); o.H.y += Math.sin(Math.PI * u) * Math.min(6, 1 + this.left.distanceTo(p.H) * 0.16)
      for (const [v, k] of [[o.N, -1], [o.P, 1]] as [THREE.Vector3, number][]) v.set(o.H.x + k * Math.sin(a) * LEG * s, o.H.y - Math.cos(a) * LEG * s, o.H.z)
      this.grown = Math.max(0.001, 1 - smooth((t - 1.02) / 0.3))
      if (t > 1.05 && !this.home) { this.home = true; p.dip = 0.8; Dividers.kit?.sound.click() }
    } else { // shut, and lifted away
      const u = Math.max(0, t - 0.3); o.H.copy(this.left); o.H.y += u * u * 26; const y = o.H.y - LEG * s
      o.N.set(o.H.x - 0.05, y, o.H.z); o.P.set(o.H.x + 0.05, y, o.H.z)
    }
  }

  // ---- marks on the paper
  prick(at: THREE.Vector3) { if (at.y < 0.3) { this.marks.push({ x: at.x, z: at.z, t: this.t }); if (this.marks.length > 14) this.marks.shift(); this.stale = 9 } }
  trace(dt: number) {
    const k = Dividers.kit
    if (!k) return
    this.stale = (this.stale ?? 0) + dt
    if (this.path?.done) this.path.t += dt
    if (this.stale > 0.12 && (this.marks.length || this.path || this.ticks?.length || this.traced)) {
      this.stale = 0
      this.marks = this.marks.filter((m) => this.t - m.t < 6); if (this.path?.t! > 3.5) this.path = null
      if (this.mode !== 'wall') this.ticks = []
      const segs: Seg[] = [], r = 0.11 * this.s
      for (const m of this.marks) for (const d of [1, -1]) segs.push(seg([m.x - r, 0.02, m.z - r * d], [m.x + r, 0.02, m.z + r * d], { px: 1.7 * clamp((6 - this.t + m.t) / 4, 0.05), colour: this.colour }))
      if (this.path?.pts.length! > 1) segs.push(...run(this.path!.pts, { px: clamp((3.5 - this.path!.t) / 2, 0.05) * 1.5, colour: this.colour, style: STYLE.centre }))
      this.ticks?.forEach(([x, y, z], i) => segs.push(seg([x + 0.02, y, z - 0.05], [x + (i % 5 ? 0.1 : 0.2), y, z - 0.05], { px: clamp(i / 8, 0.1) * 1.4, colour: this.colour })))
      this.traced = segs.length > 0
      k.ink.set(this.id + ' trace', 0, segs)
    }
    // who sent it: a dimension line along the paper, from one to the other
    const p = this.parent, tied = p?.H && !p.gone && !p.leaving && !this.leaving && !(this.wait > 0)
    if (tied) {
      const a = p.goal, b = this.goal, sig = `${a.x.toFixed(1)} ${a.z.toFixed(1)} ${b.x.toFixed(1)} ${b.z.toFixed(1)}`, far = Math.hypot(a.x - b.x, a.z - b.z)
      if (sig !== this.tied) {
        this.tied = sig
        const d = [(b.x - a.x) / (far || 1), (b.z - a.z) / (far || 1)], at = (l: number, n = 0) => [a.x + d[0] * l - d[1] * n, 0.02, a.z + d[1] * l + d[0] * n], o = { px: 1.3, colour: this.colour }, segs = far > 1 ? [seg(at(0.4), at(far - 0.4), o)] : []
        for (let l = 0.4, i = 0; l < far - 0.3 && i < 60; l += Math.max(1, far / 40), i++) segs.push(seg(at(l, -0.12), at(l + 0.12, 0.12), { ...o, px: i % 5 ? 1 : 1.8 }))
        k.ink.set(this.id + ' tie', 0, segs)
      }
    } else if (this.tied) { this.tied = null; k.ink.drop(this.id + ' tie') }
    if (this.ring_) this.rub = 1
    else if (this.ringSlot && this.rub > 0) { this.rub -= dt * 1.4; k.ink.state(this.ringSlot, { alpha: Math.max(0, this.rub) }) }
  }

  // ---- every frame
  update(dt: number, world: World, camera: THREE.PerspectiveCamera) {
    this.dt = dt; this.t += dt; alive.add(this)
    const o = this.want
    this.s += (this.size * (this.mode === 'edge' ? 0.66 : 1) * clamp(camera.position.distanceTo(this.H) / 11.5, 1, 3.3) - this.s) * (1 - Math.exp(-dt * 6))
    this.spin = Math.max(0, this.spin - dt * 0.9); this.split = Math.max(0, (this.split ?? 0) - dt); this.dip *= Math.exp(-dt * 9)
    o.K.set(NaN, 0, 0)
    if (this.leaving) this.leave(dt)
    else if (this.wait > 0) { this.wait -= dt; this.hatch(); if (this.wait <= 0) this.grown = 1 }
    else {
      const w = this.aim(world)
      w.key ??= `${w.at.x.toFixed(1)} ${w.at.z.toFixed(1)}`
      if (!this.trip && w.key !== this.key && !(this.split > 0)) this.start(w)
      if (this.trip?.kind === 'leap' && w.key === this.key) this.trip.to.copy(w.at) // the sheet may still be moving
      if (this.trip?.kind === 'walk') { this.step(dt); this.stood() } else if (this.trip) this.leap(dt)
      else if (this.mode === 'edge' && this.file && this.file.shown !== null) this.written(world)
      else if (this.mode === 'wall' && this.file?.tower) this.readOver()
      else if (this.mode === 'ground' && this.state === 'run') this.circles()
      else if (this.mode === 'ground') this.stood()
      else for (const q of 'NPHK' as Iterable<Joint>) o[q].copy(this[q])
      if (this.state !== 'run' || this.mode !== 'ground') this.ring_ = null
    }
    if (Number.isNaN(o.K.x)) o.K.lerpVectors(o.H, o.P, 0.52)
    o.H.y -= this.dip * 0.24 * this.s
    this.mix = Math.min(1, this.mix + dt / this.mixing)
    const m = out(this.mix)
    for (const q of 'NPHK' as Iterable<Joint>) if (m < 1) this[q].lerpVectors(this.from[q], o[q], m); else this[q].copy(o[q])
    this.draw(camera)
    this.trace(dt)
  }
  draw(camera: THREE.PerspectiveCamera) {
    const { N, P, H, K } = this, s = this.s * (this.grown ?? 1), dt = this.dt, busy = this.mode === 'edge' && this.file?.typing
    this.body.visible = s > 0.01
    const eye = A1.subVectors(camera.position, H); eye.y *= 0.45; eye.normalize()
    this.look.lerp(eye, 1 - Math.exp(-dt * 7)).normalize()
    // the handle follows the legs; the dial stays upright, so its face can be read
    const between = this.mode === 'edge' && !this.trip ? A2.set(H.x + 0.12 * s, H.y - s, H.z) : A2.lerpVectors(N, P, 0.5), axis = A1.subVectors(H, between)
    if (axis.lengthSq() > 1e-5) this.axis.lerp(axis.normalize(), 1 - Math.exp(-dt * 16)).normalize()
    this.head.position.copy(H); this.head.scale.setScalar(s); stand(this.head, A1.copy(H).add(this.axis), H, this.look)
    A1.set(H.x + clamp(this.axis.x * 0.35, -0.3, 0.3), H.y + 1, H.z)
    for (const q of [this.face, this.ring, this.eyes]) { q.position.copy(H); q.scale.setScalar(s); stand(q, A1, H, this.look) }
    // eyes: shut for a moment now and then; they follow the pencil, or wander, or look at you
    const t = this.t, shut = t % 3.7 < 0.12 || (t % 11.3 > 0.3 && t % 11.3 < 0.42), reads = this.mode === 'wall' || busy, tall = shut ? 0.1 : this.state === 'done' ? 0.34 : reads ? 0.72 : this.split! > 0 ? 1.3 : 1
    const aim = reads ? [-0.05, -0.035] : this.trip ? [clamp((this.goal.x - H.x) * 0.05, -0.05, 0.05), 0] : this.state === 'think' && t % 8 > 3 ? [Math.sin(t * 0.9) * 0.05, 0.035 + Math.sin(t * 1.7) * 0.02] : [0, 0]
    for (const i of [0, 1]) this.gaze[i] += (aim[i] - this.gaze[i]) * (1 - Math.exp(-dt * 11))
    this.eyes.translateX(this.gaze[0] * s); this.eyes.translateY(this.gaze[1] * s); this.eyes.translateZ(0.076 * s); this.eyes.scale.y = s * tall
    const leg = (o: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => { stand(o, a, b, this.look); o.position.copy(a); o.scale.set(s, a.distanceTo(b), s) }
    leg(this.needle, H, N); leg(this.thigh, H, K)
    const long = K.distanceTo(P), pen = Math.min(PENCIL * s, long * 0.62), slim = s * (1 - 0.3 * clamp((long - 0.9 * s) / (1.2 * s))), grip = A2.subVectors(K, P).normalize().multiplyScalar(pen * 0.94).add(P)
    stand(this.rod, K, P, this.look); this.rod.position.copy(K); this.rod.scale.set(slim, K.distanceTo(grip), slim)
    for (const o of [this.lead, this.wood]) { stand(o, K, P, this.look); o.position.copy(P); o.scale.set(slim, pen / PENCIL, slim) }
    // the label hangs from root, a little over the handle
    this.root.position.set(H.x, H.y + 0.7 * s - 1.5, H.z)
    const shade = Dividers.kit?.shade
    if (shade && Math.min(N.y, P.y) < 5) { const w = 0.075 * s; shade.rod(H, N, w, 0.62); shade.rod(H, P, w, 0.62); shade.rod(H, H, 0.34 * s, 0.6) }
  }
  dispose() {
    alive.delete(this); this.scene.remove(this.body); this.tag.remove(); this.ring.material.dispose(); this.eyes.material.dispose()
    const ink = Dividers.kit?.ink
    if (!ink) return
    for (const k of [' trace', ' tie', ' rings']) ink.drop(this.id + k)
    if (this.ringSlot) { ink.free(this.ringSlot); this.ringSlot = 0 }
  }
}
