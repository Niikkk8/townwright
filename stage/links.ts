// Who imports whom: faint arcs from each file to the ones that use it, and the roads the traffic runs on.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { STYLE, run, seg } from './ink.ts'
import type { World } from './world.ts'
import type { Arc, Building, District, Point, Road, Seg, Trunk } from './types.ts'
import type { Letters } from './letters.ts'
import type { Ink } from './ink.ts'

// relative paths, and the usual aliases for the source root (@/x, ~/x)
const PY = /^[ \t]*(?:from[ \t]+(\.*[\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)|import[ \t]+([\w., \t]+))/gm
const IMPORT = /(?:\bfrom\s*|\brequire\(\s*|\bimport\(\s*|^\s*import\s+)['"]([^'"\n]+)['"]/gm
const ENDS = ['', '.d.ts', '.mts', '.cts', '.vue', '.svelte', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.cjs', '/index.js', '/index.mjs', '/index.ts', '/index.tsx']

const join = (from: string, rel: string) => {
  const out = from.split('/').slice(0, -1)
  for (const part of rel.split('/')) if (part === '..') out.pop(); else if (part !== '.') out.push(part)
  return out.join('/')
}
// an alias points at the source root of whichever package the file is in: try each folder above it
const alias = (from: string, rest: string) => {
  const parts = from.split('/').slice(0, -1), out: string[] = []
  for (let i = parts.length; i >= 0; i--) { const at = parts.slice(0, i).join('/'); out.push((at ? at + '/' : '') + rest, (at ? at + '/' : '') + 'src/' + rest) }
  return out
}
// 'from a.b import c' in Python: from the folder of the file up, whichever has it
function python(f: Pick<Building, 'path' | 'lines'>, files: Files, hit: (path: string) => void) {
  const at = f.path.split('/').slice(0, -1), find = (base: string) => [base + '.py', base + '/__init__.py'].find((p) => files.has(p))
  for (const m of f.lines.join('\n').matchAll(PY)) {
    const dots = /^\.*/.exec(m[1] ?? '')![0].length
    for (const mod of m[3] ? m[3].split(',').map((s: string) => s.trim().split(/\s/)[0]) : [m[1].slice(dots)]) {
      const parts = mod.split('.').filter(Boolean), names = m[2] ? m[2].replace(/[()\\]|#.*$/gm, ' ').split(',').map((s: string) => s.trim().split(/\s/)[0]).filter((s) => /^\w+$/.test(s)) : []
      const roots = dots ? [at.slice(0, at.length - dots + 1)] : at.map((_, i: number) => at.slice(0, at.length - i)).concat([[]] as string[][])
      for (const r of roots) {
        const base = [...r, ...parts].join('/'), subs = names.map((n) => find((base ? base + '/' : '') + n)).filter(Boolean), own = base && find(base)
        if (subs.length || own) { for (const s of subs) hit(s!); if (own && subs.length < names.length + (names.length ? 0 : 1)) hit(own); break }
      }
    }
  }
}
type Files = Map<string, Pick<Building, 'path' | 'lines'>>
/** The part of "exports" in a package.json that is read here: a path, or paths by entry or condition, as deep as they like. */
type Exports = string | { [key: string]: Exports }
interface Manifest { name?: string; exports?: Exports; module?: string; main?: string }
type Package = [dir: string, its: Manifest]
// packages of this repo that import each other by name (@shop/api): name -> [folder, its package.json]
function packages(files: Files) {
  const all = new Map<string, Package>()
  for (const f of files.values()) if (/(^|\/)package\.json$/.test(f.path)) try { const p = JSON.parse(f.lines.join('\n')) as Manifest; if (typeof p.name === 'string' && p.name) all.set(p.name, [f.path.slice(0, -'package.json'.length), p]) } catch {}
  return all
}
const first = (v: Exports | null | undefined): string | null => (typeof v === 'string' ? v : v && typeof v === 'object' ? first(v.source ?? v.import ?? v.default ?? v.require ?? Object.values(v)[0]) : null)
// what a package's front door is built to (dist/src/index.js) is not in the repo: look for the source it comes from
function inside([dir, p]: Package, rest: string) {
  const x = p.exports, to = rest ? first((x as Record<string, Exports> | undefined)?.['./' + rest]) : first(typeof x === 'object' && x && '.' in x ? x['.'] : typeof x === 'string' ? x : null) ?? p.module ?? p.main
  const out: string[] = []
  if (to) { const t = String(to).replace(/^\.\//, ''), bare = t.replace(/^(dist|build|lib|out)\//, ''); for (const q of [t, bare, 'src/' + bare]) out.push(dir + q) }
  for (const q of rest ? [rest, 'src/' + rest] : ['src/index', 'index']) out.push(dir + q)
  return out
}
export function graph(files: Files) {
  const named = packages(files)
  const users = new Map<string, Set<string>>() // path -> set of paths that import it
  for (const f of files.values()) {
    const note = (hit: string | null | undefined) => { if (hit && hit !== f.path) (users.get(hit) ?? users.set(hit, new Set()).get(hit))!.add(f.path) }
    if (f.path.endsWith('.py')) { python(f, files, note); continue }
    if (!/\.([cm]?[jt]sx?|vue|svelte|astro|css|scss)$/.test(f.path)) continue // an example in a README imports nothing
    for (const m of f.lines.join('\n').matchAll(IMPORT)) {
      const s = m[1], parts = s.split('/'), name = s[0] === '@' ? parts.slice(0, 2).join('/') : parts[0]
      const bases = /^\.{1,2}(\/|$)/.test(s) ? [join(f.path, s)] : /^[@~]\//.test(s) ? alias(f.path, s.slice(2)) : named.has(name) ? inside(named.get(name)!, s.slice(name.length + 1)) : []
      let hit: string | null | undefined = null
      for (const base of bases) if ((hit = ENDS.map((e) => base + e).find((p) => files.has(p)) ?? (/\.[cm]?jsx?$/.test(base) ? ENDS.map((e) => base.replace(/\.[cm]?jsx?$/, '') + e).find((p) => files.has(p)) : null))) break // './x.js' is how TypeScript writes x.ts
      note(hit)
    }
  }
  return users
}

export class Links {
  scene: THREE.Scene
  ink: Ink
  letters: Letters
  lines: THREE.LineSegments | null
  users: Map<string, Set<string>>
  curves: (Arc | Road)[]
  trunks: Trunk[]
  material?: THREE.LineBasicMaterial
  had?: number
  slot?: number
  constructor(scene: THREE.Scene, ink: Ink | null = null, letters: Letters | null = null) { this.scene = scene; this.ink = ink!; this.letters = letters!; this.lines = null; this.users = new Map(); this.curves = []; this.trunks = [] }
  update(world: World) {
    if (world.imports) return
    this.users = world.imports = graph(world.files)
    if (LOOK.draft) return this.roads(world)
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose() }
    const p: number[] = [], c: number[] = [], curves: Arc[] = []
    for (const [used, by] of this.users) {
      const a = world.files.get(used), tint = new THREE.Color(a!.accent)
      for (const u of by) {
        const b = world.files.get(u)
        const from = new THREE.Vector3(a!.pos.x, 0.12, a!.pos.z + 0.7), to = new THREE.Vector3(b!.pos.x, 0.12, b!.pos.z + 0.7), far = from.distanceTo(to)
        const mid = from.clone().lerp(to, 0.5); mid.y = Math.min(9, 0.8 + far * 0.2)
        const curve = new THREE.QuadraticBezierCurve3(from, mid, to)
        curves.push({ curve, long: far + 2, colour: tint })
        const pts = curve.getPoints(14)
        for (let i = 0; i < 14; i++) { p.push(...pts[i].toArray(), ...pts[i + 1].toArray()); c.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b) }
      }
    }
    this.curves = curves
    this.material ??= new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3)), this.material)
    this.lines.frustumCulled = false
    this.scene.add(this.lines)
  }

  // In the drawing an import is a road: out of the front door, along the lane, through the folder's gate, down the trunk road
  // between the plates, and in at the other gate. Each runs from the file that is used to the file that uses it.
  roads(world: World) {
    const Y = 0.014, lanes = new Map<string, number[][]>(), pairs = new Map<string, Trunk>(), curves: Road[] = []
    const lane = (p: Point, q: Point) => { // straight pieces that lie on each other are drawn once
      const flat = Math.abs(p[1] - q[1]) < 0.01, key = (flat ? 'z' : 'x') + (flat ? p[1] : p[0]).toFixed(2), a = flat ? p[0] : p[1], b = flat ? q[0] : q[1]
      if (Math.abs(a - b) > 0.01) (lanes.get(key) ?? lanes.set(key, []).get(key))!.push([Math.min(a, b), Math.max(a, b)])
    }
    const step = LANE.column, out = (f: Building) => { // door to gate, inside the plate
      const { d, last } = f.cell!, z = f.pos.z + LANE.front, end = d.z + d.d
      const pts = [[f.pos.x, f.pos.z + 0.1], [f.pos.x, z]]
      if (!last) pts.push([f.pos.x + step, z], [f.pos.x + step, end - LANE.gate])
      pts.push([d.gate, end - LANE.gate], [d.gate, end])
      return pts
    }
    const pairOf = (a: District, b: District) => { // gate to gate, along the streets
      const key = a.folder + '\n' + b.folder
      let t = pairs.get(key)
      if (t) return t
      const side = (((pairs.size * 5) % 7) / 6 - 0.5) * 1.5, pts = [[a.gate, a.z + a.d]]
      let s = a.shelf, x = a.gate
      pts.push([x, world.shelves[s].street + side])
      while (s !== b.shelf) {
        const through = s < b.shelf ? s + 1 : s, next = s < b.shelf ? s + 1 : s - 1, gap = world.shelves[through].gaps.reduce((m, g) => (Math.abs(g - x) + Math.abs(g - b.gate) < Math.abs(m - x) + Math.abs(m - b.gate) ? g : m)) + side * 0.6
        pts.push([gap, world.shelves[s].street + side], [gap, world.shelves[next].street + side]); s = next; x = gap
      }
      pts.push([b.gate, world.shelves[s].street + side], [b.gate, b.z + b.d])
      pairs.set(key, (t = { a: a.folder, b: b.folder, from: a, to: b, count: 0, points: pts }))
      return t
    }
    for (const [used, by] of this.users) for (const u of by) {
      const a = world.files.get(used), b = world.files.get(u)
      if (!a?.cell || !b?.cell) continue
      let pts: Point[]
      if (a.cell.d === b.cell.d) {
        const za = a.pos.z + LANE.front, zb = b.pos.z + LANE.front, x = a.pos.x + (b.pos.x >= a.pos.x ? step : -step)
        pts = [[a.pos.x, a.pos.z + 0.1], [a.pos.x, za], ...(a.cell.row === b.cell.row ? [] : [[x, za], [x, zb]]), [b.pos.x, zb], [b.pos.x, b.pos.z + 0.1]]
        for (let i = 1; i < pts.length; i++) lane(pts[i - 1], pts[i])
      } else {
        const t = pairOf(a.cell.d, b.cell.d), p = out(a), q = out(b).reverse()
        t.count++
        for (const l of [p, q]) for (let i = 1; i < l.length; i++) lane(l[i - 1], l[i])
        pts = [...p, ...t.points.slice(1, -1), ...q]
      }
      curves.push(road(pts, a, b, Y))
    }
    this.curves = curves; this.trunks = [...pairs.values()].sort((p, q) => q.count - p.count)
    const segs: Seg[] = []
    for (const [key, list] of lanes) {
      const at = +key.slice(1), flat = key[0] === 'z'
      list.sort((p, q) => p[0] - q[0])
      for (let i = 0; i < list.length; i++) { let [a, b] = list[i]; while (i + 1 < list.length && list[i + 1][0] <= b + 0.01) b = Math.max(b, list[++i][1]); segs.push(seg(flat ? [a, Y, at] : [at, Y, a], flat ? [b, Y, at] : [at, Y, b], { px: 1.2, style: STYLE.centre, colour: LOOK.line3, from: 0.5, to: 0.8 })) }
    }
    const taken: { l: number; r: number; z: number }[] = []
    for (let i = 0; i < Math.max(this.trunks.length, this.had ?? 0); i++) this.letters.drop('trunk ' + i)
    this.had = this.trunks.length
    this.trunks.forEach((t, i) => {
      const wide = Math.min(1.1, 0.2 + t.count * 0.07), pts = rounded(t.points), late = { from: 0.55, to: 1 }
      for (const s of [-1, 1]) segs.push(...run(beside(pts, (s * wide) / 2).map(([x, z]) => [x, Y, z]), { px: 1.2, colour: LOOK.line3, ...late }))
      segs.push(...run(pts.map(([x, z]) => [x, Y, z]), { px: 1.2, colour: LOOK.line2, style: STYLE.flow, ...late }))
      // how many imports it carries, lettered on its longest straight, if there is room
      const text = `${t.a || world.name}/ → ${t.b || world.name}/ · ${t.count} IMPORT${t.count > 1 ? 'S' : ''}`, size = 0.86, w = this.letters.width(text, size) + 0.8
      let best: { x: number; z: number; long: number } | null = null
      for (let k = 1; k < t.points.length; k++) { const [p, q] = [t.points[k - 1], t.points[k]]; if (Math.abs(p[1] - q[1]) > 0.01) continue; const l = Math.min(p[0], q[0]) + 0.6, r = Math.max(p[0], q[0]) - 0.6
        for (let x = l; x + w <= r; x += 0.8) if (!taken.some((o) => Math.abs(o.z - p[1]) < 0.9 && x < o.r && x + w > o.l)) { if (!best || r - l > best.long) best = { x, z: p[1], long: r - l }; break } }
      if (best && taken.length < 14) { taken.push({ l: best.x, r: best.x + w, z: best.z }); this.letters.put('trunk ' + i, this.slot ?? 0, text, { at: [best.x, Y, best.z - wide / 2 - 0.16], size, mode: 'ground', colour: LOOK.line2, vanish: 7.5, weight: 1, order: [0.7, 1] }) }
    })
    this.ink.set('roads', this.slot ?? 0, segs)
  }
}
// where the lanes are: in front of each row, between columns, and just inside the gate
export const LANE = { front: 2.6, column: 2.75, gate: 1.6 }
const TURN = 0.8
function rounded(pts: Point[]) { // corners taken at a small radius
  const clean = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.02), out = [clean[0]]
  for (let i = 1; i < clean.length - 1; i++) {
    const [a, b, c] = [clean[i - 1], clean[i], clean[i + 1]], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), r = Math.min(TURN, lu / 2, lv / 2)
    const p = [b[0] + (u[0] / lu) * r, b[1] + (u[1] / lu) * r], q = [b[0] + (v[0] / lv) * r, b[1] + (v[1] / lv) * r]
    for (let k = 0; k <= 4; k++) { const t = k / 4, s = 1 - t; out.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]) }
  }
  out.push(clean.at(-1)!)
  return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.001)
}
const beside = (pts: Point[], off: number) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off] })
// a road that things can travel: at(u) is a place, heading(u) the way it faces there (as rotation about y), u from 0 to 1
function road(raw: Point[], from: Building, to: Building, y: number): Road {
  const pts = rounded(raw), sum = [0]
  for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const long = sum.at(-1)!, find = (u: number): [number, number] => { const d = Math.max(0, Math.min(1, u)) * long; let lo = 1, hi = pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < d) lo = m + 1; else hi = m } return [lo, (d - sum[lo - 1]) / (sum[lo] - sum[lo - 1] || 1)] }
  return {
    from, to, long, same: from.folder === to.folder,
    at(u: number, target = new THREE.Vector3()) { const [i, k] = find(u), a = pts[i - 1], b = pts[i]; return target.set(a[0] + (b[0] - a[0]) * k, y, a[1] + (b[1] - a[1]) * k) },
    heading(u: number) { const [i] = find(u); return Math.atan2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) },
  }
}
