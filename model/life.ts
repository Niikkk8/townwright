import * as THREE from 'three'
import { figure, lift } from './figure.ts'
import { Folk } from './folk.ts'
import { smoke } from './smoke.ts'
import { white } from './light.ts'
import { model } from './kit.ts'
import { CELL, LH, hash } from './plan.ts'
import type { Town } from './town.ts'
import type { AgentState, EditMessage } from '../types/protocol.ts'
import type { Flight, House, Row } from './types.ts'
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }, out = (x: number) => 1 - (1 - clamp(x)) ** 3
const back = (x: number) => { x = clamp(x); const c = 1.25; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2 }
const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
const FLAT = new THREE.Quaternion()
const far = (o: THREE.Object3D) => { o.traverse((m) => m.layers.set(1)); return o }

// An edit as a sequence: old lines slide out, new lines push in one after another and lift the storeys above.
class Job {
  at: number
  b: House
  m: EditMessage
  i: number
  t: number
  phase: 'cut' | 'add'
  done: boolean
  live: Row[]
  step: number
  k: number
  cols?: number
  total!: number
  constructor(b: House, m: EditMessage) { this.b = b; this.m = m; this.i = 0; this.t = 0; this.phase = 'cut'; this.done = false; this.live = []; this.at = m.hunks[0].at; const n = m.hunks.reduce((s, h) => s + h.add.length, 0); this.step = Math.min(0.34, Math.max(0.05, 7.5 / Math.max(8, n))); this.k = 0 }
  update(dt: number, town: Town, now: number) {
    const b = this.b; let left = dt
    for (const r of this.live) { r.age! += dt; const T = Math.max(0.5, this.step * 2.2); r.k = back(r.age! / (T * 0.62)); r.w = out((r.age! - T * 0.12) / T); r.pop = (1 - out(r.age! / T)) * 0.5 }
    this.live = this.live.filter((r) => r.w < 1 || r.k !== 1)
    while (left > 0 && !this.done) {
      const h = this.m.hunks[this.i]; if (!h) { if (!this.live.length) this.done = true; break }
      if (this.phase === 'cut') { this.at = Math.min(h.at, b.rows.length); if (!h.del) { this.phase = 'add'; continue } this.t += left; left = 0; const f = clamp(this.t / 0.7); for (let i = 0; i < h.del; i++) { const r = b.rows[h.at + i]; if (r) { r.pop = io(f * 1.6) * 0.8; r.w = 1 - io(f * 1.3 - 0.3); r.k = Math.max(0.001, 1 - io(f * 1.6 - 0.6)) } } if (f >= 1) { town.splice(b, h.at, h.del, [], now); this.t = 0; this.phase = 'add' } continue }
      if (this.k >= h.add.length) { this.i++; this.k = 0; this.phase = 'cut'; this.t = 0; continue }
      this.t += left; left = 0; while (this.t >= this.step && this.k < h.add.length) { this.t -= this.step; const [r] = town.splice(b, h.at + this.k, 0, [h.add[this.k]], now); r.k = 0.001; r.w = 0; r.age = 0; this.live.push(r); this.at = h.at + this.k; this.k++ }
    }
  }
  finish(town: Town, now: number) { for (const h of this.m.hunks.slice(this.i)) town.splice(this.b, h.at + this.k, this.phase === 'add' ? 0 : h.del, h.add.slice(this.k), now), (this.k = 0), (this.phase = 'cut'); for (const r of this.b.rows) { r.k = r.w = 1; r.pop = 0 } this.done = true }
}
class Agent { // stands on a small lift. dark figure, one green lamp, a name.
  id: string
  kind: string | null
  life: Life
  man: THREE.Group
  p: THREE.Vector3
  gone?: number
  hold?: number
  scan!: number
  jobs: Job[]
  state: AgentState
  path: string | null
  since: number
  n: number
  o: THREE.Group
  lift: ReturnType<typeof lift>
  figure: ReturnType<typeof figure>
  lamp: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  out: number
  spot0: THREE.Mesh
  v: THREE.Vector3
  yaw: number
  tag: HTMLDivElement
  last0?: House
  row0!: number
  house!: House | null
  at!: House | null
  fly!: Flight | null
  last!: boolean
  said?: { b: House; n: number; at: number }
  cols?: number
  wait?: number
  after?: number
  constructor(id: string, kind: string | null, life: Life) {
    this.id = id; this.kind = kind; this.life = life; this.jobs = []; this.state = 'think'; this.path = null; this.since = 0; this.n = life.count++
    const o = (this.o = new THREE.Group()), add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); o.add(k); return k }
    this.lift = lift(); this.figure = figure(this.n ? 1 + ((this.n - 1) % 3) : 0); this.man = this.figure.root; this.man.position.y = 0.04; o.add(this.lift.basket, this.man); far(this.lift.under); life.scene.add(this.lift.under)
    this.lamp = add(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0x18a35f }), 0, -0.2, 0); this.out = 0
    this.spot0 = new THREE.Mesh(life.spots.geometry, life.spotMat); this.spot0.layers.set(1); life.scene.add(this.spot0)
    far(o); life.scene.add(o); this.p = life.home(this.n); this.v = new THREE.Vector3(); this.yaw = 0; o.position.copy(this.p); this.tag = document.createElement('div'); this.tag.className = 'tag'; this.tag.textContent = life.nameOf(this); document.getElementById('tags')!.append(this.tag)
  }
  get job() { return this.jobs[0] }
  spot(target = V) { // where to stand for the line being worked on
    const j = this.job; if (j) { this.last0 = j.b; this.row0 = j.at } else if (this.house && this.house !== this.last0) { this.last0 = this.house; this.row0 = 6 }
    const b = this.last0; if (!b || b.gone) return target.copy(this.life.home(this.n)) // between jobs it waits where it last worked
    const r = b.rows[Math.min(this.row0, b.rows.length - 1)], L = b.lot, len = r ? r.end : 20
    return target.set(L.x + (r?.x ?? 0.3) + clamp(len! + 14, 54, 104) * CELL + 0.75, L.y + (r?.y ?? 1) - 1.3, L.z + (r?.z ?? 0) + 0.95)
  }
  update(dt: number, now: number) {
    const want = this.spot(new THREE.Vector3()), key = this.last0 ?? null
    if (key !== this.at) { this.at = key; const d = this.p.distanceTo(want), hi = this.life.peak(this.p, want); this.fly = { a: this.p.clone(), t: 0, T: clamp(d / 19, 1.5, 4.6), hi: Math.max(hi + 1.4, Math.max(this.p.y, want.y) + 1.2) } }
    const was = V.copy(this.p).clone()
    if (this.fly) { const f = this.fly; f.t += dt / f.T; const k = io(f.t), up = Math.sin(Math.PI * clamp(f.t)) ** 0.8, base = f.a.y + (want.y - f.a.y) * k; this.p.lerpVectors(f.a, want, k); this.p.y = base + Math.max(0, f.hi - (f.a.y + want.y) / 2) * up; this.p.z += up * 1.5; if (f.t >= 1) this.fly = null }
    else this.p.lerp(want, 1 - Math.exp(-dt * 5))
    this.v.lerp(V.copy(this.p).sub(was).divideScalar(Math.max(dt, 1e-4)), 1 - Math.exp(-dt * 6))
    const work = !this.fly && !!this.at, face = this.fly && this.v.length() > 2 ? Math.atan2(this.v.x, this.v.z) : work ? -2.5 : 0.4, dy = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)); this.yaw += dy * (1 - Math.exp(-dt * 4))
    const gy = this.life.town.groundAt(this.p.x, this.p.z), up = this.p.y - gy; this.spot0.position.set(this.p.x + up * 0.3, gy + 0.03, this.p.z - up * 0.24); this.spot0.visible = up < 5; this.spot0.scale.setScalar(1.5 + up * 0.2)
    this.o.position.copy(this.p); this.o.position.y += Math.sin(now * 1.7 + this.n) * 0.05; this.o.rotation.set(clamp(this.v.z * 0.018, -0.22, 0.22), 0, clamp(-this.v.x * 0.018, -0.22, 0.22)); this.man.rotation.y = this.yaw; this.figure.pose(now + this.n, work && !!this.job, !!this.fly)
    this.out = clamp(this.out + dt * (this.fly || this.gone ? -4 : 2.5)); this.lift.reach(this.o.position.x, this.o.position.y - 0.14, this.o.position.z, this.o.position.y - 0.14 - gy, this.out)
    if (this.gone) { this.gone += dt; this.p.y += dt * dt; this.o.scale.setScalar(Math.max(0.001, 1 - io(this.gone / 1.1))) }
    if (work && this.job && !this.job.done && !(this.hold! > 0)) this.job.update(dt, this.life.town, now)
    if (this.house && !this.job) { this.scan += dt * 1.0; this.life.town.busy.add(this.house); this.house.scan = work ? this.scan : -1; if (this.scan > 1.5 && this.last) { this.house.scan = -1; this.house = null; this.last = false } }
  }
}
export class Life {
  scene: THREE.Scene
  town: Town
  smoke!: (now: number) => void
  list: Map<string, Agent>
  gone: Set<Agent>
  loose: Job[]
  count: number
  set!: THREE.Group
  spotMat!: THREE.ShaderMaterial
  spots!: { geometry: THREE.PlaneGeometry }
  folk!: Folk
  boats!: { o: THREE.Mesh; r: number; a: number; v: number }[]
  birds!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  busyNow!: boolean
  lens!: THREE.Vector3
  constructor(scene: THREE.Scene, town: Town) { this.scene = scene; this.town = town; this.list = new Map(); this.gone = new Set(); this.loose = []; this.count = 0 }
  build() {
    const { town: { plan: P }, scene } = this; for (const a of [...this.list.values(), ...this.gone]) this.kill(a); this.list.clear(); this.gone.clear(); this.loose = []; this.count = 0
    if (this.set) scene.remove(this.set); this.set = new THREE.Group(); scene.add(this.set)
    const spot = new THREE.PlaneGeometry(1.7, 1.1).rotateX(-Math.PI / 2).translate(0.32, 0, -0.2); const sm = (inst: boolean) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * modelMatrix * ' + (inst ? 'instanceMatrix * ' : '') + 'vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor = vec4(.16, .21, .30, .42 * smoothstep(1., .1, length(u))); }' }); this.spotMat = sm(false); this.spots = { geometry: spot }; this.smoke = smoke(this.set, this.town); this.folk = new Folk(this.set, this.town, { g: spot, m: sm(true) })
    const fleet = ['sail-a', 'sail-b', 'speed-a', 'sail-a', 'fishing-small', 'sail-b'].map((n) => 'sea/boat-' + n)
    this.boats = Array.from({ length: 11 }, (_, i) => { const o = model(i === 7 ? 'sea/ship-small' : fleet[i % fleet.length]); o.scale.setScalar(0.95 + hash('s' + i) * 0.4); far(o); this.set.add(o); return { o, r: Math.max(P.w, P.d) * 0.66 + 16 + hash('b' + i) * 40, a: (i / 11) * 6.3 + hash('q' + i), v: 0.006 + hash('v' + i) * 0.006 } })
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0.75, 0, -0.1, 0, 0, -0.18, 0, 0, 0.18, 0, 0, -0.18, -0.75, 0, -0.1], 3)); wing.computeVertexNormals(); this.birds = new THREE.InstancedMesh(wing, white({ color: 0xffffff, moving: true, side: THREE.DoubleSide, vert: 'attribute float iF;', begin: 'transformed.y += abs(position.x) * sin(now * 7. + iF) * .7;' }), 16); wing.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(16).map((_, i) => i * 1.7), 1)); this.birds.frustumCulled = false; this.birds.layers.set(1); this.set.add(this.birds)
  }
  home(n: number) { const P = this.town.plan; return new THREE.Vector3(P.root.x + P.root.w * 0.4 + (n % 5) * 3.4, 1.4, P.root.z + 2) }
  peak(a: THREE.Vector3, b: THREE.Vector3) { let y = 0; for (let i = 1; i < 12; i++) y = Math.max(y, this.town.roofAt(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12, 0.4)); return y }
  nameOf(a: Agent) { if (a.kind === 'main') return 'Claude'; const k = String(a.kind ?? 'helper'); return k === 'general-purpose' || k === 'subagent' ? `Helper ${[...this.list.values()].filter((x) => x.kind === a.kind).length + 1}` : k.replace(/[-_]/g, ' ') }
  get(id: string, kind?: string) { let a = this.list.get(id); if (!a) { a = new Agent(id, kind ?? (id.includes('/') ? 'subagent' : 'main'), this); this.list.set(id, a) } return a }
  kill(a: Agent) { a.lift.under.removeFromParent(); a.o.removeFromParent(); a.spot0.removeFromParent(); a.tag.remove(); this.gone.delete(a) }
  leave(id: string, now: boolean) { const a = this.list.get(id); if (!a) return; this.list.delete(id); if (now) { this.kill(a); return } this.gone.add(a) }
  job(b: House, m: EditMessage, who: Agent | null) { const j = new Job(b, m); if (who) { who.jobs.push(j); if (who.house) { who.house.scan = -1; who.house = null } } else this.loose.push(j); this.town.busy.add(b); return j }
  hurry(b: House, now: number) { for (const a of [...this.list.values(), ...this.gone]) for (const j of a.jobs) if (j.b === b && !j.done) j.finish(this.town, now); for (const j of this.loose) if (j.b === b && !j.done) j.finish(this.town, now) }
  update(dt: number, now: number) {
    const town = this.town, active = new Set<House>()
    for (const j of this.loose) if (this.loose.find((k) => k.b === j.b) === j) j.update(dt, town, now)
    for (const j of this.loose.filter((j) => j.done)) j.b.settle = 1; this.loose = this.loose.filter((j) => !j.done); for (const j of this.loose) active.add(j.b)
    for (const a of [...this.list.values(), ...this.gone]) { a.update(dt, now); if (a.job) active.add(a.job.b); if (a.job?.done) { a.after = (a.after ?? 0) + dt; if (a.after > 1.1 || a.jobs.length > 1) { a.jobs.shift(); a.after = 0 } } if (this.gone.has(a) && !a.jobs.length) { a.gone ||= 0.001; if (a.gone > 1.1) this.kill(a) } }
    for (const b of town.busy) { // redraw only buildings that move
      b.work = active.has(b) // no roof while it is a building site
      if (b.trees) { for (const t of b.trees) { t.k = Math.max(0, t.k - dt * 2); town.plant(t) } if (b.trees[0].k === 0) b.trees = null }
      const was = b.grown; if (active.has(b) || b.grown < 1) b.grown = Math.min(1, b.grown + dt * 0.8)
      if (b.scan! >= 0) { const c = b.scan! * 42 - 6; b.rows.forEach((r, i) => { if (i < 90) r.pop = 0.13 * Math.exp(-((i - c) ** 2) / 14) }) } else if (b.scan === -1) { for (const r of b.rows) if (r.pop < 0.14) r.pop = 0; b.scan = undefined }
      town.shape(b); town.lit = true; if (!active.has(b) && was === 1 && !(b.scan! >= 0)) town.busy.delete(b)
    }
    if (town.sink) { for (const b of town.sink) { b.grown = Math.max(0.001, b.grown - dt); b.rows = []; town.shape(b); if (b.grown <= 0.001) { town.drop(b); for (const i of b.boxes) town.box!.drop(i); b.boxes = []; b.pool.a.fill(0, b.start * 16, (b.start + b.size) * 16); b.pool.touch(b.start, b.size); b.gone = 2 } } town.sink = town.sink.filter((b) => b.gone! < 2); town.lit = true }
    this.busyNow = active.size > 0; this.folk.update(dt, now, active, this.lens); this.smoke(now); town.traffic?.(now)
    for (const b of this.boats) { const a = b.a + now * b.v; b.o.position.set(Math.cos(a) * b.r, -1.15 + Math.sin(now * 0.8 + b.a) * 0.06, Math.sin(a) * b.r * 0.92); b.o.rotation.set(Math.sin(now * 0.7 + b.a) * 0.03, Math.atan2(-Math.sin(a), Math.cos(a) * 0.92), 0.06) }
    for (let i = 0; i < 16; i++) { const f = i < 9 ? 0 : 1, a = now * 0.055 + f * 2.6 - (i % 9) * 0.02 - hash('i' + i) * 0.05, r = 34 + f * 22 + hash('r' + i) * 5; Q.setFromAxisAngle(UP, -a); M.compose(V.set(Math.cos(a) * r, 34 + f * 6 + hash('y' + i) * 4, Math.sin(a) * r), Q, S.setScalar(1.15 + (this.lens ? clamp((this.lens.y - 40) / 250) * 1.6 : 0))); this.birds.setMatrixAt(i, M) } this.birds.instanceMatrix.needsUpdate = true
  }
}
export { clamp, io }
export type { Agent, Job }
