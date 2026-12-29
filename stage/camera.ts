// One camera, four ways of using it: follow an agent, read a file, walk about, see everything.
import * as THREE from 'three'
import { WIDE } from './screens.ts'
import { LOOK } from './look.ts'

const HOLD = 4 // seconds before follow may jump to another agent
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export class Camera {
  constructor(eye, view, world, agents, ui) {
    this.eye = eye; this.world = world; this.agents = agents; this.ui = ui
    this.mode = 'overview'; this.file = null; this.who = null; this.held = -HOLD; this.clock = 0
    this.at = new THREE.Vector3(); this.yaw = 0; this.pitch = 0.6; this.dist = 40
    this.want = { at: new THREE.Vector3(), yaw: 0, pitch: 0.6, dist: 40 }
    this.turn = { yaw: 0, pitch: 0, dist: 1 } // what the person has dragged or zoomed on top
    this.keys = new Set(); this.ray = new THREE.Raycaster(); this.lift = 0
    this.listen(view)
  }
  set(mode, jump = false) {
    this.mode = mode; this.turn = { yaw: 0, pitch: 0, dist: 1 }
    if (mode !== 'read' && this.file) { this.file.held = false; this.file = null }
    if (mode === 'overview') this.overview()
    this.ui.mode(mode); this.ui.hover(null)
    if (jump) { this.at.copy(this.want.at); this.yaw = this.want.yaw; this.pitch = this.want.pitch; this.dist = this.want.dist }
  }
  overview() {
    const b = this.world()?.bounds
    if (!b) return
    const half = Math.tan((this.eye.fov * Math.PI) / 360), yaw = LOOK.draft ? -0.17 : 0.2, pitch = LOOK.draft ? 0.62 : 0.82
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = back.clone().cross(right)
    const corners = [0, 1, 2, 3].flatMap((i) => [0, 2.5].map((y) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, y, i & 2 ? b.max.z : b.min.z)))
    if (LOOK.draft) { corners.length = 0; const s = this.world().paper?.size; for (const x of [Math.min(b.min.x - 1, (s?.x0 ?? 0) + 16), Math.max(b.max.x + 1, (s?.x1 ?? 0) - 16)]) corners.push(new THREE.Vector3(x, 0, b.max.z + 14.5), new THREE.Vector3(x, (this.world().paper?.size?.top ?? 24) * 0.66, b.min.z - 19)) } // the title in front, and the elevation on the wall behind
    // the distance at which every corner is inside the frame, with room for the cards
    const fit = (at) => Math.max(...corners.map((c) => { const v = c.clone().sub(at), near = v.dot(back); return near + Math.max(Math.abs(v.dot(right)) / (half * this.eye.aspect * (LOOK.draft ? 0.95 : 0.9)), Math.abs(v.dot(up)) / (half * (LOOK.draft ? 0.92 : 0.78))) }))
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
  // a shot that takes over following for a moment: somewhere to look, and from how far
  shot(points, seconds, { yaw = 0.3, pitch = 0.42, least = 11, of = null } = {}) {
    if (this.mode !== 'follow') return
    const at = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length)
    const half = Math.tan((this.eye.fov * Math.PI) / 360), far = Math.max(...points.map((p) => p.distanceTo(at)))
    this.cut = { at, dist: Math.min(70, Math.max(least, (far * 1.25) / half / Math.max(1, this.eye.aspect * 0.7) + 5)), yaw, pitch, of, until: this.clock + seconds }
  }
  follow(id) { if (id) { this.who = id; this.held = this.clock } this.set('follow') }
  focus(file, line = null) {
    if (this.file) this.file.held = false
    this.file = file; this.set('read'); file.held = true
    const world = this.world()
    world.scrollTo(file, line ?? file.tower.floors.find((q) => q.kind !== 'imports')?.from ?? 0)
    this.line = file.top
  }
  walkTo(x, z) { this.set('walk'); this.want.at.set(x, 1.6, z); this.want.pitch = 0.22; this.want.dist = 9; this.want.yaw = 0 }
  busy(id) {
    const now = this.agents.get(this.who), mine = this.agents.get(id)
    const writing = (a) => a && !a.gone && !!a.bot.file?.typing
    if (!now || now.gone || (writing(mine) && !writing(now)) || (this.clock - this.held > HOLD && !writing(now))) { this.who = id; this.held = this.clock }
    if (this.mode === 'overview' && !this.touched) this.set('follow')
  }
  changed(file) { this.hand = { file, until: this.clock + 8 } } // you, typing in your own editor

  // square in front of the floor that is out; with none out, a step back to see the whole building
  face(file) {
    if (!file.built) return
    this.world().watch = { file, at: this.want.at }
    const world = this.world(), half = Math.tan((this.eye.fov * Math.PI) / 360), p = file.node.position
    if (file.shown !== null) {
      const s = world.size(file)
      this.want.dist = Math.max(4.2, (WIDE + 1.1) / (2 * half * this.eye.aspect), (s.h + 0.7) / (2 * half))
      this.want.at.set(p.x + 0.22, s.y, p.z + s.z); this.want.yaw = 0.05 + Math.sin(this.clock * 0.23) * 0.03; this.want.pitch = 0.06 + Math.sin(this.clock * 0.31) * 0.012
    } else {
      const top = world.top(file)
      this.want.dist = Math.max(10, (top + 2.5) / (2 * half)); this.want.at.set(p.x, top / 2 + 0.2, p.z); this.want.yaw = 0.42; this.want.pitch = 0.24
    }
  }
  update(dt) {
    this.clock += dt
    const world = this.world()
    if (!world) return
    world.watch = null
    if (this.mode === 'follow' && this.cut && this.clock < this.cut.until) {
      this.want.at.copy(this.cut.at); this.want.dist = this.cut.dist; this.want.pitch = this.cut.pitch; this.want.yaw = this.cut.yaw + (this.cut.until - this.clock) * 0.05
      if (this.cut.of) world.watch = { file: this.cut.of, at: this.cut.at }
    } else if (this.mode === 'follow') {
      let a = this.agents.get(this.who)
      if (!a?.bot.file || a.gone) { a = [...this.agents.values()].filter((q) => q.bot.file && !q.gone).sort((p, q) => (q.since ?? 0) - (p.since ?? 0))[0]; this.who = a?.id ?? this.who }
      const mine = this.hand && this.clock < this.hand.until && !a?.bot.file?.typing ? this.hand.file : null
      let f = mine ?? (a?.gone ? null : a?.bot.file)
      if (this.last && (this.last.file.typing || this.clock < this.last.until) && !f?.typing) f = this.last.file
      if (f?.typing) this.last = { file: f, until: this.clock + 6 }
      if (f && world.files.has(f.path)) this.face(f)
      else this.overview()
    } else if (this.mode === 'overview' && !this.touched) this.want.yaw = LOOK.draft ? -0.13 + Math.sin(this.clock * 0.09) * 0.05 : 0.2 + Math.sin(this.clock * 0.09) * 0.22
    else if (this.mode === 'read' && this.file) this.face(this.file)
    else if (this.mode === 'walk') {
      const k = this.keys, f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0), s = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      const speed = (k.has('shift') ? 22 : 9) * dt, y = this.want.yaw
      this.want.at.x += (-Math.sin(y) * f + Math.cos(y) * s) * speed
      this.want.at.z += (-Math.cos(y) * f - Math.sin(y) * s) * speed
    }
    const ease = 1 - Math.exp(-dt * 3.2)
    const travel = Math.hypot(this.want.at.x - this.at.x, this.want.at.z - this.at.z)
    this.lift += ((this.mode === 'walk' ? 0 : Math.min(1, Math.max(0, travel - 1.5) / 7)) - this.lift) * (1 - Math.exp(-dt * 7))
    this.at.lerp(this.want.at, ease * (1 - this.lift * 0.35))
    this.yaw += (this.want.yaw + this.turn.yaw - this.yaw) * ease
    this.pitch += (clamp(this.want.pitch + this.turn.pitch, 0.02, 1.45) - this.pitch) * ease
    this.dist += (this.want.dist * this.turn.dist - this.dist) * ease
    const pitch = this.pitch + this.lift * Math.max(0, 0.75 - this.pitch), dist = this.dist + this.lift * Math.min(16, travel * 0.7), c = Math.cos(pitch)
    this.eye.position.set(this.at.x + Math.sin(this.yaw) * c * dist, Math.max(0.3, this.at.y + Math.sin(pitch) * dist), this.at.z + Math.cos(this.yaw) * c * dist)
    this.eye.lookAt(this.at)
    const fog = this.fog
    if (fog) { fog.near = this.dist + 25; fog.far = this.dist * 2.4 + 110 }
    this.eye.updateMatrixWorld()
  }
  pick(x, y) {
    const world = this.world()
    if (LOOK.draft) return this.touch(x, y)
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.eye)
    const hit = this.ray.intersectObjects([...world.files.values()].flatMap((f) => (f.shown === null ? [f.face, f.solid] : [f.screen, f.face, f.solid])))[0]
    if (!hit) return null
    const f = hit.object.userData.file, up = (hit.point.y - f.node.position.y) / f.node.scale.y
    this.hit = hit.object === f.screen ? null : f.tower.floors.find((q) => up >= q.y && up <= q.y + q.h)?.from ?? null
    return f
  }
  // in the drawing a building has no mesh: the ray is tried against its floors, and against the sheet that is out
  touch(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.eye)
    const o = this.ray.ray.origin, d = this.ray.ray.direction
    let best = Infinity, found = null, line = null
    for (const f of this.world()?.files.values() ?? []) {
      if (!f.tower) continue
      const p = f.node.position
      if (f.shown !== null && f.roll > 0.9) {
        const s = this.world().size(f), t = (p.z + s.z - o.z) / d.z
        if (t > 0 && t < best && Math.abs(o.x + d.x * t - p.x) < WIDE / 2 && Math.abs(o.y + d.y * t - s.y) < s.h / 2) { best = t; found = f; line = null }
      }
      for (const q of f.tower.floors) {
        if (q.open) continue
        let a = 0.1, b = best
        for (const [from, dir, lo, hi] of [[o.x, d.x, p.x - q.w / 2, p.x + q.w / 2], [o.y, d.y, q.y * f.grow, (q.y + q.h) * f.grow], [o.z, d.z, p.z - q.d, p.z]]) {
          const u = (lo - from) / dir, v = (hi - from) / dir
          a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v))
        }
        if (a < b) { best = a; found = f; line = q.from }
      }
    }
    this.hit = line
    return found
  }
  listen(view) {
    let down = null
    view.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: 0 }; view.setPointerCapture(e.pointerId) })
    view.addEventListener('pointermove', (e) => {
      if (!down) { const f = this.pick(e.clientX, e.clientY); this.over = f; view.style.cursor = f ? 'pointer' : ''; this.ui.hover(f, e.clientX, e.clientY); return }
      this.ui.hover(null)
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      down.x = e.clientX; down.y = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy)
      if (down.moved < 5) return
      this.touched = true
      if (this.mode === 'walk') { this.want.yaw -= dx * 0.005; this.want.pitch = clamp(this.want.pitch + dy * 0.004, 0.02, 1.45) }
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
        this.world().scrollTo(this.file, this.line)
      } else this.turn.dist = clamp(this.turn.dist * Math.exp(e.deltaY * 0.0012), 0.25, 3)
    }, { passive: false })
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'm') { this.touched = true; this.set('overview') }
      else if (k === 'f') { this.touched = false; this.follow() }
      else if (k === 'escape') { this.touched = false; this.set(this.agents.size ? 'follow' : 'overview') }
      else if (k === 'tab') {
        e.preventDefault()
        const ids = [...this.agents.values()].filter((a) => a.bot.file && !a.gone).map((a) => a.id)
        if (ids.length) this.follow(ids[(ids.indexOf(this.who) + 1) % ids.length])
      } else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k)
        if (this.mode !== 'walk' && k !== 'shift') {
          this.touched = true
          const at = this.at.clone(), yaw = this.yaw, dist = Math.min(this.dist, 14), pitch = Math.min(this.pitch, 0.5)
          this.set('walk'); this.want.at.set(at.x, 1.6, at.z); this.want.yaw = yaw; this.want.dist = dist; this.want.pitch = pitch
        }
      }
    })
    addEventListener('resize', () => { if (this.mode === 'overview') this.overview() })
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    addEventListener('blur', () => this.keys.clear())
  }
}
