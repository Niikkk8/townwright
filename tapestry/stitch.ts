// Thread. Everything on the cloth is made of single stitches in the two ways the Bayeux embroiderers worked:
// stem stitch for lines, and laid-and-couched work for fills (long threads laid side by side, tied down by
// threads across them). Each stitch has a time, so the same list both draws the picture and sews it.
export const WOOL = { red: '#9d4630', rose: '#bb7258', ochre: '#bd8a2e', buff: '#c9a466', sage: '#7f8c5c', green: '#4d6650', teal: '#3d6e70', blue: '#2b4463', olive: '#6a6130', brown: '#6b432b', ink: '#2f2b2a', cream: '#e6d6ae', linen: '#d8c59b' }

export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

export class Cloth {
  constructor(seed = 1) { this.s = []; this.r = rng(seed); this.from = 0; this.to = 1; this.group = [] }
  // everything sewn inside fn happens between a and b of the scene's time
  span(a, b, fn, lead = false) {
    const keep = this.group; this.group = []
    fn()
    const g = this.group, n = g.length
    g.forEach((st, i) => { st.t = a + ((b - a) * i) / Math.max(1, n); st.lead = lead; this.s.push(st) })
    this.group = keep
  }
  stitch(x1, y1, x2, y2, c, w) { const j = () => (this.r() - 0.5) * 0.9; this.group.push({ x1: x1 + j(), y1: y1 + j(), x2: x2 + j(), y2: y2 + j(), c, w, v: (this.r() - 0.5) * 0.16 }) }
  // stem stitch along a path: stitches are measured along the whole line, so a curve of many short pieces has no gaps
  line(pts, c, w = 4.2, closed = false, len = 13) {
    const p = closed ? [...pts, pts[0]] : pts
    const run = [0]
    for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
    const total = run.at(-1)
    if (!total) return
    const point = (d) => { let i = 1; while (i < p.length - 1 && run[i] < d) i++; const u = (d - run[i - 1]) / (run[i] - run[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u] }
    for (let at = 0; at < total - 0.5; at += len * 0.72) {
      const e = Math.min(total, at + len), bends = [at, ...run.filter((d) => d > at + 1.5 && d < e - 1.5), e]
      for (let i = 1; i < bends.length; i++) {
        const [ax, ay] = point(bends[i - 1]), [bx, by] = point(bends[i]), d = Math.hypot(bx - ax, by - ay) || 1, k = bends.length === 2 ? w * 0.16 : 0, nx = (-(by - ay) / d) * k, ny = ((bx - ax) / d) * k
        this.stitch(ax + nx, ay + ny, bx - nx, by - ny, c, w)
      }
    }
  }
  // laid and couched fill of a polygon
  fill(poly, c, angle = 0, { gap = 4.3, couch = 17, tie = null } = {}) {
    const scan = (ang, step, offset, each) => {
      const cos = Math.cos(ang), sin = Math.sin(ang), rot = poly.map(([x, y]) => [x * cos + y * sin, -x * sin + y * cos])
      const ys = rot.map((q) => q[1]), top = Math.min(...ys), end = Math.max(...ys)
      let row = 0
      for (let y = top + offset; y < end; y += step, row++) {
        const xs = []
        for (let i = 0; i < rot.length; i++) { const [ax, ay] = rot[i], [bx, by] = rot[(i + 1) % rot.length]; if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax)) }
        xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1.5) each(xs[i], xs[i + 1], y, row, (x, yy) => [x * cos - yy * sin, x * sin + yy * cos])
      }
    }
    scan(angle, gap, gap * 0.45, (a, b, y, row, back) => {
      const n = Math.max(1, Math.round((b - a) / 90))
      for (let i = 0; i < n; i++) { const [x1, y1] = back(a + ((b - a) * i) / n - (i ? 1.5 : 0), y), [x2, y2] = back(a + ((b - a) * (i + 1)) / n, y); row % 2 ? this.stitch(x2, y2, x1, y1, c, gap * 1.28) : this.stitch(x1, y1, x2, y2, c, gap * 1.28) }
    })
    if (!couch) return
    scan(angle + Math.PI / 2, couch, couch * 0.6, (a, b, y, row, back) => {
      const [x1, y1] = back(a, y), [x2, y2] = back(b, y), col = tie ?? shade(c, row % 2 ? -0.22 : 0.16)
      this.stitch(x1, y1, x2, y2, col, 2.1)
      const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d
      for (let at = 5; at < d - 2; at += 10) this.stitch(x1 + ux * at - uy * 2.6, y1 + uy * at + ux * 2.6, x1 + ux * at + uy * 2.6, y1 + uy * at - ux * 2.6, col, 1.7)
    })
  }
  // fill, then its outline in another wool
  shape(poly, c, angle = 0, edge = WOOL.ink, o = {}) { if (c) this.fill(poly, c, angle, o); if (edge) this.line(poly, edge, o.w ?? 3.8, true) }
}

const cache = new Map()
export function shade(hex, k) {
  const key = hex + k.toFixed(2)
  let v = cache.get(key)
  if (v) return v
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.round(Math.max(0, Math.min(255, k < 0 ? c * (1 + k) : c + (255 - c) * k)))
  cache.set(key, (v = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`))
  return v
}

// one stitch: its shadow on the linen, the wool, and the light along the top of the twist
export function sew(g, h, s, k, hk) {
  const { x1, y1, x2, y2, w } = s
  const stroke = (ctx, col, width, dx, dy, f) => { ctx.strokeStyle = col; ctx.lineWidth = width * f; ctx.beginPath(); ctx.moveTo((x1 + dx) * f, (y1 + dy) * f); ctx.lineTo((x2 + dx) * f, (y2 + dy) * f); ctx.stroke() }
  stroke(g, 'rgba(62,38,16,.28)', w, 1.1, 1.7, k)
  stroke(g, s.c[0] === '#' ? shade(s.c, s.v) : s.c, w * 0.94, 0, 0, k)
  stroke(g, 'rgba(255,240,205,.17)', w * 0.3, -w * 0.12, -w * 0.17, k)
  stroke(h, '#8c8c8c', w, 0, 0, hk)
  stroke(h, '#c8c8c8', w * 0.62, 0, 0, hk)
  stroke(h, '#f4f4f4', w * 0.25, 0, 0, hk)
}

export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })

// bare linen: warp and weft, slubs and a little age
export function linen(g, w, h, seed) {
  const r = rng(seed)
  g.fillStyle = WOOL.linen; g.fillRect(0, 0, w, h)
  const weave = rng(12345) // the same threads run through every length, so the joins do not show
  for (let i = 0; i < 26; i++) { const rad = Math.min(w / 2, 80 + r() * 320), x = rad + r() * (w - rad * 2), y = r() * h, gr = g.createRadialGradient(x, y, 0, x, y, rad), dark = r() < 0.6; gr.addColorStop(0, dark ? 'rgba(130,92,44,.085)' : 'rgba(255,242,208,.11)'); gr.addColorStop(1, 'rgba(130,92,44,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(${weave() < 0.5 ? '92,66,32' : '255,244,214'},${0.04 + weave() * 0.09})`; g.fillRect(0, y, w, 1.4) }
  for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(${r() < 0.5 ? '92,66,32' : '255,244,214'},${0.03 + r() * 0.08})`; g.fillRect(x, 0, 1.4, h) }
  for (let i = 0; i < w * h / 2600; i++) { const x = r() * w, y = r() * h, l = 4 + r() * 22; g.fillStyle = `rgba(${r() < 0.55 ? '100,72,36' : '255,246,220'},${0.12 + r() * 0.16})`; r() < 0.6 ? g.fillRect(x, y, l, 1 + r()) : g.fillRect(x, y, 1 + r(), l * 0.6) }
}
