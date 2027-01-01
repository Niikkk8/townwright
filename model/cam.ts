// One camera with weight. It has a place it wants to be; a critically damped spring takes it there. It never jumps or enters a building.
import * as THREE from 'three'
import { clamp, io } from './life.ts'
import { uni } from './light.ts'
import { CELL, LH } from './plan.ts'
import type { Town } from './town.ts'
import type { Agent } from './life.ts'
import type { House, View, Visit } from './types.ts'
const V = new THREE.Vector3()
const spring = (x: number, v: number, to: number, T: number, dt: number): [x: number, v: number] => { const w = 2 / T, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k ** 3), c = x - to, q = (v + w * c) * dt; return [to + (c + q) * e, (v - w * q) * e] }
export class Cam {
  zoom: number
  cam: THREE.PerspectiveCamera
  town: Town
  mode: View
  p: THREE.Vector3
  t: THREE.Vector3
  pv: THREE.Vector3
  tv: THREE.Vector3
  az: number
  el: number
  keys: Set<string>
  yaw: number
  pitch: number
  side: number
  lag: number
  age: number
  yv?: number
  hv?: number
  visit?: Visit | null
  sway?: number
  fovTo?: number
  who!: Agent | null
  head?: THREE.Vector3 | null
  room?: number
  stick?: { x: number; y: number }
  boost?: number
  cut!: boolean
  constructor(cam: THREE.PerspectiveCamera, town: Town) { this.cam = cam; this.town = town; this.mode = 'map'; this.p = new THREE.Vector3(0, 90, 150); this.t = new THREE.Vector3(); this.pv = new THREE.Vector3(); this.tv = new THREE.Vector3(); this.az = 0.14; this.el = 0.86; this.zoom = 1; this.keys = new Set(); this.yaw = 0; this.pitch = 0; this.side = 0; this.lag = 2.2; this.age = 0 }
  set(m: View) { if (m === this.mode) return; this.yv = this.hv = 0; if (m === 'free') this.pv.multiplyScalar(0.3); this.mode = m; this.age = 0; this.visit = null }
  map(dt: number, P: THREE.Vector3, T: THREE.Vector3) { this.sway = (this.sway ?? 0) + dt; const P0 = this.town.plan, az = this.az + Math.sin(this.sway * 0.09) * 0.16, s = this.back(0, 0, P0.w, P0.d, az, this.el, 0) * this.zoom; P.set(Math.sin(az) * Math.cos(this.el) * s, Math.sin(this.el) * s, Math.cos(az) * Math.cos(this.el) * s); T.set(0, 0, 0); return 2.4 } // sways, never goes behind: the names face south
  follow(dt: number, P: THREE.Vector3, T: THREE.Vector3) {
    this.fovTo = 0
    const a = this.who, town = this.town; if (!a) return this.map(dt, P, T)
    if (a.fly && a.fly.t < 0.72) { // ride behind and above, look where it is going
      const d = V.copy(a.v); d.y = 0; if (d.length() < 0.6) d.set(0, 0, -1); d.normalize(); d.z = Math.min(d.z, -0.75); d.normalize() // the walls face south, so never turn the back on the town
      this.head = (this.head ?? d.clone()).lerp(d, 1 - Math.exp(-dt * 1.8)).normalize(); P.copy(a.p).addScaledVector(this.head, -9.5); P.y += 5; P.z += 3.5; T.copy(a.p).addScaledVector(this.head, 4); T.y -= 3.2; return 0.95 } // looks down, so the picture is town and not sky
    this.head = null; const j = a.job, b = j?.b ?? a.house ?? (a.last0 && !a.last0.gone ? a.last0 : null)
    if (!b) return this.map(dt, P, T) // nowhere in particular: the town, never the sky
    if (!j && a.house) { P.set(a.p.x - 6, a.p.y + 6.5, a.p.z + 12); T.set(a.p.x + 1, a.p.y - 1.5, a.p.z - 3); return 2 } // reading many files: stay back and drift along
    // writing: square to the wall and close enough to read the lines as they go in
    const at = Math.max(0, j ? j.at : a.row0 ?? 6), r = b.rows[Math.min(at, b.rows.length - 1)], L = b.lot
    if (j && j.cols === undefined) j.cols = clamp(Math.max(0, ...j.m.hunks.flatMap((h) => h.add.map((s) => s.length))), 34, 90)
    if (j) a.cols = j.cols
    const tallScreen = this.cam.aspect < 1, wide = Math.min((a.cols ?? 50) * CELL, tallScreen ? 1.9 : 9), half = Math.tan(((tallScreen ? 50 : 38) * Math.PI) / 360) * this.cam.aspect, far = clamp((wide + (tallScreen ? 0.4 : 2.6)) / (2 * half), tallScreen ? 4.1 : 4.9, tallScreen ? 7 : 6.4) // a phone gets the start of each line, large
    uni.clear.value = 6.5; this.side += dt; const sway = Math.sin(this.side * 0.22) * 0.35, x = L.x + (r?.x ?? 0.3) + wide / 2 + (tallScreen ? 0 : 0.5), y = L.y + (r?.y ?? 0.6), z = L.z + (r?.z ?? 0)
    P.set(x + sway, Math.max(y + 0.75, L.y + 1.4), z + far); T.set(x + sway * 0.3, Math.max(y + 0.25, L.y + 0.9), z); return 1.1
  }
  back(cx: number, cz: number, w: number, d: number, az: number, el: number, tall: number) { // how far to stand back so a whole rectangle of ground is in the picture
    const v = Math.tan(((this.cam.aspect < 1 ? 50 : 38) * Math.PI) / 360), th = v * (this.room ?? this.cam.aspect) * 0.95, sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el); let s = 8
    for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) for (const y of [0, tall]) { const deep = x * sa * ce + y * se + z * ca * ce, side = x * ca - z * sa, up = y * ce - (x * sa + z * ca) * se; s = Math.max(s, Math.abs(side) / th + deep, up / (v * 0.86) + deep, -up / (v * 0.8) + deep) } return s }
  visitAt(P: THREE.Vector3, T: THREE.Vector3) { if (this.visit!.n) { const n = this.visit!.n, az = 0.12, el = 0.66, s = this.back(0, 0, n.w + 4, n.d + 6, az, el, 4); T.set(n.x + n.w / 2, n.y, n.z - n.d / 2); P.set(T.x + Math.sin(az) * Math.cos(el) * s, T.y + Math.sin(el) * s, T.z + Math.cos(az) * Math.cos(el) * s); return 2 }
    const { b, y } = this.visit as { b: House; y: number }, L = b.lot; P.set(L.x + 1.1, L.y + y + 0.5, L.z + 6.4 * clamp(1.35 / this.cam.aspect, 1, 2.1)); T.set(L.x + 2.6, L.y + y, L.z); return 1.3 }
  update(dt: number) {
    uni.clear.value = 0
    const { cam, town } = this; this.age += dt
    if (this.mode === 'free') {
      const k = this.keys, s = this.stick, f = +(k.has('KeyW') || k.has('ArrowUp')) - +(k.has('KeyS') || k.has('ArrowDown')) + (s?.y ?? 0), r = +(k.has('KeyD') || k.has('ArrowRight')) - +(k.has('KeyA') || k.has('ArrowLeft')) + (s?.x ?? 0), u = +k.has('KeyE') - +k.has('KeyQ')
      const g = town.groundAt(this.p.x, this.p.z) + 1.62, high = Math.max(0, this.p.y - g), sp = (3.4 + high * 0.75) * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.6 : 1), cp = high > 0.4 ? Math.cos(this.pitch) : 1
      V.set((-Math.sin(this.yaw) * cp * f + Math.cos(this.yaw) * r) * sp, ((high > 0.4 || this.pitch > 0.25 ? Math.sin(this.pitch) * f : 0) + u) * sp, (-Math.cos(this.yaw) * cp * f - Math.sin(this.yaw) * r) * sp); this.pv.lerp(V, 1 - Math.exp(-dt * 6))
      const o = this.p.clone(); this.p.addScaledVector(this.pv, dt); this.p.y += (this.boost ?? 0) * dt; this.boost = (this.boost ?? 0) * Math.exp(-dt * 5)
      for (const b of town.houses.values()) { const L = b.lot, x0 = L.x - 0.6, x1 = L.x + b.w + 0.6, z0 = L.z - b.d - 0.6, z1 = L.z + 1.75; if (this.p.x > x0 && this.p.x < x1 && this.p.z > z0 && this.p.z < z1 && this.p.y < L.y + b.high + 0.9) { if (o.y >= L.y + b.high + 0.88) this.p.y = L.y + b.high + 0.9; else { if (!(o.x > x0 && o.x < x1)) this.p.x = o.x; if (!(o.z > z0 && o.z < z1)) this.p.z = o.z; if (o.x > x0 && o.x < x1 && o.z > z0 && o.z < z1) this.p.z = z1 } } }
      const m = town.plan.w; this.p.x = clamp(this.p.x, -m, m); this.p.z = clamp(this.p.z, -m, m); this.p.y = Math.min(Math.max(130, m * 0.9), this.p.y)
      const g2 = town.groundAt(this.p.x, this.p.z) + 1.62; if (this.p.y < g2) this.p.y += (g2 - this.p.y) * (1 - Math.exp(-dt * 14)) // steps up a terrace
      cam.position.copy(this.p); cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.t.copy(this.p).addScaledVector(cam.getWorldDirection(V), clamp(this.p.y * 0.9, 6, 60)); return
    }
    const P = new THREE.Vector3(), T = new THREE.Vector3(); let lag = this.visit ? this.visitAt(P, T) : this.mode === 'follow' ? this.follow(dt, P, T) : this.map(dt, P, T)
    this.lag += ((this.age < 1.2 ? Math.max(lag, 1.5) : lag) - this.lag) * (1 - Math.exp(-dt * 2))
    const snap = this.cut; if (snap) { this.p.copy(P); this.pv.set(0, 0, 0); this.cut = false }
    // clear the roofs between here and there
    const ahead = town.roofAt(this.p.x + this.pv.x * 0.3, this.p.z + this.pv.z * 0.3, 0.6), here = town.roofAt(P.x, P.z, 0.35), gap = Math.hypot(P.x - this.p.x, P.z - this.p.z); if (here + 0.7 > P.y) P.y = here + 0.7; if (gap > 3 && ahead + 1 > P.y) P.y = ahead + 1
    if (gap > 9) for (const s of [3, 7, 12]) P.y = Math.max(P.y, town.roofAt(this.p.x + ((P.x - this.p.x) * s) / gap, this.p.z + ((P.z - this.p.z) * s) / gap, 0.8) + 3.2)
    for (const k of ['x', 'y', 'z'] as const) [this.p[k], this.pv[k]] = spring(this.p[k], this.pv[k], P[k], this.lag * (this.mode !== 'follow' ? 1 : k !== 'y' ? 0.92 - 0.42 * clamp((30 - gap) / 25) : P.y > this.p.y ? 0.55 : gap < 9 ? 0.55 : 0.92), dt)
    // turn the head instead of chasing a point: near the end of a flight it already looks the way it will stand
    const near = 1 - clamp((Math.hypot(P.x - this.p.x, P.z - this.p.z) - 2) / 22), a = V.copy(T).sub(this.p).normalize().clone(), z = V.copy(T).sub(P).normalize(); a.x += (z.x - a.x) * near; a.z += (z.z - a.z) * near; a.normalize() // heading settles by ground distance, so a drop never turns to face the sea
    if (this.mode === 'follow' && !this.visit && gap > 9) a.y = Math.min(a.y, -0.46 * clamp((gap - 9) / 14)) // on the way across town, look down at it
    const yaw = Math.atan2(-a.x, -a.z), pit = Math.asin(clamp(a.y, this.mode === 'follow' && this.who ? -0.5 : -1, 1)); if (snap) { this.yaw = yaw; this.pitch = pit; this.yv = this.hv = 0 }
    ;[this.yaw, this.yv] = spring(this.yaw, this.yv ?? 0, this.yaw + Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)), 0.85, dt); [this.pitch, this.hv] = spring(this.pitch, this.hv ?? 0, pit, 0.7, dt)
    const min = town.roofAt(this.p.x, this.p.z, 0.6) + 0.25; if (this.p.y < min) { this.p.y += (min - this.p.y) * (1 - Math.exp(-dt * 9)); this.pv.y = Math.max(0, this.pv.y) }
    const f = (this.mode === 'follow' && this.fovTo) || (cam.aspect < 1 ? 50 : 38); cam.fov += (f - cam.fov) * (1 - Math.exp(-dt * 1.6)); cam.updateProjectionMatrix(); cam.position.copy(this.p); cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); cam.updateMatrixWorld(); this.t.copy(this.p).addScaledVector(cam.getWorldDirection(V), clamp(this.p.distanceTo(T), 5, 400))
  }
}
export { LH, io }
