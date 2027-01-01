// Town plan, no three.js in here. A boulevard runs north; each folder is a side street; each file is a house facing its street.
import { COLS, LH, PH, PW, ROWS } from './metrics.ts'
import type { Street, StreetLot } from './types.ts'
export const BASE = 0.75, BAND = 1.0, FLOOR = PH + 0.45, SIDE = 0.62, DEPTH = 5, STREET = 11, ALLEY = 3, BLVD = 13
export const PITCH = STREET + DEPTH * 2 + ALLEY
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
export const colsFor = (n: number) => { const p = Math.ceil(n / ROWS); return p <= 3 ? 1 : p <= 12 ? 2 : p <= 27 ? 3 : 4 }
export const widthFor = (cols: number) => cols * (PW + SIDE) + SIDE + 0.4

// Folders with one or two files join their parent, so streets are worth walking.
export function streetsOf(paths: string[], min = 3) {
  const m = new Map<string, string[]>()
  for (const p of paths) { const d = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; (m.get(d) ?? m.set(d, []).get(d)!).push(p) }
  for (const d of [...m.keys()].sort((a, b) => b.split('/').length - a.split('/').length || b.length - a.length)) {
    const l = m.get(d)
    if (!d || !l || l.length >= min) continue
    const up = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''
    m.delete(d); (m.get(up) ?? m.set(up, []).get(up)!).push(...l)
  }
  return m
}
export function plan(files: { path: string; n: number }[]) {
  const size = new Map(files.map((f) => [f.path, f.n])), streets: Street[] = []
  for (const [dir, list] of streetsOf(files.map((f) => f.path))) {
    list.sort((a, b) => size.get(b)! - size.get(a)! || (a < b ? -1 : 1)) // big ones by the boulevard, so the skyline falls to the sea
    // a folder with very many files gets several streets, not one endless one
    const n = Math.ceil(list.length / 26)
    for (let i = 0; i < n; i++) { const part = list.filter((_, k) => k % n === i); streets.push({ dir, list: part, len: part.reduce((s, p) => s + widthFor(colsFor(size.get(p)!)) + 1.6, 0) / 2 } as Street) } // the rest is filled in below
  }
  if (!streets.length) streets.push({ dir: '', list: [], len: 0 } as unknown as Street)
  // root street first by the square, then short, long, short so the island is round
  const root = streets.filter((s) => !s.dir), rest = streets.filter((s) => s.dir).sort((a, b) => b.len - a.len), ring: Street[][] = []
  // left and right of the boulevard get streets of like length, longest pair in the middle
  if (root.length && rest.length) root.push(rest.pop()!)
  for (let i = 0; i < rest.length; i += 2) { const pair = rest.slice(i, i + 2); if (i % 4) pair.reverse(); i % 4 ? ring.unshift(pair) : ring.push(pair) }
  if (ring.length && ring[0]!.length < 2) ring.push(ring.shift()!)
  const order = [...root, ...ring.flat()], lots = new Map<string, StreetLot>()
  order.forEach((s, i) => {
    s.i = i; s.side = i % 2 ? -1 : 1; s.z = -Math.floor(i / 2) * PITCH - 16; s.tint = i
    s.ends = [BLVD / 2 + 3.5, BLVD / 2 + 3.5]
    for (const p of s.list) lots.set(p, lot(s, p, colsFor(size.get(p)!)))
  })
  return { streets: order, lots }
}
export function lot(s: Street, path: string, cols: number): StreetLot {
  const row = s.ends[0] <= s.ends[1] ? 0 : 1, w = widthFor(cols), x = s.ends[row] + w / 2
  s.ends[row] += w + 1 + hash(path) * 1.3
  // row 0 is the north side and faces south (+z)
  return { street: s, cols, w, x: x * s.side, z: s.z + (row ? 1 : -1) * (STREET / 2), dir: row ? -1 : 1 }
}
export const streetLen = (s: Street) => Math.max(...s.ends)
// Where page p of a file sits on its wall. n is how many lines the file has now.
export function page(n: number, cols: number, p: number) {
  const floor = Math.floor(p / cols), col = p % cols
  const rowsHere = Math.max(1, Math.min(ROWS, n - p * ROWS)), rowsFloor = Math.max(floor ? 1 : 8, Math.min(ROWS, n - floor * cols * ROWS))
  const y0 = floor ? BASE + PH + BAND + 0.15 + (floor - 1) * FLOOR : BASE
  return { floor, col, rows: Math.max(rowsHere, p === floor * cols ? rowsFloor : rowsHere), x: (col - (cols - 1) / 2) * (PW + SIDE), y0, top: y0 + rowsFloor * LH }
}
export function height(n: number, cols: number) {
  const last = page(n, cols, Math.max(0, Math.ceil(n / ROWS) - 1))
  return last.floor ? last.top + 0.5 : last.top + BAND + 0.1
}
export const CELLW = PW / COLS
export { COLS, LH, PH, PW, ROWS }
