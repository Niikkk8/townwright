// While the graphics chip gets ready: the plan of the city, drawn on the blue the page starts with. It is the real plan of this repo.
import type { CityFile, Rect } from './types.ts'
export function plan({ box, lots, blocks }: { box: HTMLElement; lots: CityFile[]; blocks: Rect[] }) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, k = Math.min(devicePixelRatio, 2); c.width = innerWidth * k; c.height = innerHeight * k; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; box.prepend(c)
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of blocks) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.d) }
  const s = Math.min(c.width * 0.72 / (x1 - x0), c.height * 0.62 / (z1 - z0)), ox = c.width / 2 - ((x0 + x1) / 2) * s, oz = c.height * 0.46 - ((z0 + z1) / 2) * s, far = Math.hypot(x1 - x0, z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, t0 = performance.now(); let on = true
  // each line is drawn from its corner, starting in the middle of the city
  const line = (x: number, z: number, w: number, d: number, u: number) => { const L = 2 * (w + d) * Math.min(1, u); let l = L; g.beginPath(); g.moveTo(x, z); for (const [dx, dz, n] of [[1, 0, w], [0, 1, d], [-1, 0, w], [0, -1, d]] as [number, number, number][]) { const q = Math.min(n, l); if (q <= 0) break; x += dx * q; z += dz * q; g.lineTo(x, z); l -= q } g.stroke() }
  const step = (now: number) => { if (!on) return; const t = (now - t0) / 1000; g.clearRect(0, 0, c.width, c.height)
    for (const [list, col, wide, late] of [[blocks, '#ffffff', 2.2, 0], [lots, '#ffffff', 1, 0.35]] as [(Rect & { lot?: Rect })[], string, number, number][]) { g.strokeStyle = col; g.lineWidth = wide * k; g.globalAlpha = late ? 0.62 : 1; for (const b of list) { const r = b.lot ?? b, at = Math.hypot(r.x + r.w / 2 - mx, r.z + r.d / 2 - mz) / far, u = (t - late - at * 1.5) / 0.7; if (u > 0) line(ox + r.x * s, oz + r.z * s, r.w * s, r.d * s, u) } } requestAnimationFrame(step) }
  requestAnimationFrame(step); return () => { on = false }
}
