// One camera, four ways of using it: follow an agent, read a file, walk about, see everything.
import * as THREE from 'three'
import { WIDE } from './screens.ts'
import { LOOK } from './look.ts'
import type { Actor, Building } from './types.ts'
import type { Hud } from './hud.ts'
import type { Drawing } from './world.ts'

const HOLD = 4 // seconds before follow may jump to another agent
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const EYES = 1.75, NEXT = 4.1, STREET_VIEW = 66 // how high you look from, and how far from a front you stop to read it

export type Mode = 'overview' | 'read' | 'walk' | 'follow'
interface Aim { at: THREE.Vector3; yaw: number; pitch: number; dist: number }
/** A look at something else for a moment. of: the file that must stay in sight. */
export interface Shot extends Aim { of: Building | null; until: number; agent?: Actor }

export class Camera {
  eye: THREE.PerspectiveCamera
  agents: Map<string, Actor>
  held: number
  yaw: number
  pitch: number
  dist: number
  fov: number
  world: () => Drawing | null
  ui: Hud
  mode: Mode
  file: Building | null
  who: string | null
  clock: number
  at: THREE.Vector3
  want: Aim
  turn: { yaw: number; pitch: number; dist: number }
  keys: Set<string>
  ray: THREE.Raycaster
  lift: number
  cut!: Shot | null
  line!: number
  touched!: boolean
  hand!: { file: Building; until: number }
  last!: { file: Building; until: number }
  looked?: number
  facing!: Building | null
  facingLine!: number | null
  hit!: number | null
  jolt!: number
  fog!: THREE.Fog | null
  over?: Building | null
  back!: Building | null
  knock?: () => void
  constructor(eye: THREE.PerspectiveCamera, view: HTMLCanvasElement, world: () => Drawing | null, agents: Map<string, Actor>, ui: Hud) {
    this.eye = eye; this.world = world; this.agents = agents; this.ui = ui
    this.mode = 'overview'; this.file = null; this.who = null; this.held = -HOLD; this.clock = 0
    this.at = new THREE.Vector3(); this.yaw = 0; this.pitch = 0.6; this.dist = 40
    this.want = { at: new THREE.Vector3(), yaw: 0, pitch: 0.6, dist: 40 }
    this.turn = { yaw: 0, pitch: 0, dist: 1 } // what the person has dragged or zoomed on top
    this.keys = new Set(); this.ray = new THREE.Raycaster(); this.lift = 0
    this.fov = eye.fov // on the street the eye takes in more
    this.listen(view)
  }
  set(mode: Mode, jump = false) {
    this.mode = mode; this.turn = { yaw: 0, pitch: 0, dist: 1 }
    if (mode !== 'read' && this.file) { this.file.held = false; this.file = null }
    if (mode === 'overview') this.overview()
    this.ui.mode(mode); this.ui.hover(null)
    if (jump) { this.at.copy(this.want.at); this.yaw = this.want.yaw; this.pitch = this.want.pitch; this.dist = this.want.dist }
  }
  overview() {
    const b = this.world()?.bounds
    if (!b) return
    const half = Math.tan((this.fov * Math.PI) / 360), yaw = LOOK.draft ? -0.17 : 0.2, pitch = LOOK.draft ? 0.62 : 0.82
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = back.clone().cross(right)
    const corners = [0, 1, 2, 3].flatMap((i) => [0, 2.5].map((y) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, y, i & 2 ? b.max.z : b.min.z)))
    if (LOOK.draft) { corners.length = 0; const s = this.world()!.paper?.size; for (const x of [Math.min(b.min.x - 1, (s?.x0 ?? 0) + 16), Math.max(b.max.x + 1, (s?.x1 ?? 0) - 16)]) corners.push(new THREE.Vector3(x, 0, b.max.z + 14.5), new THREE.Vector3(x, (this.world()!.paper?.size?.top ?? 24) * 0.66, b.min.z - 19)) } // the title in front, and the elevation on the wall behind
    // the distance at which every corner is inside the frame, with room for the cards
    const fit = (at: THREE.Vector3) => Math.max(...corners.map((c) => { const v = c.clone().sub(at), near = v.dot(back); return near + Math.max(Math.abs(v.dot(right)) / (half * this.eye.aspect * (LOOK.draft ? 0.95 : 0.9)), Math.abs(v.dot(up)) / (half * (LOOK.draft ? 0.92 : 0.78))) }))
    const at = new THREE.Vector3()
    for (let step = 16; step > 0.2; step /= 2) for (const s of [-step, step]) if (fit(at.clone().setZ(at.z + s)) < fit(at)) at.z += s
    // then slide until there is as much floor above the middle as below it
    for (let k = 0; k < 6; k++) {
      const d = fit(at), ys = corners.map((c) => { const v = c.clone().sub(at); return v.dot(up) / ((d - v.dot(back)) * half) })
      at.z -= ((Math.max(...ys) + Math.min(...ys)) / 2 - (LOOK.draft ? 0.05 : 0)) * d * half / Math.sin(pitch)
      if (LOOK.draft) { const xs = corners.map((c) => { const v = c.clone().sub(at); return v.dot(right) / (d - v.dot(back)) }), off = ((Math.max(...xs) + Math.min(...xs)) / 2) * d; at.x += off * Math.cos(yaw); at.z -= off * Math.sin(yaw) } // the sheet is not square to the eye, so neither is its middle
    }
    this.want.at.copy(at); this.want.yaw = yaw; this.want.pitch = pitch; this.want.dist = fit(at)
  }
  // everything that matters at once, from high enough to see over the roofs
  survey(points: THREE.Vector3[]) {
    this.set('overview')
    const xs = points.map((p) => p.x), zs = points.map((p) => p.z), x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 5, z1 = Math.max(...zs) + 4, half = Math.tan((this.fov * Math.PI) / 360), pitch = 0.95
    const far = Math.max(26, (x1 - x0) / 2 / (half * this.eye.aspect * 0.82), ((z1 - z0) / 2) * Math.sin(pitch) / (half * 0.8) + (z1 - z0) * 0.2)
    if (far >= this.want.dist) return // the whole sheet is no further away
    this.want.at.set((x0 + x1) / 2, 0, (z0 + z1) / 2); this.want.dist = far; this.want.pitch = pitch; this.want.yaw = -0.1
  }
  // a shot that takes over following for a moment: somewhere to look, and from how far
  shot(points: THREE.Vector3[], seconds: number, { yaw = 0.3, pitch = 0.42, least = 11, of = null }: { yaw?: number; pitch?: number; least?: number; of?: Building | null } = {}) {
    if (this.mode !== 'follow') return
    const at = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length)
    const half = Math.tan((this.fov * Math.PI) / 360), far = Math.max(...points.map((p) => p.distanceTo(at)))
    this.cut = { at, dist: Math.min(70, Math.max(least, (far * 1.25) / half / Math.max(1, this.eye.aspect * 0.7) + 5)), yaw, pitch, of, until: this.clock + seconds }
  }
  follow(id?: string | undefined) { if (id) { this.who = id; this.held = this.clock } this.set('follow') }
  focus(file: Building, line: number | null = null) {
    if (this.file) this.file.held = false
    this.file = file; this.set('read'); file.held = true
    const world = this.world()
    world!.scrollTo(file, line ?? file.tower.floors.find((q) => q.kind !== 'imports')?.from ?? 0)
    this.line = file.top
  }
  // down on the street, in front of the file nearest to a place
  walkTo(x: number, z: number, file: Building | null = null) {
    let best = Infinity
    if (!file) for (const f of this.world()?.files.values() ?? []) { const d = Math.hypot(f.pos.x - x, f.pos.z + NEXT - z) + ((f.tower?.top ?? 0) < 2.6 ? 14 : 0); if (d < best) { best = d; file = f } } // a front tall enough to read, if there is one near
    this.set('walk'); this.want.at.set(file?.pos.x ?? x, EYES, file ? file.pos.z + NEXT : z); this.want.pitch = -0.04; this.want.dist = 0.02; this.want.yaw = 0
  }
  // where a first walk begins: the file most others import
  main() { const w = this.world(); let best: Building | null = null, most = 0; for (const f of w?.files.values() ?? []) { const n = w!.imports?.get(f.path)?.size ?? 0; if (n > most && f.tower?.top > 2.6) { most = n; best = f } } return best }
  // buildings are solid: how far a step may go along one axis
  free(x: number, z: number) {
    for (const f of this.world()!.files.values()) {
      if (!f.tower || f.grow < 0.3) continue
      const p = f.node.position
      if (Math.abs(x - p.x) < f.tower.wide / 2 + 0.3 && z < p.z + 0.7 && z > p.z - 2.9) return false
    }
    return true
  }
  busy(id: string) {
    const now = this.agents.get(this.who!), mine = this.agents.get(id)
    const writing = (a: Actor | undefined) => a && !a.gone && !!a.bot.file?.typing
    if (!now || now.gone || (writing(mine) && !writing(now)) || (this.clock - this.held > HOLD && !writing(now))) { this.who = id; this.held = this.clock }
    if (this.mode === 'overview' && !this.touched) this.set('follow')
  }
  needs(id: string) { if (this.mode === 'follow' || (this.mode === 'overview' && !this.touched)) this.follow(id) }
  changed(file: Building) { this.hand = { file, until: this.clock + 8 } } // you, typing in your own editor

  // square in front of the floor that is out; with none out, a step back to see the whole building
  face(file: Building) {
    if (!file.built) return
    this.world()!.watch = { file, at: this.want.at }
    const world = this.world(), half = Math.tan((this.fov * Math.PI) / 360), p = file.node.position
    if (file.shown !== null) {
      const s = world!.size(file)
      this.want.dist = Math.max(4.2, (WIDE + 1.1) / (2 * half * this.eye.aspect), (s.h + 0.7) / (2 * half))
      this.want.at.set(p.x + 0.22, s.y, p.z + s.z); this.want.yaw = 0.05 + Math.sin(this.clock * 0.23) * 0.03; this.want.pitch = 0.06 + Math.sin(this.clock * 0.31) * 0.012
    } else {
      const top = world!.top(file)
      this.want.dist = Math.max(10, (top + 2.5) / (2 * half)); this.want.at.set(p.x, top / 2 + 0.2, p.z); this.want.yaw = 0.42; this.want.pitch = 0.24
    }
  }
  update(dt: number) {
    this.clock += dt
    const world = this.world()
    if (!world) return
    world.watch = null
    if (this.mode === 'follow' && this.cut && this.clock < this.cut.until) {
      this.want.at.copy(this.cut.at); this.want.dist = this.cut.dist; this.want.pitch = this.cut.pitch; this.want.yaw = this.cut.yaw + (this.cut.until - this.clock) * 0.05
      if (this.cut.of) world.watch = { file: this.cut.of, at: this.cut.at }
    } else if (this.mode === 'follow') {
      let a = this.agents.get(this.who!)
      if (!a?.bot.file || a.gone) { a = [...this.agents.values()].filter((q) => q.bot.file && !q.gone).sort((p, q) => (q.since ?? 0) - (p.since ?? 0))[0]; this.who = a?.id ?? this.who }
      const mine = this.hand && this.clock < this.hand.until && !a?.bot.file?.typing ? this.hand.file : null
      let f = mine ?? (a?.gone ? null : a?.bot.file)
      if (this.last && (this.last.file.typing || this.clock < this.last.until) && !f?.typing) f = this.last.file
      if (f?.typing) this.last = { file: f, until: this.clock + 6 }
      if (a && !a.gone && a.state === 'wait' && !f?.typing) { const g = a.bot.goal; this.want.at.set(g.x - 0.9, 1.5, g.z); this.want.dist = 9; this.want.pitch = 0.2; this.want.yaw = 0.12; world.watch = { file: a.bot.file, at: this.want.at } } // it has its hand up: look at it
      else if (f && world.files.has(f.path)) this.face(f)
      else this.overview()
    } else if (this.mode === 'overview' && !this.touched) this.want.yaw = LOOK.draft ? -0.13 + Math.sin(this.clock * 0.09) * 0.05 : 0.2 + Math.sin(this.clock * 0.09) * 0.22
    else if (this.mode === 'read' && this.file) this.face(this.file)
    else if (this.mode === 'walk') {
      const k = this.keys, f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0), s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)
      const speed = (k.has('shift') ? 15 : 6) * dt, y = this.want.yaw, a = this.want.at
      this.want.yaw -= ((k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0)) * dt * 1.6
      this.go((-Math.sin(y) * f + Math.cos(y) * s) * speed, (-Math.cos(y) * f - Math.sin(y) * s) * speed)
      a.y = EYES
      if (this.clock - (this.looked ?? 0) > 0.15) { this.looked = this.clock; const hit = this.pick(innerWidth / 2, innerHeight * 0.45); this.facing = hit && Math.hypot(hit.node.position.x - this.at.x, hit.node.position.z - this.at.z) < 11 ? hit : null; this.facingLine = this.hit }
    }
    const walking = this.mode === 'walk' && this.dist < 1.5, ease = 1 - Math.exp(-dt * (walking ? 11 : 3.2))
    const travel = Math.hypot(this.want.at.x - this.at.x, this.want.at.z - this.at.z)
    this.lift += ((this.mode === 'walk' ? 0 : Math.min(1, Math.max(0, travel - 1.5) / 7)) - this.lift) * (1 - Math.exp(-dt * 7))
    this.at.lerp(this.want.at, ease * (1 - this.lift * 0.35))
    this.yaw += (this.want.yaw + this.turn.yaw - this.yaw) * ease
    this.pitch += (clamp(this.want.pitch + this.turn.pitch, this.mode === 'walk' ? -0.95 : 0.02, 1.45) - this.pitch) * ease
    this.dist += (this.want.dist * this.turn.dist - this.dist) * ease
    const pitch = this.pitch + this.lift * Math.max(0, 0.75 - this.pitch), dist = this.dist + this.lift * Math.min(16, travel * 0.7), c = Math.cos(pitch)
    this.eye.position.set(this.at.x + Math.sin(this.yaw) * c * dist, Math.max(0.3, this.at.y + Math.sin(pitch) * dist), this.at.z + Math.cos(this.yaw) * c * dist)
    if (this.jolt > 0.01) { this.jolt *= Math.exp(-dt * 5); const j = this.jolt * 0.11, c = this.clock; this.eye.position.x += Math.sin(c * 71) * j; this.eye.position.y += Math.sin(c * 83 + 1) * j } // something heavy came down
    this.eye.lookAt(this.at)
    const fov = this.mode === 'walk' ? STREET_VIEW : this.fov
    if (Math.abs(this.eye.fov - fov) > 0.01) { this.eye.fov += (fov - this.eye.fov) * ease; this.eye.updateProjectionMatrix() }
    const fog = this.fog
    if (fog) { fog.near = this.dist + 25; fog.far = this.dist * 2.4 + 110 }
    this.eye.updateMatrixWorld()
  }
  go(dx: number, dz: number) { const a = this.want.at, was = !this.free(a.x, a.z); if (was || this.free(a.x + dx, a.z)) a.x += dx; if (was || this.free(a.x, a.z + dz)) a.z += dz }
  pick(x: number, y: number) {
    const world = this.world()
    if (LOOK.draft) return this.touch(x, y)
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.eye)
    const hit = this.ray.intersectObjects([...world!.files.values()].flatMap((f) => (f.shown === null ? [f.face, f.solid] : [f.screen, f.face, f.solid])))[0]
    if (!hit) return null
    const f = hit.object.userData.file as Building, up = (hit.point.y - f.node.position.y) / f.node.scale.y
    this.hit = hit.object === f.screen ? null : f.tower.floors.find((q) => up >= q.y && up <= q.y + q.h)?.from ?? null
    return f
  }
  // in the drawing a building has no mesh: the ray is tried against its floors, and against the sheet that is out
  touch(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.eye)
    const o = this.ray.ray.origin, d = this.ray.ray.direction
    let best = Infinity, found: Building | null = null, line: number | null = null
    for (const f of this.world()?.files.values() ?? []) {
      if (!f.tower) continue
      const p = f.node.position
      if (f.shown !== null && f.roll > 0.9) {
        const s = this.world()!.size(f), t = (p.z + s.z - o.z) / d.z
        if (t > 0 && t < best && Math.abs(o.x + d.x * t - p.x) < WIDE / 2 && Math.abs(o.y + d.y * t - s.y) < s.h / 2) { best = t; found = f; line = null }
      }
      for (const q of f.tower.floors) {
        if (q.open) continue
        let a = 0.1, b = best
        for (const [from, dir, lo, hi] of [[o.x, d.x, p.x - q.w / 2, p.x + q.w / 2] as const, [o.y, d.y, q.y * f.grow, (q.y + q.h) * f.grow], [o.z, d.z, p.z - q.d, p.z]]) {
          const u = (lo - from) / dir, v = (hi - from) / dir
          a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v))
        }
        if (a < b) { best = a; found = f; line = q.from }
      }
    }
    this.hit = line
    return found
  }
  listen(view: HTMLElement) {
    let down: { x: number; y: number; moved: number } | null = null
    view.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: 0 }; view.setPointerCapture(e.pointerId) })
    view.addEventListener('pointermove', (e) => {
      if (!down) { const f = this.pick(e.clientX, e.clientY); this.over = f; view.style.cursor = f ? 'pointer' : ''; this.ui.hover(f, e.clientX, e.clientY); return }
      this.ui.hover(null)
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      down.x = e.clientX; down.y = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy)
      if (down.moved < 5) return
      this.touched = true
      if (this.mode === 'walk') { this.want.yaw += dx * 0.0032; this.want.pitch = clamp(this.want.pitch - dy * 0.0026, -0.95, 1.1) } // the street is dragged, as in any street view
      else { this.turn.yaw -= dx * 0.005; this.turn.pitch += dy * 0.004 }
    })
    view.addEventListener('pointerleave', () => { this.over = null; this.ui.hover(null) })
    view.addEventListener('pointerup', (e) => {
      const click = down && down.moved < 5
      down = null
      if (!click) return
      const f = this.pick(e.clientX, e.clientY)
      if (f) { this.touched = true; this.focus(f, this.hit) }
    })
    view.addEventListener('wheel', (e) => {
      e.preventDefault(); this.touched = true
      if (this.mode === 'read' && this.file && !e.ctrlKey) {
        const step = Math.sign(e.deltaY) * 4
        this.line = clamp(this.line + step, 0, this.file.lines.length - 1)
        this.world()!.scrollTo(this.file, this.line)
      } else if (this.mode === 'walk') { const n = -Math.sign(e.deltaY) * 0.9; this.go(-Math.sin(this.want.yaw) * n, -Math.cos(this.want.yaw) * n)
      } else this.turn.dist = clamp(this.turn.dist * Math.exp(e.deltaY * 0.0012), 0.25, 3)
    }, { passive: false })
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'g') { const a = [...this.agents.values()].find((q) => q.state === 'wait' && !q.gone); if (a) { this.touched = false; this.follow(a.id) } }
      else if ((k === 'e' || k === 'enter') && this.mode === 'walk' && this.facing) { this.touched = true; this.back = this.facing; this.focus(this.facing, this.facingLine) }
      else if (k === 'escape' && this.mode === 'read' && this.back) { const f = this.back; this.back = null; this.walkTo(0, 0, f) }
      else if (k === 'x') { if (!e.repeat) this.knock?.() }
      else if (k === 'm') { this.touched = true; this.set('overview') }
      else if (k === 'f') { this.touched = false; this.follow() }
      else if (k === 'escape') { this.touched = false; this.set(this.agents.size ? 'follow' : 'overview') }
      else if (k === 'tab') {
        e.preventDefault()
        const ids = [...this.agents.values()].filter((a) => a.bot.file && !a.gone).map((a) => a.id)
        if (ids.length) this.follow(ids[(ids.indexOf(this.who!) + 1) % ids.length])
      } else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k)
        if (this.mode !== 'walk' && k !== 'shift') {
          this.touched = true
          const a = this.mode === 'follow' ? this.agents.get(this.who!)?.bot.file : null
          this.walkTo(this.at.x, this.at.z, this.file ?? this.over ?? a ?? (this.mode === 'overview' ? this.main() : null))
        }
      }
    })
    addEventListener('resize', () => { if (this.mode === 'overview') this.overview() })
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    addEventListener('blur', () => this.keys.clear())
  }
}
