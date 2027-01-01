// The painters. White overalls, a cap and a balloon in their own paint colour. The balloon is how you find them from anywhere.
import * as THREE from 'three'
import { hash } from './plan.ts'
import { PAINT } from './palette.ts'
import { hex } from './text.ts'
import { SHAPES } from './kit.ts'
import type { House, World } from './world.ts'
import type { Look, Trip } from './types.ts'
import type { Job, Strokes } from './job.ts'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), D = Math.PI / 2
const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c, flatShading: true })
const WHITE = mat(0xfdfaf0), SHOE = mat(0x35424c), SKIN = mat(0xf2b98c), INK = new THREE.MeshBasicMaterial({ color: 0x20262b }), WOOD = mat(0xc98d52), ROPE = mat(0x5b4a3c), TIN = mat(0xdfe6e8), SHADOW = new THREE.MeshBasicMaterial({ color: 0x2a2018, transparent: true, opacity: 0.28, depthWrite: false })
const LINE = mat(0xd9c7a0), GEO: Record<string, THREE.BufferGeometry> = {}
const geo = (k: string, f: () => THREE.BufferGeometry) => (GEO[k] ??= f())
const part = <M extends THREE.Material>(g: THREE.BufferGeometry, m: M, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o }
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }, out = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3
const damp = (a: number, b: number, hl: number, dt: number) => b + (a - b) * 2 ** (-dt / hl)

let glowTex: THREE.CanvasTexture | undefined
const glow = () => { if (glowTex) return glowTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g!.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(1, '#0000'); g!.fillStyle = r; g!.fillRect(0, 0, 64, 64); return (glowTex = new THREE.CanvasTexture(c)) }
export class Painter {
  crew: Crew
  id: string
  kind: string
  tint: number
  pos: THREE.Vector3
  colour: number
  face: number
  want: number
  jobs: Job[]
  look: Look | null
  state: string
  path: string | null
  idle: number
  seed: number
  squash: number
  born: number
  paint: THREE.MeshLambertMaterial
  object: THREE.Group
  body: THREE.Group
  head: THREE.Group
  eyes?: THREE.Mesh[]
  legs: THREE.Group[]
  arms: THREE.Group[]
  brush: THREE.Group
  pole: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  tip: THREE.Group
  cradle: THREE.Group
  ropes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[]
  balloon: THREE.Group
  bal: THREE.Vector3
  balv: THREE.Vector3
  string: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  blobs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  all: THREE.Object3D[]
  cr: THREE.Vector3
  hand: THREE.Vector3
  aim: THREE.Vector3
  fly?: Trip | null
  house?: House | null
  next?: Look | null
  prep?: number
  working!: boolean
  since!: number
  bye?: number
  constructor(crew: Crew, id: string, kind: string, tint: number, pos: THREE.Vector3) {
    this.crew = crew; this.id = id; this.kind = kind; this.tint = tint; this.colour = PAINT[tint]
    this.pos = pos.clone(); this.face = Math.PI; this.want = Math.PI; this.jobs = []; this.look = null; this.state = 'think'; this.path = null; this.idle = 0; this.seed = hash(id) * 9; this.squash = 1; this.born = 0
    const paint = (this.paint = mat(this.colour)), g = (this.object = new THREE.Group()), b = (this.body = new THREE.Group())
    g.add(b)
    b.add(part(geo('torso', () => new THREE.CapsuleGeometry(0.27, 0.3, 3, 9)), WHITE, 0, 0.62, 0))
    b.add(part(geo('belt', () => new THREE.CylinderGeometry(0.285, 0.285, 0.07, 9)), paint, 0, 0.52, 0))
    b.add(part(geo('bib', () => new THREE.BoxGeometry(0.26, 0.2, 0.05)), paint, 0, 0.74, 0.26))
    const h = (this.head = new THREE.Group()); h.position.y = 1.0; b.add(h)
    h.add(part(geo('head', () => new THREE.SphereGeometry(0.27, 10, 8)), SKIN, 0, 0.17, 0))
    h.add(part(geo('cap', () => new THREE.SphereGeometry(0.295, 10, 5, 0, Math.PI * 2, 0, D * 0.95)), paint, 0, 0.23, -0.01))
    h.add(part(geo('peak', () => new THREE.CylinderGeometry(0.21, 0.23, 0.045, 9)), paint, 0, 0.25, 0.2))
    for (const s of [-1, 1]) { const e = part(geo('eye', () => new THREE.SphereGeometry(0.036, 6, 5)), INK, s * 0.095, 0.15, 0.25); e.scale.y = 1.5; h.add(e); (this.eyes ??= []).push(e) }
    this.legs = [-1, 1].map((s) => { const l = new THREE.Group(); l.position.set(s * 0.13, 0.4, 0); l.add(part(geo('leg', () => new THREE.CapsuleGeometry(0.095, 0.16, 2, 7)), WHITE, 0, -0.14, 0), part(geo('shoe', () => new THREE.BoxGeometry(0.17, 0.11, 0.27)), SHOE, 0, -0.34, 0.04)); b.add(l); return l })
    this.arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.3, 0.86, 0); a.add(part(geo('arm', () => new THREE.CapsuleGeometry(0.075, 0.24, 2, 7)), WHITE, 0, -0.16, 0), part(geo('hand', () => new THREE.SphereGeometry(0.085, 7, 6)), SKIN, 0, -0.36, 0)); b.add(a); return a })
    const tin = part(geo('tin', () => new THREE.CylinderGeometry(0.13, 0.11, 0.2, 9)), TIN, 0, -0.5, 0); tin.add(part(geo('wet', () => new THREE.CylinderGeometry(0.115, 0.115, 0.02, 9)), paint, 0, 0.1, 0)); this.arms[0].add(tin)
    // brush lives in world space so its tip can sit exactly on the cursor
    this.brush = new THREE.Group()
    this.pole = part(geo('pole', () => new THREE.CylinderGeometry(0.022, 0.028, 1, 6).translate(0, 0.5, 0)), WOOD); this.tip = new THREE.Group()
    this.tip.add(part(geo('ferrule', () => new THREE.BoxGeometry(0.09, 0.1, 0.05)), TIN, 0, -0.02, 0), part(geo('hair', () => new THREE.ConeGeometry(0.062, 0.2, 5)), paint, 0, 0.12, 0))
    this.brush.add(this.pole, this.tip)
    // hanging cradle, like a window cleaner's
    const c = (this.cradle = new THREE.Group())
    c.add(part(geo('deck', () => new THREE.BoxGeometry(1.9, 0.09, 0.72)), WOOD, 0, -0.045, 0)); for (const z of [-0.33, 0.33]) c.add(part(geo('rail', () => new THREE.BoxGeometry(1.9, 0.05, 0.05)), z > 0 ? paint : ROPE, 0, z > 0 ? 0.34 : 0.2, z)); for (const x of [-0.92, 0.92]) for (const z of [-0.33, 0.33]) c.add(part(geo('post', () => new THREE.BoxGeometry(0.05, 0.4, 0.05)), ROPE, x, 0.16, z))
    this.ropes = [-0.92, 0.92].map((x) => { const r = part(geo('rope', () => new THREE.CylinderGeometry(0.009, 0.009, 1, 4).translate(0, 0.5, 0)), LINE, x, 0.1, -0.33); c.add(r); return r })
    c.visible = false
    // balloon and string
    this.balloon = new THREE.Group(); const ball = part(geo('ball', () => { const q = new THREE.IcosahedronGeometry(1, 2), p = q.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const k = 1 + p.getY(i) * 0.3; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, p.getY(i) * 1.2) } return q }), new THREE.MeshLambertMaterial({ color: this.colour, emissive: this.colour, emissiveIntensity: 0.22, flatShading: true }))
    this.balloon.add(ball, part(geo('knot', () => new THREE.ConeGeometry(0.14, 0.2, 6)), paint, 0, -1.26, 0)); this.bal = V().copy(pos).add(V(0, 6, 0)); this.balv = V()
    this.string = part(geo('string', () => new THREE.CylinderGeometry(0.012, 0.012, 1, 4).translate(0, 0.5, 0)), ROPE)
    this.blobs = part(geo('blobs', () => new THREE.CircleGeometry(0.42, 14).rotateX(-D)), SHADOW); this.blobs.renderOrder = 3
    this.lamp = part(geo('lamp', () => new THREE.PlaneGeometry(2, 2)), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.lamp.renderOrder = 3
    this.all = [g, this.brush, c, this.balloon, this.string, this.blobs, this.lamp]
    this.all.forEach((o) => crew.group.add(o)); g.traverse((o) => { o.castShadow = false })
    this.cr = V(); this.hand = V(); this.aim = V()
  }
  get job() { return this.jobs[0] }
  get flying() { return !!this.fly }
  // head for a wall. The painter takes off, crosses above the roofs and comes down in front of the line.
  go(to: THREE.Vector3, house: House, n: number) {
    if (this.fly && house === this.house) { this.fly.b.copy(to); return }
    const d = Math.hypot(to.x - this.pos.x, to.z - this.pos.z)
    if (d < 0.6 && Math.abs(to.y - this.pos.y) < 1) { this.house = house; return }
    if (house && house === this.house) return // same wall: the cradle slides
    let top = Math.max(this.pos.y, to.y)
    for (const h of this.crew.world.town.values()) { const t = clamp(((h.x - this.pos.x) * (to.x - this.pos.x) + (h.z - this.pos.z) * (to.z - this.pos.z)) / (d * d || 1), 0, 1); if (Math.hypot(h.x - this.pos.x - (to.x - this.pos.x) * t, h.z - this.pos.z - (to.z - this.pos.z) * t) < 7 && t > 0.05 && t < 0.95) top = Math.max(top, h.H + 2) }
    this.fly = { a: this.pos.clone(), b: to.clone(), top: Math.max(top, 3) + Math.min(9, d * 0.12), t: 0, T: clamp(1 + d / 75, 1.1, 3), n }
    this.house = house; this.cradle.visible = false
  }
  spot(house: House, row: number, col: number) { // where to stand for a line: right of the cursor, a bit below it
    const q = house.cell(row, clamp(col + 21, 15, 106), 0.72), y = q.y - 1.36, low = Math.max(0, 0.24 - y)
    q.x += house.dir * low * 1.1; q.y = y + low; return q // near the ground, stand further off and reach
  }
  update(dt: number, now: number) {
    this.born = Math.min(1, this.born + dt * 2.2)
    let j = this.job
    while (j && (j.done || j.house.gone)) { this.jobs.shift(); if (j.house.jobs[0] === j) j.house.jobs.shift(); j = this.job; this.look = null; this.idle = 0 }
    if (this.house?.gone) { this.house = null; this.look = null }
    // reads come in bursts: finish the trip and a short look before taking the newest one
    if (this.next && !this.fly && (!this.look || this.look.t > 0.7)) { this.look = this.next; this.next = null }
    let target: THREE.Vector3 | null = null, working = false
    if (j) {
      for (let g = 0; !j.ready && g < 50; g++) this.crew.hurry(j.house, j) // someone else's older edit to this file goes first
      target = this.spot(j.house, j.row, j.col)
      this.go(target, j.house, j.house.dir)
      if (!this.fly) { this.prep = (this.prep ?? 0) + dt; if ((this.prep > 0.22 || j.t) && this.pos.distanceTo(target) < 1.5 && this.crew.hold !== this) { working = true; j.update(dt, now, 1 + Math.max(0, this.jobs.length - 2) * 0.8) } }
      this.path = j.house.path
    } else if (this.look) {
      const h = this.look.house, n = h.rows.length
      this.look.t += dt; const r = Math.min(n - 1, Math.floor((this.look.t * 7) % Math.max(1, Math.min(n, 40)))) || 0
      target = this.spot(h, Math.min(n - 1, 12), 66); this.go(target, h, h.dir); this.look.row = r
      if (!this.fly) this.prep = 0
    } else { this.prep = 0; this.idle += dt; if (this.house && !this.fly) target = this.pos.clone() }
    if (this.fly) this.prep = 0
    this.working = working

    // ---- move
    const f = this.fly
    let lean = 0
    if (f) {
      f.t += dt / f.T; const t = f.t, k = ease((t - 0.12) / 0.7), px = this.pos.x, pz = this.pos.z
      this.pos.x = f.a.x + (f.b.x - f.a.x) * k; this.pos.z = f.a.z + (f.b.z - f.a.z) * k
      this.pos.y = t < 0.5 ? f.a.y + (f.top - f.a.y) * out(t / 0.42) : f.top + (f.b.y - f.top) * ease((t - 0.6) / 0.4)
      const vx = this.pos.x - px, vz = this.pos.z - pz; if (Math.hypot(vx, vz) > 0.01) this.want = Math.atan2(vx, vz)
      lean = Math.sin(clamp(k, 0, 1) * Math.PI) * 0.35
      if (t >= 1) { this.pos.copy(f.b); this.fly = null; this.squash = 0.72; if (f.n) this.want = f.n > 0 ? Math.PI : 0; this.crew.onland?.(this) }
    } else if (target && this.house) {
      const by = V(damp(this.pos.x, target.x, 0.09, dt), damp(this.pos.y, target.y, 0.1, dt), damp(this.pos.z, target.z, 0.06, dt)).sub(this.pos)
      this.pos.add(by.clampLength(0, 8 * dt)) // the cradle is winched: it has a top speed
      this.want = this.house.dir > 0 ? Math.PI : 0
      if (!j && !this.look) this.want += Math.PI * (this.idle > 1.2 ? 0.86 : 0) // done: turn round to you
    }
    this.squash = damp(this.squash, 1, 0.07, dt)
    let da = ((this.want - this.face + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
    this.face += da * (1 - 2 ** (-dt / 0.07))
    const at = this.house && !f

    // ---- pose
    const o = this.object, breathe = Math.sin(now * 2.3 + this.seed), s = out(this.born)
    o.position.copy(this.pos); o.rotation.set(lean * Math.cos(0), this.face, 0, 'YXZ'); o.scale.set(s * (2 - this.squash), s * this.squash, s * (2 - this.squash)).multiplyScalar(0.92)
    this.body.position.y = at || f ? 0 : 0.015 * breathe; this.body.rotation.z = working ? Math.sin(now * 5 + this.seed) * 0.025 : 0
    const kick = f ? Math.sin(now * 9 + this.seed) * 0.4 : 0
    this.legs[0].rotation.x = f ? 0.5 + kick : 0; this.legs[1].rotation.x = f ? 0.2 - kick : 0
    this.head.rotation.set(working ? -0.22 : this.look && at ? -0.15 : 0.04 * breathe, working ? 0.35 : Math.sin(now * 0.7 + this.seed) * 0.18, 0)
    const blink = (now * 0.31 + this.seed) % 1 < 0.035 ? 0.15 : 1.5; this.eyes!.forEach((e) => (e.scale.y = blink))
    this.arms[0].rotation.set(f ? -0.2 : 0.05 * breathe, 0, -0.18)
    o.updateMatrixWorld(true)
    const sh = this.arms[1].getWorldPosition(this.hand)
    // aim: at the cursor when painting, up the string when flying, resting otherwise
    let wantAim: THREE.Vector3
    if (working) { wantAim = j.house.cell(j.row, j.col, 0.03); const press = j.pressed ? Math.sin(now * 38) * 0.028 : 0; wantAim.y += press; if (!j.pressed) wantAim.z += j.house.dir * 0.07 }
    else if (f) wantAim = sh.clone().add(V(0.05, 1.3, 0))
    else wantAim = sh.clone().add(V(Math.sin(this.face + 0.9) * 0.4, 0.75 + 0.03 * breathe, Math.cos(this.face + 0.9) * 0.4))
    if (this.aim.distanceTo(wantAim) > 5) this.aim.copy(wantAim); else this.aim.lerp(wantAim, 1 - 2 ** (-dt / (working ? 0.018 : 0.08)))
    if (!working) this.aim.sub(sh).clampLength(0.3, 1.5).add(sh)
    const dir = this.aim.clone().sub(sh), len = dir.length(); dir.normalize()
    const grip = sh.clone().addScaledVector(dir, 0.36)
    this.arms[1].quaternion.copy(o.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dir)))
    this.brush.visible = s > 0.5; this.brush.position.copy(grip); this.brush.quaternion.setFromUnitVectors(UP, dir)
    const pl = Math.max(0.35, len - 0.36 - 0.2); this.pole.scale.y = pl + 0.25; this.pole.position.y = -0.25; this.tip.position.y = pl

    // ---- cradle, balloon, shadow, reading light
    this.cradle.visible = !!at && this.pos.y > 0.3
    if (this.cradle.visible) { this.cradle.position.copy(this.pos); this.cradle.rotation.set(0, this.house!.dir > 0 ? 0 : Math.PI, 0); this.cradle.rotation.z = Math.sin(now * 1.7 + this.seed) * 0.008; const L = Math.max(0.2, this.house!.grown + 0.1 - this.pos.y); this.ropes.forEach((r) => (r.scale.y = L)) }
    const rest = at ? Math.max(this.house!.grown + 4.5 - this.pos.y, 5) : f ? 3 : 3.6
    const want = V(this.pos.x + (at ? 0.92 * this.house!.dir : 0), this.pos.y + rest, this.pos.z + (at ? this.house!.dir * -0.6 : 0)); want.x += Math.sin(now * 0.8 + this.seed) * 0.35; want.y += Math.sin(now * 1.1 + this.seed) * 0.2
    this.bal.x = damp(this.bal.x, want.x, 0.16, dt); this.bal.z = damp(this.bal.z, want.z, 0.16, dt); this.bal.y = damp(this.bal.y, want.y, 0.22, dt)
    const lag = this.bal.clone().sub(want).clampLength(0, 1.3); this.bal.copy(want).add(lag) // tied on: it can trail, not detach
    const big = clamp(this.crew.world.cam.position.distanceTo(this.bal) / 55, 1, 6) // stays findable from the map
    this.bal.y += (big - 1) * 1.3
    this.balloon.position.copy(this.bal); this.balloon.scale.setScalar(1.15 * s * big); this.balloon.rotation.set((this.bal.z - this.pos.z) * 0.06, now * 0.2, -(this.bal.x - this.pos.x) * 0.06)
    const from = f ? this.aim : at && this.pos.y > 0.3 ? V(want.x, this.house!.grown, this.house!.z - this.house!.dir * 0.3) : this.pos.clone().add(V(0, 1.0, 0)), to = this.bal.clone().add(V(0, -1.35 * 1.15 * big, 0)), sd = to.sub(from), sl = sd.length()
    this.string.position.copy(from); this.string.scale.y = sl; this.string.quaternion.setFromUnitVectors(UP, sd.normalize()); this.bal.y -= (big - 1) * 1.3
    this.blobs.position.set(this.pos.x, 0.27, this.pos.z); this.blobs.scale.setScalar(s * clamp(1.2 - this.pos.y / 14, 0, 1.2)); this.blobs.visible = this.pos.y < 14
    const lit = this.look && !this.look.quiet && at && !j ? 1 : 0; this.lamp.material.opacity = damp(this.lamp.material.opacity, lit * 0.42, 0.1, dt); this.lamp.visible = this.lamp.material.opacity > 0.01
    if (this.look && this.lamp.visible) { const c = this.look.house.cell(Math.min(this.look.row ?? 0, this.look.house.rows.length - 1), 26, 0.05); this.lamp.position.x = damp(this.lamp.position.x, c.x, 0.05, dt); this.lamp.position.y = damp(this.lamp.position.y, c.y, 0.12, dt); this.lamp.position.z = c.z; this.lamp.rotation.y = this.look.house.dir > 0 ? 0 : Math.PI; this.lamp.scale.set(2, 0.6, 1) }
  }
  leave() { this.all.forEach((o) => o.removeFromParent()) }
}

export class Crew {
  world: World
  strokes: Strokes
  group: THREE.Group
  list: Map<string, Painter>
  loose: Job[]
  gone: Set<Painter>
  n: number
  now?: number
  hold!: Painter | null
  onland?: (p: Painter) => void
  constructor(world: World, strokes: Strokes) { this.world = world; this.strokes = strokes; this.group = new THREE.Group(); world.scene.add(this.group); this.list = new Map(); this.loose = []; this.gone = new Set(); this.n = 0 }
  reset() { for (const p of [...this.list.values(), ...this.gone]) p.leave(); this.list.clear(); this.gone.clear(); this.loose = []; this.n = 0 }
  get(id: string, kind: string | null) {
    let p = this.list.get(id)
    if (p) { if (kind && kind !== p.kind) p.kind = kind; return p }
    const boss = kind !== 'main' && this.list.get(id.split('/')[0]), k = this.n++
    const pos = boss && boss.house && !boss.flying ? boss.pos.clone().setY(0.24).add(V(1.2, 0, boss.house.dir * 1.6)) : V(-4.4 + (k % 5) * 2, 0.24, 29.5 + (k % 3))
    const used = new Set([...this.list.values()].map((q) => q.tint)); let tint = 1 + (k % 7); for (let i = 1; i < 8; i++) if (!used.has(i)) { tint = i; break }
    this.list.set(id, (p = new Painter(this, id, kind ?? 'main', tint, pos)))
    return p
  }
  // run every older job on this wall to its end, right now
  hurry(house: House, until: Job | null) { while (house.jobs.length && house.jobs[0] !== until) { const j = house.jobs.shift(); j!.finish(this.now ?? 0) } }
  add(job: Job, who: Painter | null) { job.house.jobs.push(job); if (who) who.jobs.push(job); else this.loose.push(job) }
  update(dt: number, now: number) {
    this.now = now
    for (const j of this.loose) { if (!j.done) { this.hurry(j.house, j); j.update(dt, now) } if (j.done && j.house.jobs[0] === j) j.house.jobs.shift() }
    this.loose = this.loose.filter((j) => !j.done)
    for (const p of this.list.values()) p.update(dt, now)
    for (const p of this.gone) { p.update(dt, now); if (!p.jobs.length && !p.fly) { p.bye = (p.bye ?? 0) + dt; if (p.bye > 1.2) { p.pos.y += dt * 9 * (p.bye - 1); p.house = null } if (p.bye > 4.5) { p.leave(); this.gone.delete(p) } } }
  }
  dismiss(id: string) { const p = this.list.get(id); if (!p) return; this.list.delete(id); this.gone.add(p); p.state = 'left'; p.look = null }
}
export const paintRGB = PAINT.map(hex)
