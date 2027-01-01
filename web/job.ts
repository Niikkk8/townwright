// One edit being painted. Old lines get rolled over, then new lines are lettered one character at a time.
// Claude Code reports an edit whole; this is an animation of it, never a live feed of keystrokes.
import { tidy } from './world.ts'
import type { House } from './world.ts'
import type { PageRow, Stroke } from './types.ts'
import type { EditMessage, Hunk } from '../types/protocol.ts'
import type * as THREE from 'three'
export class Job {
  row: number
  wipeSt!: number
  house: House
  tint: number
  strokes: Strokes
  hunks: Hunk[]
  created: boolean
  i: number
  k: number
  t: number
  phase: string
  done: boolean
  col: number
  pressed: boolean
  rate: number
  lines: number
  each: number
  flag?: () => void
  now!: PageRow | null
  st!: number
  used!: number
  total!: number
  constructor(house: House, msg: EditMessage, tint: number, strokes: Strokes) {
    this.house = house; this.hunks = msg.hunks; this.tint = tint; this.strokes = strokes; this.created = msg.created
    this.i = 0; this.k = 0; this.t = 0; this.phase = 'wipe'; this.done = false; this.row = msg.hunks[0]?.at ?? 0; this.col = 0; this.pressed = false
    const chars = msg.hunks.reduce((s, h) => s + h.add.reduce((a, l: string) => a + Math.min(110, l.trim().length) + 5, 0), 0)
    this.rate = chars / Math.min(11, Math.max(0.5, chars / 62)) // big edits speed up: nothing takes longer than 11 s
    this.lines = msg.hunks.reduce((s, h) => s + h.add.length, 0); this.each = Math.max(1, Math.ceil(this.lines / 90))
  }
  get ready() { return this.house.jobs[0] === this }
  update(dt: number, now: number, speed = 1) {
    if (this.done) return
    this.pressed = false
    let left = dt * speed, low = Infinity
    const rows = this.house.rows
    while (left > 0 && !this.done) {
      const h = this.hunks[this.i]
      if (!h) { this.done = true; this.flag?.(); break }
      if (this.phase === 'wipe') {
        this.row = Math.min(h.at, Math.max(0, rows.length - 1))
        if (!h.del) { this.phase = 'type'; continue }
        const T = Math.min(0.5, 0.22 + h.del * 0.03)
        if (!this.wipeSt) this.wipeSt = this.strokes.next(0, now, this.house)
        this.t += left; left = Math.max(0, this.t - T)
        const f = Math.min(1, this.t / T)
        for (let r = 0; r < h.del; r++) { const q = rows[h.at + r]; if (!q) continue; q.wipeSt = this.wipeSt; q.wipe = Math.ceil(f * (Math.min(110, q.s.length) + 2)) }
        this.col = f * 40; this.row = h.at + Math.floor(f * (h.del - 1)); low = Math.min(low, h.at)
        if (this.t >= T) { rows.splice(h.at, h.del); this.t = 0; this.phase = 'type'; this.wipeSt = 0 }
        continue
      }
      if (this.k >= h.add.length) { this.i++; this.k = 0; this.phase = 'wipe'; continue }
      let q = this.now
      if (!q) {
        const s = tidy(h.add[this.k])
        q = this.now = { s, shown: s.length - s.trimStart().length, f: 0, st: this.stroke(now) }
        q.f = q.shown; rows.splice(h.at + this.k, 0, q)
      }
      this.row = h.at + this.k; low = Math.min(low, this.row)
      const end = Math.min(110, q.s.length) + 3, need = (end - q.f!) / this.rate
      q.f! += Math.min(left, need) * this.rate; left -= need
      const was = q.shown; q.shown = Math.floor(q.f!); this.col = Math.min(110, q.f!)
      if (q.shown !== was && q.s[q.shown - 1] > ' ') this.pressed = true
      if (q.f! >= end - 0.001) { delete q.shown; delete q.f; this.now = null; this.k++ }
    }
    if (low < Infinity) { if (this.house.n !== rows.length || this.phase === 'type' && low < this.row) this.house.refresh(low); else { this.house.refreshRow(this.row, low) } }
  }
  // big edits share stroke numbers between lines: there are only 247 to go round
  stroke(now: number) {
    if (!this.st || this.used >= this.each) { this.st = this.strokes.next(this.tint, now, this.house); this.used = 0 }
    this.used++
    return this.st
  }
  finish(now: number) {
    this.each = Infinity
    while (!this.done) this.update(1e3, now) }
}
// 255 stroke numbers, each a colour and a birth time for the shader. 1..8 are long-dry stains, the rest are reused in a ring.
export class Strokes {
  at: number
  v: THREE.Vector4[]
  paint: [r: number, g: number, b: number][]
  own: Record<number, Stroke>
  constructor(vecs: THREE.Vector4[], paint: [r: number, g: number, b: number][]) { this.v = vecs; this.at = 9; this.own = []; this.paint = paint; paint.forEach((c, i) => this.v[i + 1].set(...c, -1e6)) }
  next(tint: number, now: number, house: House) {
    const id = this.at; this.at = id === 255 ? 9 : id + 1
    const o = this.own[id]
    if (o) for (const r of o.house.rows) if (r.st === id) { r.st = o.tint + 1; o.stale = true }
    if (o?.stale && !o.house.gone) o.house.refresh(0)
    this.v[id].set(...this.paint[tint], now); this.own[id] = { house, tint }
    return id
  }
  reset() { this.own = []; this.at = 9 }
}
