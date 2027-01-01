// Three ways to look: map (orbit), walk (you), follow (a painter). Mode changes are one continuous move.
import * as THREE from 'three'
import type { House, World } from './world.ts'
import type { Painter } from './crew.ts'
import type { Hit, Mode, Move, Vec2 } from './types.ts'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const damp = (a: number, b: number, hl: number, dt: number) => b + (a - b) * 2 ** (-dt / hl), ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const GROUND = 0.25, EYE = 1.65
export class Eye {
  lift: number
  cam: THREE.PerspectiveCamera
  world: World
  mode: Mode
  keys: Set<string>
  az: number
  tilt: number
  zoom: number
  spin: boolean
  p: THREE.Vector3
  yaw: number
  pitch: number
  liftTo: number
  v: THREE.Vector3
  step: number
  fp: THREE.Vector3
  fl: THREE.Vector3
  who: Painter | null
  still: boolean
  from: Move | null
  look: THREE.Object3D
  cut!: boolean
  wall?: Hit | null
  stick?: Vec2 | null
  pace!: number
  onstep?: () => void
  near?: number
  constructor(cam: THREE.PerspectiveCamera, world: World) {
    this.cam = cam; this.world = world; this.mode = 'map'; this.keys = new Set(); this.az = 0.42; this.tilt = 0.4; this.zoom = 1; this.spin = true
    this.p = V(0, 0, 36); this.yaw = 0; this.pitch = 0.05; this.lift = 0; this.liftTo = 0; this.v = V(); this.step = 0
    this.fp = V(); this.fl = V(); this.who = null; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.from = null; this.look = new THREE.Object3D()
  }
  get tall() { return this.cam.aspect < 1 }
  set(mode: Mode, T = 1.7) { if (mode === this.mode && !this.from) return; this.blend(this.still ? 0.01 : T); this.mode = mode; if (mode === 'follow') this.cut = true }
  blend(T: number) { this.from = { p: this.cam.position.clone(), q: this.cam.quaternion.clone(), fov: this.cam.fov, t: 0, T } }
  visit(house: House, row = 0) { // stand in front of a file at walking distance
    const q = house.cell(Math.min(row, house.rows.length - 1), 42, this.tall ? 6.4 : 4.9)
    this.p.set(q.x, 0, q.z); this.yaw = house.dir > 0 ? 0 : Math.PI; this.pitch = 0.09
    this.liftTo = this.lift = Math.max(0, q.y - GROUND - EYE - (row ? 0 : 0.6)); this.set('walk'); if (!this.from) this.blend(1.7)
  }
  turn(dx: number, dy: number) { if (this.mode === 'walk') { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.35, 1.45) } else if (this.mode === 'map') { this.az -= dx * 1.4; this.tilt = clamp(this.tilt + dy, 0.12, 1.4); this.spin = false } }
  wheel(d: number) { if (this.mode === 'map') this.zoom = clamp(this.zoom * (1 + d * 0.0011), 0.25, 1.6); else if (this.mode === 'walk' && this.wall) this.liftTo = clamp(this.liftTo - d * 0.012, 0, Math.max(0, this.wall.house.grown - 3.4)) }
  walk(dt: number) {
    const k = this.keys, f = ((k.has('KeyW') || k.has('ArrowUp')) as unknown as number) - ((k.has('KeyS') || k.has('ArrowDown')) as unknown as number) + (this.stick?.y ?? 0), r = ((k.has('KeyD') || k.has('ArrowRight')) as unknown as number) - ((k.has('KeyA') || k.has('ArrowLeft')) as unknown as number) + (this.stick?.x ?? 0)
    const run = k.has('ShiftLeft') || k.has('ShiftRight'), sp = (run ? 13 : 5.6) / Math.max(1, Math.hypot(f, r)), s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    const hl = f || r ? 0.05 : 0.07
    this.v.x = damp(this.v.x, (-s * f + c * r) * sp, hl, dt); this.v.z = damp(this.v.z, (-c * f - s * r) * sp, hl, dt)
    const ox = this.p.x, oz = this.p.z
    this.p.x += this.v.x * dt; this.p.z += this.v.z * dt
    for (const h of this.world.town.values()) { // slide along houses
      const hx = h.lot.w / 2 + 0.55, cz = h.z - h.dir * 2.5, dx = this.p.x - h.x, dz = this.p.z - cz
      if (Math.abs(dx) < hx && Math.abs(dz) < 3.05) { if (hx - Math.abs(dx) < 3.05 - Math.abs(dz)) this.p.x = h.x + Math.sign(dx) * hx; else this.p.z = cz + Math.sign(dz) * 3.05 }
    }
    if (Math.abs(this.p.z - 24) < 2.1 && Math.abs(this.p.x) < this.world.stone_w) this.p.z = 24 + Math.sign(this.p.z - 24) * 2.1 // the name in the square
    if (!this.world.inside(this.p.x, this.p.z)) { this.p.x = ox; this.p.z = oz }
    if (k.has('KeyE')) this.liftTo += dt * 7; if (k.has('KeyQ')) this.liftTo -= dt * 7
    // the wall you are facing decides how high you can ride; step away and you come down
    const near = this.world.hit(V(this.p.x, 1.6, this.p.z), V(-s, 0, -c), 10)
    this.wall = near?.front ? near : null
    this.liftTo = this.wall ? clamp(this.liftTo, 0, Math.max(0, this.wall.house.grown - 3.4)) : 0
    this.lift = damp(this.lift, this.liftTo, 0.11, dt)
    const speed = Math.hypot(this.v.x, this.v.z); this.pace = this.lift < 0.3 ? speed : 0
    const was = this.step; this.step += this.pace * dt * 0.72; if (Math.floor(this.step) !== Math.floor(was)) this.onstep?.()
    const bob = this.still ? 0 : Math.abs(Math.sin(this.step * Math.PI)) * 0.045 * Math.min(1, speed / 5)
    this.look.position.set(this.p.x, GROUND + EYE + this.lift + bob, this.p.z); this.look.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); return 60
  }
  map(dt: number) {
    if (this.spin && !this.still) this.az += dt * 0.022
    const w = this.world, R = w.radius * (this.tall ? 2.6 : 1.5) * this.zoom, c = w.centre, h = Math.sin(this.tilt) * R
    this.look.position.set(c.x + Math.sin(this.az) * Math.cos(this.tilt) * R, Math.max(4, h), c.z + Math.cos(this.az) * Math.cos(this.tilt) * R)
    return this.gaze(c.clone().setY(this.zoom < 0.6 ? 8 : 0)), 44
  }
  gaze(at: THREE.Vector3) { this.look.up.set(0, 1, 0); const m = new THREE.Matrix4().lookAt(this.look.position, at, this.look.up); this.look.quaternion.setFromRotationMatrix(m) }
  follow(dt: number): number {
    const a = this.who
    if (!a) return this.map(dt)
    const pos = V(), at = V(), j = a.job, far = this.tall ? 1.35 : 1
    let hl = 0.2, hq = 0.13, fov = 46
    if (a.fly) {
      const f = a.fly, d = f.b.clone().sub(f.a).setY(0), n = d.length() || 1; d.divideScalar(n)
      // trail behind and above, then swing round to face the wall as the painter comes down
      const k = f.n ? clamp((f.t - 0.42) / 0.4, 0, 1) : 0, side = V(-d.z, 0, d.x), back = V().addScaledVector(d, -7).add(V(0, 2.2, 0)).addScaledVector(side, 2.4)
      pos.copy(a.pos).add(back.lerp(V(1.2, 0.6, f.n * 6), k * k * (3 - 2 * k))); at.copy(a.pos).add(V(0, 0.9 + 1.2 * (1 - k), 0)); hl = 0.12; hq = 0.07
      for (const h of this.world.town.values()) if (Math.abs(pos.x - h.x) < h.lot.w / 2 + 1 && Math.abs(pos.z - (h.z - h.dir * 2.5)) < 3.6) pos.y = Math.max(pos.y, h.grown + 1.6)
    } else if (a.house) {
      const h = a.house, dir = h.dir, w = j ? h.cell(j.row, Math.min(j.col, 80), 0) : a.look ? h.cell(Math.min(9, h.rows.length - 1), 46, 0) : a.pos.clone().setY(a.pos.y + 0.9)
      const left = j ? h.cell(j.row, 0, 0) : w.clone(), x = j ? left.x + (w.x - left.x) * 0.62 + 1.3 * dir : (w.x + a.pos.x) / 2
      at.set(x, w.y - (j ? 0.32 : a.look ? 0.5 : 0), h.z); pos.set(x + 0.55 * dir, at.y + 0.2, h.z + dir * (j ? 4.5 : a.look ? 5.4 : 4.6) * far); hl = 0.24; hq = 0.2
      pos.y = Math.max(1.1, pos.y)
    } else { at.copy(a.pos).add(V(0.6, 2.3, 0)); pos.copy(a.pos).add(V(3.4, 1.5, 9.5 * far)) }
    if (this.cut || this.fp.distanceTo(pos) > 90) { this.fp.copy(pos); this.fl.copy(at); this.cut = false }
    for (const k of 'xyz' as unknown as ('x' | 'y' | 'z')[]) { this.fp[k] = damp(this.fp[k], pos[k], hl, dt); this.fl[k] = damp(this.fl[k], at[k], hq, dt) }
    // never lose the painter: the eye may trail a flight by a little, no more
    if (a.fly) { const d = this.fl.clone().sub(at).clampLength(0, 0.9); this.fl.copy(at).add(d); const e = this.fp.clone().sub(pos).clampLength(0, 4.5); this.fp.copy(pos).add(e) }
    for (const h of this.world.town.values()) if (this.fp.y < h.grown + 1 && Math.abs(this.fp.x - h.x) < h.lot.w / 2 + 0.6 && Math.abs(this.fp.z - (h.z - h.dir * 2.5)) < 3.1) { // in a house: out through the front if close, else over the roof
      if ((this.fp.z - h.z) * h.dir > -2) this.fp.z = h.z + h.dir * 0.8; else this.fp.y = h.grown + 1 }
    // a house in the way: come closer until the painter is in plain view
    const head = a.pos.clone().add(V(0, 1.1, 0)); if (a.house && !a.fly) head.z = Math.max(head.z * a.house.dir, (a.house.z + 0.4 * a.house.dir) * a.house.dir) * a.house.dir
    const ray = this.fp.clone().sub(head), len = ray.length(), wall = this.world.hit(head, ray.divideScalar(len || 1), len + 0.4, true)
    this.near = damp(this.near ?? 1, wall ? clamp((wall.d - 0.5) / len, 0.15, 1) : 1, wall ? 0.03 : 0.25, dt)
    this.look.position.copy(head).addScaledVector(ray, len * this.near); this.gaze(this.fl); return fov
  }
  update(dt: number) {
    let fov = this[this.mode](dt)
    if (this.tall) fov = Math.min(74, fov * 1.25)
    const c = this.cam, f = this.from
    if (f) {
      f.t += dt / f.T; const k = ease(Math.min(1, f.t))
      const arc = Math.sin(Math.PI * k) * Math.min(26, f.p.distanceTo(this.look.position) * 0.12)
      c.position.lerpVectors(f.p, this.look.position, k); c.position.y += arc; c.quaternion.slerpQuaternions(f.q, this.look.quaternion, k); fov = f.fov + (fov - f.fov) * k
      if (f.t >= 1) this.from = null
    } else { c.position.copy(this.look.position); c.quaternion.copy(this.look.quaternion) }
    const near = clamp(c.position.y / 45, 0.12, 4) // walls sit 9 cm off the house: far views need the depth precision
    if (Math.abs(c.fov - fov) > 0.01 || Math.abs(near - c.near) > c.near * 0.05) { c.fov = fov; c.near = near; c.updateProjectionMatrix() }
  }
}
