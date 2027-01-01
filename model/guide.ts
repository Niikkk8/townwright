// Finding your way: folder names over the town, the path you are on, the folder list and the overview map. All four show the same folder.
import * as THREE from 'three'
import { HUES, uni } from './light.ts'
import type { Town } from './town.ts'
import type { Agent } from './life.ts'
import type { Folder, House, Visit } from './types.ts'
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, V = new THREE.Vector3(), W = new THREE.Vector3(), el = <K extends keyof HTMLElementTagNameMap>(t: K, c?: string, s?: string) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e }
const deep = HUES.map((h) => { const c = new THREE.Color(h).getHSL({} as THREE.HSL, THREE.SRGBColorSpace); return '#' + new THREE.Color().setHSL(c.h, Math.min(0.4, c.s * 0.7), 0.27, THREE.SRGBColorSpace).getHexString() })
const pale = HUES.map((h) => (l: number) => '#' + new THREE.Color(h).lerp(new THREE.Color('#fafafa'), l * 0.19).getHexString())
/** left, top, right, bottom, in pixels */
type Box = [x0: number, y0: number, x1: number, y1: number]
/** A folder's name over the town. */
interface Label { n: Folder; e: HTMLButtonElement; w: number; h: number; on: boolean; big?: number; see?: boolean; spot?: number; dim?: boolean }
/** What the names, the list and the map can ask for. */
export interface Act { map(): void; folder(n: Folder): void; visit(b: House, y: number): void }
/** What the town is looking at now. */
interface Now { who?: Agent | null; visit?: Visit | null; agents?: Agent[] }
export class Guide {
  open: Set<Folder>
  count!: number
  town: Town
  cam: THREE.PerspectiveCamera
  act: Act
  over: Folder | null
  here: Folder | null
  hot: number
  map: HTMLCanvasElement
  rows!: Map<Folder, { b: HTMLButtonElement; ul: HTMLUListElement; t: HTMLSpanElement }>
  text!: string | null
  names?: Label[]
  base!: HTMLCanvasElement
  k!: number
  file!: House | null
  from!: string | null
  last?: Now
  lit!: Folder | null
  constructor(town: Town, cam: THREE.PerspectiveCamera, act: Act) { this.town = town; this.cam = cam; this.act = act; this.over = null; this.here = null; this.open = new Set(); this.hot = 0; this.map = $<HTMLCanvasElement>('map'); this.map.onpointermove = (e) => this.hover(this.mapAt(e)?.n ?? null, 'map', this.mapAt(e)?.b); this.map.onpointerleave = () => this.hover(null); this.map.onclick = (e) => { const m = this.mapAt(e); if (m?.b) act.visit(m.b, m.b.high); else if (m) act.folder(m.n) } }
  homeOf(path: string) { let d = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''; const all = this.town.plan.all; while (d && !all.has(d)) d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''; return all.get(d) ?? this.town.plan.root } // a folder made just now has no ground yet: its nearest parent
  tally() { // after an edit: how many files each folder holds now, and how many folders have no ground yet
    const P = this.town.plan, sum = new Map<Folder, number>(), fresh = new Set<string>(); for (const b of this.town.houses.values()) { let d = b.path.includes('/') ? b.path.slice(0, b.path.lastIndexOf('/')) : ''; if (!P.all.has(d)) fresh.add(d); while (d && !P.all.has(d)) d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''; for (let n: Folder | null | undefined = P.all.get(d), k = 1; n; n = n.up) { if (n.depth || k) sum.set(n, (sum.get(n) ?? 0) + 1); k = 0 } }
    for (const [n, r] of this.rows) r.b.querySelector('.k')!.textContent = String(sum.get(n) ?? 0); return fresh.size
  }
  build() {
    const P = this.town.plan; this.over = this.here = null; this.open.clear(); this.text = null; if (P.nodes.length < 60) for (const n of P.nodes) if (n.depth < 2) this.open.add(n); this.open.add(P.root)
    $('names').replaceChildren(); this.names = P.nodes.map((n): Label => { const e = el('button', 'name d' + Math.min(3, n.depth || 1), n.name || this.town.name || 'top level'); e.tabIndex = -1; if (n.depth < 2 || n.hue !== n.up!.hue) { e.classList.add('own'); e.style.background = deep[n.hue] }; e.onclick = () => this.act.folder(n); e.onpointerenter = () => this.hover(n, 'name'); e.onpointerleave = () => this.hover(null); $('names').append(e); return { n, e, w: 0, h: 0, on: false } })
    for (const x of this.names) { x.w = x.e.offsetWidth; x.h = x.e.offsetHeight }
    $('tree').replaceChildren(); this.rows = new Map(); const add = (n: Folder, into: HTMLElement) => { const li = el('li'), b = el('button', 'row'), t = el('span', 'tw'), c = el('span', 'n', n.depth ? n.name : this.town.name || 'top level'), k = el('span', 'k', String(n.depth ? n.sum : n.files.length))
      if (n.depth === 1 || n.hue !== n.up?.hue) { const s = el('i'); s.style.background = HUES[n.hue]; b.append(t, s, c, k) } else b.append(t, c, k); b.style.paddingLeft = 6 + Math.max(0, n.depth - 1) * 14 + 'px'
      if (n.kids.length && n.depth) { t.onclick = (e) => { e.stopPropagation(); this.open.has(n) ? this.open.delete(n) : this.open.add(n); this.fold() }; t.classList.add('can') }
      b.onclick = () => { this.open.add(n); this.fold(); this.act.folder(n) }; b.onpointerenter = () => this.hover(n, 'tree'); b.onpointerleave = () => this.hover(null); li.append(b); into.append(li); const ul = el('ul'); this.rows.set(n, { b, ul, t }); if (n.depth) li.append(ul); for (const q of n.kids) add(q, n.depth ? ul : into) }
    add(P.root, $('tree')); this.fold(); this.draw()
  }
  fold() { for (const [n, r] of this.rows) { const o = this.open.has(n); r.ul.hidden = !o; if (n.kids.length && n.depth) { r.t.textContent = o ? '\u2212' : '+'; r.b.setAttribute('aria-expanded', String(o)) } } }
  draw() { // the plots and buildings of the overview map, redrawn only when a building comes or goes
    const P = this.town.plan, box = this.map.parentElement!.clientWidth - 16 || 236, k = Math.min(box / (P.w + 8), 190 / (P.d + 8)), dpr = 2, c = (this.base = document.createElement('canvas')); this.k = k; this.map.width = c.width = (P.w + 8) * k * dpr; this.map.height = c.height = (P.d + 8) * k * dpr; this.map.style.width = c.width / dpr + 'px'
    const g = c.getContext('2d'); g!.scale(k * dpr, k * dpr); g!.translate(P.w / 2 + 4, P.d / 2 + 4); this.count = this.town.houses.size
    for (const n of P.nodes) { g!.fillStyle = pale[n.hue](Math.min(5, Math.max(0, n.depth - 1))); g!.fillRect(n.x, n.z - n.d, n.w, n.d); g!.strokeStyle = deep[n.hue] + '88'; g!.lineWidth = 0.7 / k; g!.strokeRect(n.x, n.z - n.d, n.w, n.d) }
    g!.fillStyle = '#27323a55'; for (const b of this.town.houses.values()) g!.fillRect(b.lot.x, b.lot.z - b.d, b.w, Math.max(b.d, 1.2 / k))
  }
  at(x: number, z: number): [x: number, y: number] { const P = this.town.plan; return [(x + P.w / 2 + 4) * this.k * 2, (z + P.d / 2 + 4) * this.k * 2] }
  mapAt(e: MouseEvent): { n: Folder; b?: House } | null { const r = this.map.getBoundingClientRect(), P = this.town.plan, x = ((e.clientX - r.left) / r.width) * (P.w + 8) - P.w / 2 - 4, z = ((e.clientY - r.top) / r.height) * (P.d + 8) - P.d / 2 - 4, n = this.town.folderAt(x, z), m = 1 / this.k; if (!n) return null; for (const b of this.town.houses.values()) if (b.lot.dir === n.dir && x > b.lot.x - m && x < b.lot.x + b.w + m && z < b.lot.z + m && z > b.lot.z - b.d - m) return { n, b }; return { n } }
  hover(n: Folder | null, from?: string, b: House | null = null) { if (n && !n.depth) n = b ? n : null; if (n === this.over && b === this.file && from === this.from) return; this.over = n; this.file = b; this.from = n ? from! : null; if (n?.depth) uni.hot.value.set(n.x - 0.5, n.z - n.d - 0.5, n.x + n.w + 0.5, n.z + (n.depth === 1 ? 2.6 : 0.6)); this.tick(this.last ?? {}) }
  tick({ who, visit, agents }: Now) { // eight times a second
    this.last = { who, visit, agents }; const { town, cam } = this, P = town.plan; if (!P) return; let b = who?.job?.b ?? who?.house ?? visit?.b ?? null, n = b ? this.homeOf(b.path) : visit?.n ?? null
    if (!n) { cam.getWorldDirection(V); const y = cam.position.y - town.groundAt(cam.position.x, cam.position.z); n = y < 14 ? town.folderAt(cam.position.x, cam.position.z) : y < Math.max(P.w, P.d) * 0.4 ? town.folderOn(cam.position, V)?.n ?? null : null }
    if (this.count !== town.houses.size) this.draw()
    if (n !== this.here) { this.rows.get(this.here!)?.b.classList.remove('here'); this.here = n; const r = n && this.rows.get(n); if (r) { let o = false; for (let q = n!.up; q; q = q.up) if (!this.open.has(q)) { this.open.add(q); o = true } if (o) this.fold(); r.b.classList.add('here'); const T = $('tree'), y = r.b.offsetTop - T.offsetTop; if (y < T.scrollTop || y > T.scrollTop + T.clientHeight - 30) T.scrollTop = y - T.clientHeight / 2 } }
    if (this.lit !== this.over) { this.rows.get(this.lit!)?.b.classList.remove('lit'); this.rows.get(this.over!)?.b.classList.add('lit'); this.lit = this.over }
    const s = this.over ?? this.here, f = this.over ? this.file : b, key = (s?.dir ?? '') + '|' + (f?.path ?? ''); if (key !== this.text) { this.text = key; const c = $('crumbs'), line: Folder[] = []; for (let q = s; q; q = q.up) line.unshift(q); if (!line.length) line.push(P.root); c.replaceChildren(...line.flatMap((q, i) => { const e = el('button', '', q.depth ? q.name : town.name || 'top level'); e.onclick = () => (q.depth ? this.act.folder(q) : this.act.map()); return i ? [el('span', '', '/'), e] : [e] })); if (f) c.append(el('span', '', '/'), el('b', '', this.town.folderOf(f.path) ? f.name : f.path.slice(s?.dir ? s.dir.length + 1 : 0))) }
    const g = this.map.getContext('2d'); g!.setTransform(1, 0, 0, 1, 0, 0); g!.clearRect(0, 0, this.map.width, this.map.height); g!.drawImage(this.base, 0, 0); const k = this.k * 2, box = (q: Folder, c: string, w: number) => { const [x, y] = this.at(q.x, q.z - q.d); g!.strokeStyle = c; g!.lineWidth = w; g!.strokeRect(x, y, q.w * k, q.d * k) }; if (this.here?.depth) box(this.here, '#27323a', 3); if (this.over) box(this.over, '#27323a', 5)
    g!.fillStyle = '#17724a'; for (const h of town.houses.values()) if (h.changed) { const [x, y] = this.at(h.lot.x + h.w / 2, h.lot.z - h.d / 2); g!.fillRect(x - 5, y - 5, 10, 10) }
    g!.fillStyle = '#10181e'; for (const a of agents ?? []) { const [x, y] = this.at(a.p.x, a.p.z); g!.beginPath(); g!.arc(x, y, 6, 0, 7); g!.fill(); g!.strokeStyle = '#fff'; g!.lineWidth = 2; g!.stroke() }
    cam.getWorldDirection(W); const [x, y] = this.at(cam.position.x, cam.position.z), a = Math.atan2(W.z, W.x), X = Math.max(10, Math.min(this.map.width - 10, x)), Y = Math.max(10, Math.min(this.map.height - 10, y)); g!.fillStyle = '#10181e66'; g!.beginPath(); g!.moveTo(X, Y); g!.arc(X, Y, 34, a - 0.45, a + 0.45); g!.fill()
  }
  frame(dt: number) { // names float over the front edge of their folder, big folders first, never on top of each other
    const { cam, town } = this, high = cam.position.y - town.groundAt(cam.position.x, cam.position.z), show = high > 19, w = innerWidth - this.room(), h = innerHeight, used: Box[] = [], want = this.over && (this.from !== 'town' || show) ? 1 : 0; this.hot += (want - this.hot) * (1 - Math.exp(-dt * 9)); uni.hotK.value = this.hot
    for (const c of ['head', 'crew', 'dock', 'changes', 'when']) { const r = $(c).getBoundingClientRect(); if (r.width) used.push([r.left, r.top, r.right, r.bottom]) }
    const f = h / (2 * Math.tan((cam.fov * Math.PI) / 360)), list = this.names ?? [], at = (x: number, y: number, z: number) => { V.set(x, y, z).project(cam); return V.z < 1 ? [((V.x + 1) / 2) * innerWidth, ((1 - V.y) / 2) * h] : null }
    for (const x of list) { const n = x.n, d = V.set(n.x + n.w / 2, n.y, n.z).distanceTo(cam.position); x.big = (n.w * f) / d; x.see = show && (n.depth < 2 || x.big > x.w * 0.8 || (n.hue !== n.up!.hue && x.big > 24)) && !(n.sign && (n.sign.h * f) / d > 26 && n.depth > 1) }
    const own = (x: Label) => (this.over && (x.n === this.over || x.n.up === this.over) ? 1 : 0), top = (x: Label) => (x.n.depth < 2 ? 0 : x.n.hue !== x.n.up!.hue ? 1 : x.n.depth), clear = (r: Box) => r[0] > 4 && r[2] < w - 4 && r[1] > 4 && r[3] < h - 4 && !used.some((u) => r[0] < u[2] + 3 && r[2] > u[0] - 3 && r[1] < u[3] + 2 && r[3] > u[1] - 2)
    for (const x of [...list].sort((a, b) => own(b) - own(a) || top(a) - top(b) || b.big! - a.big!)) {
      const n = x.n; let on = false; if (x.see) for (const i of x.spot && x.spot < 5 ? [x.spot, ...ALL] : ALL) { // along the front edge, then along the back edge
        if (i > 7 && n.depth > 1) break; const back = i > 4, p = at(back ? n.x + n.w * [0.5, 0, 1, 0.5, 0.5, 0.5][i - 5] : n.x + 0.7 + n.w * 0.19 * i, n.y - (back ? 0 : 1.6), back ? n.z - n.d : n.z); if (!p) continue; if (n.depth > 2 && i > 3) break; const X = p[0] - (i === 5 || i > 7 ? x.w / 2 : i === 7 ? x.w : 0), Y = back ? p[1] - x.h * (i > 7 ? i - 6 : 1) : p[1] - x.h + (n.depth < 2 ? 14 : 5), r: Box = [X, Y, X + x.w, Y + x.h]; if (clear(r)) { used.push(r); x.spot = i; x.e.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px)`; on = true; break } }
      if (on !== x.on) { x.on = on; if (!on) x.spot = 0; x.e.classList.toggle('on', on) } const dim = !!this.over && on && !inside(n, this.over); if (dim !== x.dim) { x.dim = dim; x.e.classList.toggle('dim', dim) } }
  }
  room() { return innerWidth > 900 && !document.body.classList.contains('noside') && document.body.dataset.mode !== 'follow' ? 276 : 0 }
}
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const inside = (n: Folder, o: Folder) => { for (let q: Folder | null = n; q; q = q.up) if (q === o) return true; for (let q: Folder | null = o; q; q = q.up) if (q === n) return true; return false }
