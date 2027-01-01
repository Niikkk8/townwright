// What makes a building a building: a skin of window and door pieces over the block of each tier, corner posts, a roof.
// The code boards stand proud of the front wall, so windows only go where the code leaves room.
// `put(piece, x, y, z, w, h, d, yaw)` draws one model: (x, z) is its middle and y its foot, in metres from the building's front left corner.
import { CELL, PLINTH, hash } from './plan.ts'
import type { FileKind, House, PutPiece, WrittenRow } from './types.ts'

/** The pieces one kind of file is built from. */
interface Look { win: string[]; shop: string; awning?: string; top: [big: string, small: string] }
/** One storey of code. Left edge and width of its column, width of its boards, and where its front and wall stand. */
interface Storey { x: number; column: number; panel: number; front: number; wall: number; bottom: number; top: number; rows: WrittenRow[] }
/** One tier, from z0 (back) to z1 (front wall). */
interface Tier { w: number; y: number; high: number; z0: number; z1: number }
interface Top { w: number; y: number; z0: number; z1: number; pitched: boolean; g: number }

export const FH = 0.82
const CW = 1.15, DEEP = 0.8, OUT = 0.11, QUARTER = Math.PI / 2
// what each kind of file looks like: its windows, its street floor and what stands on its roof
export const LOOKS: Record<FileKind, Look> = {
  code: { win: ['building-windows-sills', 'building-window-sill', 'building-windows'], shop: 'building-window-door-window', top: ['ind/water-tower', 'mod/detail-ac-a'] },
  ui: { win: ['building-window-wide-sill', 'building-window-wide', 'building-window-large'], shop: 'building-window-large', awning: 'roof-flat-awning-a', top: ['com/detail-parasol-a', 'com/detail-parasol-b'] },
  style: { win: ['building-window-awnings', 'building-window-balcony', 'building-window-awnings'], shop: 'building-window-large', awning: 'roof-flat-awning-c', top: ['com/detail-parasol-b', 'sub/planter'] },
  test: { win: ['building-windows-high-top-square', 'building-windows', 'building-windows-high-top-square'], shop: 'building-door-window', top: ['ind/solar-panel-landscape-group', 'ind/solar-panel-landscape-group'] },
  doc: { win: ['building-windows-high-top-round', 'building-windows-round', 'building-windows-round'], shop: 'building-window-door-window-round', awning: 'roof-flat-awning-b', top: ['sub/planter', 'sub/planter'] },
  config: { win: ['building-window', 'building-window-sill', 'building-window'], shop: 'building-block', top: ['mod/detail-ac-a', 'ind/detail-tank'] },
  other: { win: ['building-window-wide-sill', 'building-window-sill', 'building-window'], shop: 'building-window-door-window', top: ['sub/planter', 'mod/detail-ac-a'] },
}
const look = (b: House) => LOOKS[b.kind] ?? LOOKS.other
const pick = (b: House, list: string[]) => list[(b.seed * 97 | 0) % list.length]!

// Fill a blank piece of front wall with window pieces.
export function windows(put: PutPiece, b: House, left: number, right: number, bottom: number, top: number, z: number) {
  const wide = right - left, high = top - bottom
  if (wide < 0.6 || high < 0.5) return
  const n = Math.min(6, Math.max(1, Math.round(wide / CW))), m = Math.max(1, Math.round(high / FH)), w = Math.min(wide / n, CW * 1.25), h = high / m, piece = 'mod/' + pick(b, look(b).win)
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) put(piece, right - w * (i + 0.5), bottom + k * h, z + OUT - DEEP / 2, w, h, DEEP, 0)
}

// One storey of code: windows to the right of the longest line in each band.
export function storey(put: PutPiece, b: House, { x, column, panel, front, wall, bottom, top, rows }: Storey) {
  const bands = Math.max(1, Math.round((top - bottom) / FH)), each = (top - bottom) / bands, edge = x + 0.05 + panel
  for (let i = 0; i < bands; i++) {
    const lo = bottom + i * each
    let end = 0
    for (const r of rows) if (r.y! >= lo - 0.05 && r.y! < lo + each) end = Math.max(end, r.end)
    const code = x + 0.2 + end * CELL + 0.3
    windows(put, b, code, edge - 0.04, lo, lo + each, front + 0.002) // on the board itself
    windows(put, b, Math.max(code, edge + 0.1), x + column - 0.04, lo, lo + each, wall) // on the wall beside it
  }
}

// The sides and back of one tier, and its corner posts. The tier runs from z0 (back) to z1 (front wall).
export function walls(put: PutPiece, b: House, { w, y, high, z0, z1 }: Tier) {
  const m = Math.max(1, Math.round(high / FH)), h = high / m, deep = z1 - z0 - 0.08, n = Math.max(1, Math.round(deep / CW)), across = Math.max(1, Math.round(w / CW)), win = look(b).win
  for (let k = 0; k < m; k++) {
    const piece = 'mod/' + pick(b, win), odd = 'mod/' + (k % 3 === 2 ? win[(win.indexOf(pick(b, win)) + 1) % win.length] : pick(b, win))
    for (let i = 0; i < n; i++) {
      const z = z0 + ((i + 0.5) * deep) / n
      put(piece, w + OUT - DEEP / 2, y + k * h, z, deep / n, h, DEEP, QUARTER)
      put(piece, -OUT + DEEP / 2, y + k * h, z, deep / n, h, DEEP, -QUARTER)
    }
    for (let i = 0; i < across; i++) put(odd, ((i + 0.5) * w) / across, y + k * h, z0 - OUT + DEEP / 2, w / across, h, DEEP, Math.PI)
  }
  for (const x of [0, w]) for (const z of [z0, z1 - 0.1]) put('kit/column', x, y, z, 0.3, high, 0.3, 0)
}

// The street floor: a door, shop windows, an awning for the kinds that keep shop.
export function groundFloor(put: PutPiece, b: House, W: number, g: number) {
  if (g < 0.25) return
  const L = look(b), n = Math.max(1, Math.round(W / 1.5)), bay = W / n, high = (PLINTH - 0.3) * g, door = b.seed * 10 % 1 < 0.5 ? 0 : n - 1
  for (let i = 0; i < n; i++) put('mod/' + (i === door ? 'building-door' : L.shop), (i + 0.5) * bay, 0.16, 0.18 - DEEP / 2, bay, high, DEEP, 0)
  if (L.awning) for (let i = 0; i < n; i++) put('mod/' + L.awning, (i + 0.5) * bay, 0.16 + high - 0.08, 0.12, bay, 0.22 * g, 0.62, 0)
  else put('mod/roof-flat-awning-a', (door + 0.5) * bay, 0.16 + high - 0.1, 0.12, Math.min(1.1, bay), 0.16 * g, 0.55, 0)
  for (const [x, yaw] of [[W + OUT - DEEP / 2, QUARTER], [-OUT + DEEP / 2, -QUARTER]]) put('mod/building-door-window', x, 0.16, -1.4, 1.5, high, DEEP, yaw)
}

// The top: a pitched roof on small files, else a parapet with something standing behind it.
export function roof(put: PutPiece, b: House, { w, y, z0, z1, pitched, g }: Top) {
  const deep = z1 - z0, s = b.seed
  if (pitched) {
    const high = Math.min(1.7, 0.7 + Math.min(w, deep) * 0.22) * g, mid = (z0 + z1) / 2
    put('mod/roof-gable', w / 2, y, mid, deep + 0.5, high, w + 0.3, QUARTER)
    put(s * 7 % 1 < 0.5 ? 'ind/chimney-small' : 'ind/chimney-medium', w * (0.18 + (s * 9 % 1) * 0.6), y + 0.1, mid - deep * 0.22, 0.34, high + 0.35, 0.34, 0)
    return
  }
  const nx = Math.max(2, Math.round(w / CW)), nz = Math.max(2, Math.round(deep / CW)), cw = (w + 0.34) / nx, cd = (deep + 0.34) / nz
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const e = i === nx - 1, west = i === 0, front = k === nz - 1, back = k === 0, x = -0.17 + (i + 0.5) * cw, z = z0 - 0.17 + (k + 0.5) * cd
    if (!(e || west || front || back)) continue
    const corner = (e || west) && (front || back), yaw = corner ? (front ? (e ? 0 : -QUARTER) : e ? QUARTER : Math.PI) : front ? 0 : back ? Math.PI : e ? QUARTER : -QUARTER
    put(corner ? 'mod/roof-flat-border-corner' : 'mod/roof-flat-border-side', x, y - 0.02, z, yaw % Math.PI ? cd : cw, 0.34 * g, yaw % Math.PI ? cw : cd, yaw)
  }
  const [big, small] = look(b).top
  if (w > 2.2) {
    const tall: Record<string, number> = { 'ind/water-tower': 2.1, 'com/detail-parasol-a': 1.2, 'com/detail-parasol-b': 1.2, 'ind/solar-panel-landscape-group': 0.45, 'sub/planter': 0.5, 'mod/detail-ac-a': 0.45, 'ind/detail-tank': 0.6 }
    const wide: Record<string, number> = { 'ind/water-tower': 0.95, 'ind/solar-panel-landscape-group': 2.2, 'sub/planter': 1.2, 'mod/detail-ac-a': 0.8, 'ind/detail-tank': 1.3 }
    const first = big === 'ind/water-tower' && (s * 13 % 1 > 0.3 || b.rows.length < 120) ? small : big
    put(first, w * (0.62 + (s * 5 % 1) * 0.2), y, z0 + deep * 0.4, wide[first] ?? 1, (tall[first] ?? 0.5) * g, (wide[first] ?? 1) * 0.8, 0)
    for (let i = 0; i < Math.min(3, w / 3.5 | 0); i++) put(small, 0.9 + i * 1.1, y, z0 + deep * (0.3 + 0.3 * hash(b.path + i)), wide[small] ?? 0.8, (tall[small] ?? 0.5) * g, (wide[small] ?? 0.8) * 0.8, 0)
  }
}
