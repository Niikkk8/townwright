// The town as numbers, no three.js. Every top folder is an island. A folder inside it is a raised plot, one step up per level. Files are buildings.
// Alphabetical everywhere, left to right and front to back: files first, sub-folders behind them.
import { hash } from '../web/plan.ts'
import type { Bridge, Folder, Frame, Lot, Node, Plot, Road, Row, Shape, Shelf, Sign, Settled, Stack, StackRow, Stair, Terrace, TownPlan, Wing } from './types.ts'
export { hash }
export const CELL = 0.05, LH = 0.1, COLS = 110, RISE = 2, ROAD = 8.2, BACK = 0.95, PLINTH = 1.55, CORNICE = 0.42
const starts = (rows: Row[], i: number) => i > 0 && !rows[i - 1].s.trim() && /^[^\s})\]]/.test(rows[i].s)
// A file becomes wings of 40 to 80 lines, cut where the code itself has a gap.
export function wingsOf(rows: Row[], seed: string) {
  const out: Wing[] = []; let from = 0
  while (from < rows.length) {
    const want = 40 + hash(seed + from) * 34; let to = Math.min(rows.length, from + 84)
    if (rows.length - from > 84) { let best = 1e9; for (let i = from + 26; i < from + 84; i++) if (starts(rows, i) && Math.abs(i - from - want) < best) { best = Math.abs(i - from - want); to = i } }
    out.push({ rows: rows.slice(from, to) }); from = to
  }
  return out.length ? out : [{ rows: [] }]
}
// Storeys: one per top level block.
export function storeys(rows: Row[]) {
  const out: [from: number, to: number][] = []; let a = 0
  for (let i = 1; i <= rows.length; i++) if (i === rows.length || (starts(rows, i) && i - a >= 4)) { out.push([a, i]); a = i }
  return out
}
export const wide = (rows: Row[]) => Math.max(26, ...rows.map((r) => Math.min(COLS, r.s.length) + 3)) * CELL
export function frame(b: Frame) { // columns and tiers of a building. The first lines are at the top.
  const n = b.wings.length, c = b.slim || n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4, T = Math.ceil(n / c), top = n - (T - 1) * c, tiers: Wing[][] = []
  for (let t = 0, i = 0; t < T; t++) { const k = t ? c : top; tiers.unshift(b.wings.slice(i, i + k)); i += k }
  const cw = Array.from({ length: c }, (_, k) => Math.max(...tiers.map((t) => (t[k] ? wide(t[k].rows) : 0))) + 0.4)
  b.tiers = tiers; b.cw = cw; b.w = cw.reduce((s, x) => s + x, 0); b.d = 3.3 + (T - 1) * BACK
  b.tall = PLINTH + tiers.reduce((s, t) => s + Math.max(...t.map((w) => w.rows.length)) * LH + CORNICE, 0)
}
const up = (d: string) => (d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''), low = (s: string) => s.toLowerCase(), by = <T>(f: (x: T) => string) => (a: T, b: T) => (low(f(a)) < low(f(b)) ? -1 : low(f(a)) > low(f(b)) ? 1 : f(a) < f(b) ? -1 : 1)
const G = 1.6, SPARE = { w: 6.2, d: 4 }, WATER = 11, LANE = 4.4
export function tree(paths: string[]) { // every folder on the way down is a node; a chain of folders that hold only one folder is one node
  const all = new Map<string, Node>(), node = (dir: string) => { let n = all.get(dir); if (!n) { all.set(dir, (n = { dir, kids: [], files: [] } as unknown as Node)); if (dir) node(up(dir)).kids.push(n) } return n }
  node(''); for (const p of paths) node(up(p)).files.push(p)
  const tidy = (n: Node, depth: number, parent: Node | null): Node => {
    let at = n; const names = [n.dir.split('/').pop()]; while (n.dir && !at.files.length && at.kids.length === 1) { all.set(at.dir, null!); at = at.kids[0]; names.push(at.dir.split('/').pop()) }
    Object.assign(at, { name: names.join('/'), depth, up: parent, head: n.dir }); at.files.sort(by((x) => x)); at.kids = at.kids.map((k) => tidy(k, depth + 1, at)).sort(by((k) => k.name)); at.sum = at.files.length + at.kids.reduce((s, k) => s + k.sum, 0); return at
  }
  const root = tidy(all.get('')!, 0, null), walk = (n: Node) => { for (let d = n.dir; d; d = up(d)) { if (!all.get(d)) all.set(d, n); if (d === n.head) break } n.kids.forEach(walk) }; walk(root); return { root, all }
}
const signOf = (n: Folder): Sign => ({ n, text: n.name, x: n.x + 0.7, y: n.y, z: n.z, w: n.w - 4.6 - 1.4 * Math.min(1, n.w / 26), pool: n.pool }), slabOf = (n: Folder): Terrace => ({ x: n.x, w: n.w, y: n.y, z1: n.z, z0: n.z - n.d, bottom: n.depth > 1 ? n.y - RISE - 0.1 : -3, dir: n.dir, depth: n.depth, n })
export function plan(files: { path: string; b: Frame }[]) { // [{ path, b }] where b has w, d, tall
  const of = new Map(files.map((f) => [f.path, f.b])), { root, all } = tree(files.map((f) => f.path)), gap = (n: Node) => (n === root ? WATER : 3.2), lane = (n: Node) => (n === root ? WATER + 3 : LANE)
  const row = (items: Plot[], W: number, g: number) => { const out: Shelf[] = []; let r: Shelf | null = null; for (const x of items) { if (!r || r.w + g + x.w > W + 0.01) out.push((r = { items: [], w: -g, d: 0 })); r.items.push(x); r.w += x.w + g; r.d = Math.max(r.d, x.d) } return out }
  const size = (rows: { d: number }[], l: number) => rows.reduce((s, r) => s + r.d + l, 0)
  // Every folder offers a few shapes, narrow and deep to wide and shallow. Its parent picks the ones that sit best side by side, in order.
  const shelves = (n: Node, W: number, D: number) => {
    const g = gap(n), l = lane(n), rows: StackRow[] = []; let r: StackRow | null = null, c: Stack | null = null
    for (const k of n.kids) {
      const under = c && k.shapes.filter((o) => o.w <= c!.w + 0.01 && c!.d + l + o.d <= D).at(-1); if (under) { c!.kids.push([k, under]); c!.d += l + under.d; r!.d = Math.max(r!.d, c!.d); continue }
      const o = k.shapes.find((q) => q.d <= D) ?? k.shapes.at(-1); if (!r || r.w + g + o!.w > W + 0.01) rows.push((r = { items: [], w: -g, d: 0 })); r.items.push((c = { kids: [[k, o!]], w: o!.w, d: o!.d })); r.w += g + o!.w; r.d = Math.max(r.d, c!.d)
    }
    return rows
  }
  const offer = (n: Node) => {
    n.kids.forEach(offer); n.lots = n.files.map((file) => ({ file, w: of.get(file)!.w, d: of.get(file)!.d })); for (let i = n.files.length ? Math.ceil(n.files.length / 8) : n === root ? 2 : 0; i--; ) n.lots.push({ park: true, ...SPARE })
    const least = Math.max(9, ...n.lots.map((x) => x.w), ...n.kids.map((k) => k.shapes[0].w)), area = n.lots.reduce((s, x) => s + (x.w + G) * (x.d + ROAD), 0) + n.kids.reduce((s, k) => s + Math.min(...k.shapes.map((o) => (o.w + gap(n)) * (o.d + lane(n)))), 0), deeps = n.kids.length ? [...new Set(n.kids.flatMap((k) => k.shapes.map((o) => Math.ceil(o.d))))].sort((a, b) => a - b) : [0], D = deeps.length > 14 ? Array.from({ length: 14 }, (_, i) => deeps[Math.floor((i * (deeps.length - 1)) / 13)]) : deeps, all: Shape[] = []
    for (let t = 0; t < 16; t++) { const W = Math.max(least, Math.sqrt(area * 1.12) * (0.55 + t * 0.12)); for (const d0 of D) { const a = row(n.lots, W, G), k = shelves(n, W, d0), w = Math.max(9, ...a.map((r) => r.w), ...k.map((r) => r.w)) + 2 * G; all.push({ w, d: size(a, ROAD) + size(k, lane(n)) + 3.1, a, k }) } }
    all.sort((x, y) => x.w - y.w || x.d - y.d); n.shapes = []; for (const o of all) if (!n.shapes.length || o.d < n.shapes.at(-1)!.d - 0.5) n.shapes.push(o); if (n.shapes.length > 12) n.shapes = Array.from({ length: 12 }, (_, i) => n.shapes[Math.round((i * (n.shapes.length - 1)) / 11)])
  }
  const settle = (n: Node, o: Shape, W: number, D: number) => { // spare ground in a row is shared out, so plots line up like city blocks
    Object.assign(n, { a: o.a, k: o.k, w: W, d: D }); const g = gap(n), l = lane(n), inner = W - 2 * G
    for (const r of n.k) { const own = r.items.reduce((s, c) => s + c.w, 0), s = n === root ? 1 : Math.min(1.3, (inner - g * (r.items.length - 1)) / own); for (const c of r.items) { c.w *= s; const more = n === root ? 0 : (r.d - c.d) / c.kids.length; (c as Stack | Settled).kids = c.kids.map(([k, q]) => (settle(k, q, n === root ? q.w : c.w, q.d + more), k)) } }
  }
  offer(root); { const score = (o: Shape) => (o.w + 6) * (o.d + 6) * (1 + 0.6 * Math.abs(Math.log(o.w / o.d / 1.45))), o = root.shapes.reduce((x, y) => (score(y) < score(x) ? y : x)); settle(root, o, o.w, o.d) }
  const out: Ground = { lots: new Map(), parks: [], roads: [], stairs: [], bridges: [], nodes: [], all, root, w: root.w, d: root.d }
  // a hue per top folder. One that holds most of the repo stays white and hands its hues to the folders inside it.
  const main = root.kids.find((k) => k.sum > root.sum * 0.5 && k.kids.length > 1); if (main) main.own = 10; [...root.kids.filter((k) => k !== main), ...(main?.kids ?? [])].sort((a, b) => b.sum - a.sum || (a.dir < b.dir ? -1 : 1)).forEach((k, i) => (k.own = i % 10)) // the biggest folders get the most different hues
  const hueOf = (k: Node, hue: number) => k.own ?? hue
  const place = (n: Node, x: number, y: number, z: number, pool: string, hue: number) => { // x to the right, z towards you
    let front = z - 1.5; if (n === root) { n.w = Math.max(16, ...n.a.map((r) => r.w)) + 2 * G; n.d = size(n.a, ROAD) + 3.1 } Object.assign(n, { x, y, z, pool, hue }); out.nodes.push(n)
    if (n !== root) out.stairs.push({ x: x + n.w - 2.1 - 1.4 * Math.min(1, n.w / 26), y, z, h: RISE })
    for (const r of n.a) { out.roads.push({ x0: x + 1, x1: x + n.w - 1, y, z: front - ROAD * 0.5, l: ROAD, dir: n.dir }); let cx = x + G; for (const q of r.items) { const f = front - ROAD; if (q.park) out.parks.push({ x: cx, y, z: f, w: q.w, d: q.d, dir: n.dir, pool }); else out.lots.set(q.file!, { x: cx, y, z: f, w: q.w, d: q.d, dir: n.dir, pool }); cx += q.w + G } front -= r.d + ROAD }
    if (n === root) front -= 1.6
    for (const r of n.k) {
      const l = lane(n); if (n !== root) out.roads.push({ x0: x + 1, x1: x + n.w - 1, y, z: front - 1.3, l: 2.4, dir: n.dir }); let cx = x + G; const heads: Node[] = []
      for (const c of r.items as (Stack | Settled)[] as Settled[]) {
        let f = front - l
        for (const k of c.kids) { place(k, cx, n === root ? y : y + RISE, f, k.depth <= 2 ? k.dir : pool, hueOf(k, hue)); if (n === root) { if (k !== c.kids[0]) out.bridges.push({ x: cx + 3, z: f, w: 2.4, d: l }) } f -= k.d + l }
        heads.push(c.kids[0]); cx += c.w + gap(n)
      }
      if (n === root) { out.bridges.push({ x: heads[0].x + 3, z: front - l, w: 2.4, d: l + (r === n.k[0] ? 0 : r.slack ?? 0) }); for (let i = 1; i < heads.length; i++) { const a = heads[i - 1]; out.bridges.push({ x: a.x + a.w, z: front - l - 5, w: heads[i].x - a.x - a.w, d: 0 }) } const j = n.k[n.k.indexOf(r) + 1]; if (j) j.slack = r.d - r.items[0].d }
      front -= r.d + l
    }
  }
  place(root, -root.w / 2, RISE, root.d / 2, '', 10)
  return finish(out)
}
type Ground = Omit<TownPlan, 'terraces' | 'signs' | 'top'>
const finish = (P: Ground): TownPlan => Object.assign(P, { terraces: P.nodes.map(slabOf), signs: P.nodes.slice(1).map(signOf), top: Math.max(...P.nodes.map((n) => n.y)) })
// The same town as last time: old files keep their plots, new ones take a spare plot in their own folder. Null when it no longer fits.
const KEEP = ['dir', 'name', 'depth', 'x', 'y', 'z', 'w', 'd', 'pool', 'hue', 'head'] as const
/** What memo() writes. */
interface Saved { v: number; w: number; d: number; lots: [string, Lot][]; parks: Lot[]; roads: Road[]; stairs: Stair[]; bridges: Bridge[]; nodes: [up: string | null, ...kept: unknown[]][] }
export const memo = (P: Omit<Ground, 'root' | 'all'>) => JSON.stringify({ v: 3, w: P.w, d: P.d, lots: [...P.lots], parks: P.parks, roads: P.roads, stairs: P.stairs, bridges: P.bridges, nodes: P.nodes.map((n) => [n.up?.dir ?? null, ...KEEP.map((k) => n[k])]) })
export function recall(text: string, files: { path: string; b: Frame }[]): TownPlan | null {
  let m: Saved; try { m = JSON.parse(text) } catch { return null } if (m?.v !== 3) return null
  const all = new Map<string, Folder>(), nodes = m.nodes.map(([u, ...v]) => ({ ...Object.fromEntries(KEEP.map((k, i) => [k, v[i]])), up: u, kids: [], files: [], sum: 0 }) as unknown as Folder & { up: unknown }); for (const n of nodes) all.set(n.dir, n); for (const n of nodes) { n.up = n.up === null ? null : all.get(n.up as unknown as string)!; n.up?.kids.push(n) } for (const n of nodes) for (let d = n.dir; d && d !== n.head; ) { d = up(d); if (!all.has(d)) all.set(d, n) }
  const old = new Map(m.lots), lots = new Map<string, Lot>(), parks = m.parks, slim: Frame[] = []; let kept = 0; const thin = (b: Frame) => { slim.push(b); b.slim = true; frame(b) }, no = () => { for (const b of slim) { b.slim = false; frame(b) } return null }
  for (const { path, b } of files) { const l = old.get(path); if (!l) continue; if (l.slim) thin(b); if (b.w > l.w + 1.2 || b.d > l.d + 2.5) return no(); lots.set(path, l); old.delete(path); kept++ }
  if (kept < files.length * 0.6) return no(); for (const l of old.values()) parks.push({ ...l, slim: undefined })
  for (const { path, b } of files) if (!lots.has(path)) { const i = parks.findIndex((k) => k.dir === up(path)); if (i < 0) return no(); const k = parks.splice(i, 1)[0]; if (b.w > k.w + 0.6) thin(b); if (b.w > k.w + 1.2) return no(); lots.set(path, { ...k, slim: b.slim }) }
  for (const p of lots.keys()) { all.get(up(p))!.files.push(p); for (let n = all.get(up(p)); n; n = n.up!) n.sum++ }
  return finish({ w: m.w, d: m.d, lots, parks, roads: m.roads, stairs: m.stairs, bridges: m.bridges, nodes, all, root: nodes[0] })
}
