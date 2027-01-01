// Knock a building down, and watch what it was holding up. Every file that imports it goes too, then the files that import those.
// Only the drawing falls: nothing on disk is touched, and it all stands up again.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { run } from './ink.ts'
import type { Mode } from './camera.ts'
import type { Building, Ctx, Listeners, Seg, Spot } from './types.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const RED = LOOK.red ?? '#c8553d', HOLD = 1.15 // how long the first one groans before it goes
const smooth = (u: number) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u) }

interface Fall { path: string; by: Fall | null; hop: number }
interface Falling extends Fall {
  f: Building
  from?: Falling['f'] // what pulled it down
  leave: number // when the crack sets out, and when it arrives
  t: number
  span: number
  lean: number
  way: number
  went?: boolean
  hit?: boolean
}
// who falls when a file goes: [{ path, by, hop }], nearest first. users: path -> set of the paths that import it
export function falls(users: Map<string, Set<string>>, path: string) {
  const out: Fall[] = [{ path, by: null, hop: 0 }], seen = new Set([path])
  for (let i = 0; i < out.length; i++) for (const u of [...(users.get(out[i].path) ?? [])].sort()) if (!seen.has(u)) { seen.add(u); out.push({ path: u, by: out[i], hop: out[i].hop + 1 }) }
  return out
}
export const TRACED = /\.([cm]?[jt]sx?|vue|svelte|astro|py)$/

export class Wreck {
  ctx: Ctx
  list: Falling[] | null
  t: number
  last: number
  on: Listeners
  end!: number
  down!: number
  back!: number | null
  file!: Building
  came!: Mode
  pulled!: boolean
  slot!: number
  constructor(ctx: Ctx) {
    this.ctx = ctx; this.list = null; this.t = 0; this.last = 0
    // any news from the real repo matters more than this
    this.on = { town: () => this.forget(), layout: () => this.forget(), edit: () => this.stop(), gone: () => this.forget() }
  }
  get active() { return !!this.list }
  start(f: Building) {
    const { links, world, ink, cam, sound, ui } = this.ctx, w = world()
    if (!f?.tower || !f.built || this.list) return
    links.update(w)
    const list = falls(links.users, f.path).map((q) => ({ ...q, f: w.files.get(q.path) })).filter((q) => q.f?.built) as Falling[]
    const at = new Map<string, Falling>()
    let end = 0
    for (const q of list) {
      const p = q.by && at.get(q.by.path)
      if (p) { q.from = p.f; q.leave = p.t + 0.25; q.t = q.leave + 0.3 + Math.min(1.1, Math.hypot(q.f.pos.x - p.f.pos.x, q.f.pos.z - p.f.pos.z) * 0.022) + Math.random() * 0.3 } else q.t = HOLD
      at.set(q.path, q); end = Math.max(end, q.t)
    }
    const squeeze = Math.min(1, 9 / end) // the biggest wave still ends within about nine seconds
    for (const q of list) { if (q.hop) { q.t = HOLD + (q.t - HOLD) * squeeze; q.leave = HOLD + (q.leave - HOLD) * squeeze } q.span = 0.75 + Math.min(0.7, q.f.tower.top * 0.05); q.lean = (0.1 + Math.random() * 0.16) * (CALM ? 0.4 : 1); q.way = Math.random() * 6.283 }
    this.end = HOLD + (end - HOLD) * squeeze + 1.4; this.list = list; this.t = 0; this.down = 0; this.back = null; this.file = f; this.came = cam.mode === 'walk' ? 'walk' : cam.mode; this.pulled = false
    // the cracks: one text of lines on the ground, drawn along by the time that has passed
    this.slot = ink.slot()
    const segs: Seg[] = []
    for (const q of list) if (q.from) {
      const a = q.from.pos, b = q.f.pos, far = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(3, Math.min(9, Math.round(far / 2.4))), nx = -(b.z - a.z) / far, nz = (b.x - a.x) / far, pts: Spot[] = []
      for (let i = 0; i <= n; i++) { const u = i / n, off = i && i < n ? (Math.random() - 0.5) * Math.min(1.5, far * 0.16) : 0; pts.push([a.x + (b.x - a.x) * u + nx * off, 0.03, a.z + (b.z - a.z) * u + nz * off]) }
      segs.push(...run(pts, { px: Math.max(1.3, 3 - q.hop * 0.5), colour: RED, from: q.leave / this.end, to: q.t / this.end }))
    }
    if (this.slot) { ink.set('cracks', this.slot, segs); ink.state(this.slot, { drawn: 0, alpha: 1 }) }
    for (const q of list) { q.f.wreck = { sink: 0, lean: 0, buckle: 0, way: q.way, red: 0 }; if (q.f.face?.visible) this.ctx.world().mould(q.f) }
    sound.creak?.(); ui.wreck(this.words())
  }
  words() {
    const { world } = this.ctx, f = this.file, all = this.list!.length - 1, first = this.list!.filter((q) => q.hop === 1).length
    const why = all ? (all === first ? `${all === 1 ? 'It imports' : 'They all import'} it directly.` : `${first} import${first === 1 ? 's' : ''} it directly, ${all - first} through those.`)
      : TRACED.test(f.path) ? 'No file here imports it. That is not proof that nothing uses it.' : 'Imports are only followed in JavaScript, TypeScript and Python.'
    return { name: f.name, down: Math.max(0, this.down - 1), all, of: world().files.size, why, done: this.t > this.end, back: !!this.back }
  }
  // everything stands up again
  stop() { if (this.list && this.back === null) { this.back = 0; this.ctx.sound.create?.() } }
  forget() { // at once: the buildings themselves are about to change
    if (!this.list) return
    for (const q of this.list) { q.f.wreck = null; if (q.f.slot) this.ctx.ink.ruin(q.f.slot, null) }
    this.ctx.ink.drop('cracks'); this.ctx.ink.free(this.slot); this.list = null; this.ctx.ui.wreck(null)
  }
  slips(f: Building) { // the code itself comes off the front
    const { fx } = this.ctx, p = f.pos
    f.lines.filter((l) => l.trim().length > 8).slice(0, 60).sort(() => Math.random() - 0.5).slice(0, 16).forEach((text) => {
      const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '600 30px "JetBrains Mono", monospace', t = text.trim().slice(0, 52)
      g.font = font; c.width = g.measureText(t).width + 28; c.height = 46; g.font = font
      g.fillStyle = LOOK.cotton ?? '#d8d1bf'; g.fillRect(0, 0, c.width, 46); g.fillStyle = LOOK.navy ?? '#243648'; g.textBaseline = 'middle'; g.fillText(t, 14, 25)
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
      const m = new THREE.Mesh(new THREE.PlaneGeometry((c.width / 46) * 0.17, 0.17), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, toneMapped: false }))
      m.position.set(p.x + (Math.random() - 0.5) * 2.6, 0.6 + Math.random() * Math.min(5, f.tower.top), p.z + 0.2)
      fx.fall(m, 2.6 + Math.random() * 1.6, V((Math.random() - 0.5) * 3, 1 + Math.random() * 2.4, 0.2 + Math.random() * 0.9), V(0, 0, 0).randomDirection().multiplyScalar(2.4))
    })
  }
  update(dt: number) {
    if (!this.list) return
    const { ink, works, sound, cam, ui } = this.ctx
    this.t += dt
    if (this.back !== null) this.back += dt / 1.1
    let down = 0
    for (const q of this.list) {
      const r = q.f.wreck, since = this.t - q.t
      if (!r) continue
      const strain = q.hop ? smooth((since + 0.3) / 0.3) : smooth(this.t / HOLD), u = Math.max(0, Math.min(1, since / q.span)), drop = u * u // it gives way slowly and lands hard
      if (since > 0) down++
      if (since > 0 && !q.went) { q.went = true; if (!q.hop) this.slips(q.f); if (!CALM) for (let i = 0; i < (q.hop ? 3 : 14); i++) works?.crumbs.drop(V(q.f.pos.x + (Math.random() - 0.5) * q.f.tower.wide, 0.4 + Math.random() * 2, q.f.pos.z + 0.1), V((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, 0.8 + Math.random() * 2.4), ['#cfd6d8', '#93a6b6', '#17498a', RED][Math.floor(Math.random() * 4)], 0.05 + Math.random() * 0.09) }
      if (u >= 1 && !q.hit) { q.hit = true; if (this.t - this.last > 0.07) { this.last = this.t; sound.thud?.() } if (!q.hop && !CALM) cam.jolt = 1; if (q.hop < 2) works?.jolt(q.f.pos.x, q.f.pos.z, q.hop ? 0.5 : 1.3) }
      const k = this.back === null ? 1 : 1 - smooth(this.back * 1.5 - Math.min(0.5, q.hop * 0.12)), tremble = !CALM && since < 0 && strain > 0 ? Math.sin(this.t * 46 + q.way) * 0.035 * strain : 0
      r.sink = drop * 0.86 * k; r.lean = (q.lean * smooth(u * 1.6) + strain * 0.02) * k; r.buckle = (0.05 * strain + 0.42 * smooth(u * 1.3) + tremble) * k; r.red = Math.max(strain * 0.35, u > 0 ? 0.8 - Math.min(0.4, q.hop * 0.1) : 0) * k
      if (q.f.slot) ink.ruin(q.f.slot, r)
    }
    this.down = down
    if (this.slot) ink.state(this.slot, { drawn: Math.min(1, this.t / this.end), alpha: this.back === null ? 1 : Math.max(0, 1 - this.back * 1.6) })
    if (!this.pulled && this.t > HOLD + 0.95) { this.pulled = true; if (this.list.length > 1) { cam.touched = true; cam.survey(this.list.map((q) => q.f.pos)) } }
    ui.wreck(this.words())
    if (this.back !== null && this.back > 1.15) { const came = this.came, f = this.file, w = this.ctx.world(), moved = this.list.length > 1; for (const q of this.list) { q.f.wreck = null; if (w.files.has(q.path)) w.mould(q.f) } this.forget(); if (came === 'walk' && moved && cam.mode === 'overview') cam.walkTo(0, 0, f) }
  }
}
