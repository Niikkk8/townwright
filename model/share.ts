// The three things made to be passed on: the town growing in the order its files arrived, what this session changed, and a picture or film of either.
import type * as THREE from 'three'
import { NAME } from '../brand.ts'
import type { Cam } from './cam.ts'
import type { Town } from './town.ts'
import type { Growth, House } from './types.ts'
import type { Hunk } from '../types/protocol.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, DAY = 864e5
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e }
const n = (v: number) => v.toLocaleString('en'), of = (v: number, w: string) => `${n(v)} ${w}${v === 1 ? '' : 's'}`
const date = (t: number) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); const c = 1.1; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2 }
const RISE = 1.1, HOLD = 3

/** What the session did to one file. */
interface Change { add: number; del: number; who: Set<string>; gone?: boolean }
/** A video being made. */
interface Film { c: HTMLCanvasElement; rec: MediaRecorder; cancel: boolean }
/** What this needs from the page. */
export interface Stage {
  town: Town
  born: Map<string, number> // seconds
  eye: Cam
  canvas: HTMLCanvasElement
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  cam: THREE.PerspectiveCamera
  draw(): void
  size(): void
  visit(path: string): void
}
export interface Share extends Stage {}
export class Share {
  changes: Map<string, Change>
  grow: Growth | null
  film: Film | null
  stale: boolean
  was?: number
  bare!: boolean
  quiet!: ReturnType<typeof setTimeout>
  constructor({ town, born, eye, canvas, renderer, scene, cam, draw, size, visit }: Stage) {
    Object.assign(this, { town, born, eye, canvas, renderer, scene, cam, draw, size, visit })
    this.changes = new Map(); this.grow = null; this.film = null; this.stale = true
  }
  reset() { this.stop(); this.changes.clear(); this.stale = true }

  // ---- what this session changed
  edit(path: string, hunks: Hunk[], who: string) {
    const c = this.changes.get(path) ?? { add: 0, del: 0, who: new Set() }
    for (const h of hunks) { c.add += h.add.length; c.del += h.del }
    c.who.add(who); c.gone = false; this.changes.delete(path); this.changes.set(path, c); this.stale = true
  }
  gone(path: string) { const c = this.changes.get(path); if (c) { c.gone = true; this.stale = true } }
  total() { let add = 0, del = 0; const who = new Set<string>(); for (const c of this.changes.values()) { add += c.add; del += c.del; for (const w of c.who) who.add(w) } return { files: this.changes.size, add, del, who: [...who] } }
  list() {
    if (!this.stale) return
    this.stale = false
    const box = $('changes'), t = this.total(); box.hidden = !t.files; if (box.hidden) return
    $('changed').replaceChildren(el('b', of(t.files, 'file') + ' changed'), el('em', `+${n(t.add)}`), el('i', `\u2212${n(t.del)}`))
    $('changelist').replaceChildren(...[...this.changes].reverse().slice(0, 40).map(([path, c]) => {
      const b = el('button'); b.title = `${path}: ${[...c.who].join(', ')}`
      b.append(el('span', path.split('/').pop()), el('small', c.gone ? 'deleted' : [...c.who].join(', ')), el('em', `+${n(c.add)}`), el('i', `\u2212${n(c.del)}`))
      b.onclick = () => this.visit(path)
      return b
    }))
  }

  // ---- the town growing, oldest file first
  start(film = false) {
    this.stop()
    const born = (b: House) => this.born.get(b.path) ?? Infinity
    const list = [...this.town.houses.values()].sort((a, b) => born(a) - born(b) || (a.path < b.path ? -1 : 1))
    if (!list.length) return
    const long = Math.min(20, 9 + list.length / 30)
    for (const b of list) { b.rise = 0; this.town.shape(b) }
    this.grow = { list, t: -0.8, long, i: 0, up: new Set(), lines: 0, date: null }
    this.eye.set('map'); this.eye.visit = null; this.eye.cut = true; this.was = this.eye.zoom; this.eye.zoom = 1
    this.bare = document.body.classList.contains('noside'); document.body.classList.add('growing', 'noside', 'in'); this.size()
    $('grow').textContent = 'Stop'
    if (film) this.record()
    this.caption()
  }
  stop(keep = false) {
    const g = this.grow
    if (this.film && !keep) this.film.cancel = true
    if (this.film && this.film.rec.state !== 'inactive') this.film.rec.stop()
    if (!g) return
    this.grow = null
    for (const b of g.list) if (b.rise !== undefined) { b.rise = undefined; if (this.town.houses.get(b.path) === b) this.town.shape(b) }
    this.town.lit = true; this.eye.zoom = this.was ?? 1
    document.body.classList.remove('growing'); document.body.classList.toggle('noside', this.bare); this.size()
    $('grow').textContent = 'Grow'; $('when').hidden = true
  }
  update(dt: number) {
    const g = this.grow; if (!g) return
    g.t += dt
    const gap = g.long / g.list.length
    while (g.i < g.list.length && g.i * gap <= g.t) { const b = g.list[g.i++]; g.up.add(b); g.lines += b.rows.length; g.date = this.born.get(b.path) ?? g.date }
    for (const b of g.up) {
      if (this.town.houses.get(b.path) !== b) { g.up.delete(b); continue } // deleted while the town was growing
      const k = (g.t - g.list.indexOf(b) * gap) / RISE
      b.rise = k >= 1 ? undefined : Math.max(0.001, ease(k))
      this.town.shape(b); if (k >= 1) g.up.delete(b)
    }
    this.town.lit = true
    this.eye.zoom = 1 - 0.1 * Math.min(1, Math.max(0, g.t / g.long))
    this.caption()
    if (g.t > g.long + RISE + HOLD) this.stop(true)
  }
  caption() {
    const g = this.grow, box = $('when'); box.hidden = false
    box.children[0].textContent = g!.date ? date(g!.date) : this.town.name!
    box.children[1].textContent = `${of(g!.i, 'file')}, ${of(g!.lines, 'line')}`
  }

  // ---- pictures
  facts() {
    const all = [...this.town.houses.values()], lines = all.reduce((s, b) => s + b.rows.length, 0), t = this.total()
    const dates = all.map((b) => this.born.get(b.path)).filter(Boolean) as number[], first = dates.length ? Math.min(...dates) : null
    const big = all.reduce<House | null>((m, b) => (b.rows.length > (m?.rows.length ?? -1) ? b : m), null)
    return {
      head: this.town.name,
      line: [of(all.length, 'file'), of(lines, 'line'), first && Date.now() - first * 1000 > DAY ? `started ${date(first)}` : null].filter(Boolean).join('  \u00b7  '),
      note: t.files ? `This session: ${t.who.join(', ')} wrote ${of(t.add, 'line')} in ${of(t.files, 'file')}` : big ? `Tallest building: ${big.name}, ${of(big.rows.length, 'line')}` : '',
    }
  }
  // the view, cut to shape, with a band of facts under it
  compose(c: HTMLCanvasElement, head: string, line: string, note: string) {
    const g = c.getContext('2d'), W = c.width, H = c.height, u = W / 1600, band = Math.round(132 * u), src = this.canvas, h = H - band
    const k = Math.max(W / src.width, h / src.height), sw = W / k, sh = h / k
    g!.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, h)
    g!.fillStyle = '#1b2229'; g!.fillRect(0, h, W, band); g!.textBaseline = 'alphabetic'
    const font = (w: number, s: number) => { g!.font = `${w} ${Math.round(s * u)}px "Familjen Grotesk", sans-serif` }
    font(700, 26); g!.textAlign = 'right'; g!.fillStyle = '#5fe0a0'; g!.fillText(NAME, W - 36 * u, h + 56 * u); const brand = g!.measureText(NAME).width
    g!.textAlign = 'left'; font(700, 52); g!.fillStyle = '#fff'; g!.fillText(head, 36 * u, h + 66 * u, W - brand - 120 * u)
    font(400, 26); g!.fillStyle = '#c7d0d7'; g!.fillText(line, 36 * u, h + 108 * u, W * 0.52)
    g!.textAlign = 'right'; g!.fillText(note, W - 36 * u, h + 108 * u, W * 0.42)
    return c
  }
  postcard() {
    const c = el('canvas'); c.width = 1600; c.height = 1000
    const f = this.facts()
    // the whole town is framed again without the side panel; a view you chose yourself is kept as it is
    const whole = this.eye.mode === 'map' && !this.eye.visit && !this.grow, was = this.eye.zoom, bare = document.body.classList.contains('noside')
    const frame = () => { this.size(); this.eye.cut = true; this.eye.update(0) }
    if (whole) { document.body.classList.add('noside'); this.eye.zoom = Math.min(was, 0.86); frame() }
    this.draw() // the drawing buffer is only readable straight after drawing
    this.compose(c, f.head!, f.line, f.note).toBlob((b) => this.save(b, `${f.head}-town.png`), 'image/png')
    if (whole) { document.body.classList.toggle('noside', bare); this.eye.zoom = was; frame() }
    return c
  }
  record() {
    const c = el('canvas'); c.width = 1280; c.height = 800
    const type = ['video/mp4;codecs=avc1.4d0028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t))
    if (!type || !c.captureStream) return this.say('This browser cannot save video. Chrome and Edge can.')
    this.compose(c, this.town.name!, '', '')
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 9e6 }), parts: Blob[] = [], film = (this.film = { c, rec, cancel: false })
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    rec.onstop = () => { if (this.film === film) this.film = null; if (!film.cancel && parts.length) this.save(new Blob(parts, { type }), `${this.town.name}-grows.${type.includes('mp4') ? 'mp4' : 'webm'}`) }
    rec.start(1000)
  }
  // call straight after each drawn frame
  drawn() {
    if (!this.film || !this.grow) return
    const f = this.facts(), g = this.grow
    this.compose(this.film.c, this.town.name!, `${of(g.i, 'file')}  \u00b7  ${of(g.lines, 'line')}`, g.i >= g.list.length ? f.note : g.date ? date(g.date) : '')
  }
  save(blob: Blob | null, name: string) {
    if (!blob) return this.say('Could not make the file.')
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[^\w.-]+/g, '-'); document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    this.say(`Saved ${a.download}. Look at it before you send it: names, and up close the code, are in the picture.`)
  }
  say(text: string) { const e = $('note'); e.textContent = text; e.hidden = false; clearTimeout(this.quiet); this.quiet = setTimeout(() => (e.hidden = true), 7000) }
}
