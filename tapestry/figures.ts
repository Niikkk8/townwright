// The cast, all drawn here from plain points: nothing traced, nothing downloaded.
// Local coordinates: x to the right (the way a figure faces), y up is negative, feet at 0,0. A man is about 210 tall.
import { WOOL, shade } from './stitch.ts'
import { width, write } from './letters.ts'

const W = WOOL, INK = W.ink
export const at = (x, y, s = 1, face = 1) => (pts) => pts.map(([a, b]) => [x + a * s * face, y + b * s])
const P = (str) => str.trim().split(/\s+/).map((p) => p.split(',').map(Number))
export const oval = (cx, cy, rx, ry, n = 18, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] })
// a smooth curve through points
export function curve(p, n = 7) {
  const o = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3); o.push([f(0), f(1)]) }
  }
  o.push(p.at(-1))
  return o
}
// a tapering strip round a spine: limbs, necks, tails
export function tube(spine, w0, w1) {
  const l = [], r = []
  spine.forEach(([x, y], i) => {
    const [ax, ay] = spine[Math.max(0, i - 1)], [bx, by] = spine[Math.min(spine.length - 1, i + 1)], d = Math.hypot(bx - ax, by - ay) || 1, w = (w0 + (w1 - w0) * (i / (spine.length - 1))) / 2
    l.push([x - ((by - ay) / d) * w, y + ((bx - ax) / d) * w]); r.push([x + ((by - ay) / d) * w, y - ((bx - ax) / d) * w])
  })
  return [...l, ...r.reverse()]
}

const POSE = {
  stand: { legs: [[[5, -78], [12, -40], [12, -4]], [[-6, -78], [-10, -40], [-14, -4]]], front: [[8, -140], [26, -118], [42, -128]], back: [[-10, -138], [-24, -112], [-18, -90]] },
  walk: { legs: [[[5, -78], [24, -48], [36, -6]], [[-6, -78], [-16, -44], [-38, -8]]], front: [[8, -140], [28, -116], [46, -124]], back: [[-10, -138], [-30, -118], [-42, -98]] },
  point: { legs: [[[5, -78], [16, -42], [18, -4]], [[-6, -78], [-14, -40], [-22, -4]]], front: [[8, -142], [32, -156], [56, -178]], back: [[-10, -138], [-28, -122], [-14, -108]] },
  strike: { legs: [[[5, -78], [30, -52], [34, -4]], [[-6, -78], [-24, -42], [-44, -4]]], front: [[8, -142], [18, -176], [2, -204]], back: [[-10, -138], [16, -122], [38, -130]] },
  thrust: { legs: [[[5, -78], [34, -54], [36, -4]], [[-6, -78], [-26, -44], [-48, -4]]], front: [[8, -140], [34, -128], [62, -132]], back: [[-10, -138], [-2, -108], [24, -116]] },
  carry: { legs: [[[5, -78], [22, -46], [28, -5]], [[-6, -78], [-12, -42], [-30, -6]]], front: [[8, -140], [34, -124], [46, -140]], back: [[-6, -138], [14, -112], [38, -126]] },
  cheer: { legs: [[[5, -78], [14, -42], [16, -4]], [[-6, -78], [-12, -40], [-18, -4]]], front: [[8, -142], [28, -166], [34, -196]], back: [[-10, -142], [-30, -166], [-34, -196]] },
  sit: { legs: [[[5, -64], [40, -68], [40, -6]], [[-6, -64], [28, -58], [26, -6]]], front: [[8, -126], [24, -104], [50, -112]], back: [[-10, -124], [0, -100], [34, -102]], drop: 14 },
}

export function hand(c, T, [x, y], dx = 1) {
  const p = curve([[x - 5 * dx, y - 4], [x + 5 * dx, y - 6], [x + 17 * dx, y - 8], [x + 11 * dx, y - 2], [x + 18 * dx, y + 1], [x + 8 * dx, y + 5], [x - 4 * dx, y + 5], [x - 5 * dx, y - 4]], 4)
  c.fill(T(p), W.cream, 0.2, { couch: 0, gap: 3.6 }); c.line(T(p), INK, 2.6)
}

// a man of the eleventh century: long tunic, bright hose, a face in outline
export function man(c, x, y, { s = 1, face = 1, pose = 'stand', tunic = W.red, hose = W.teal, hair = W.brown, hat = null, prop = null } = {}) {
  const T = at(x, y, s, face), q = POSE[pose], drop = q.drop ?? 0, B = (pts) => T(pts.map(([a, b]) => [a, b + drop]))
  const limb = (pts, a, b, col, ang) => c.shape(T(tube(curve(pts, 5), a, b)), col, ang, INK, { w: 3.2, couch: 14 })
  const arm = (pts, col) => { c.shape(T(tube(curve(pts, 5), 17, 9)), col, 0.9, INK, { w: 3, couch: 13 }); hand(c, T, pts[2], pts[2][0] >= pts[1][0] ? 1 : -1) }
  arm(q.back, shade(tunic, -0.18))
  limb(q.legs[1], 19, 10, shade(hose, -0.2), 1.3)
  const foot = ([fx, fy]) => c.shape(T([[fx - 8, fy - 4], [fx + 6, fy - 6], [fx + 26, fy + 4], [fx + 8, fy + 5], [fx - 8, fy + 5]]), INK, 0, INK, { couch: 0 })
  foot(q.legs[1][2]); limb(q.legs[0], 20, 11, hose, 1.3); foot(q.legs[0][2])
  for (const l of q.legs) c.line(T([[l[2][0] - 7, l[2][1] - 12], [l[2][0] + 6, l[2][1] - 14]]), W.cream, 2.6)
  c.shape(B(P('-19,-148 -6,-156 9,-156 19,-146 14,-108 27,-66 8,-60 -10,-64 -29,-60 -14,-108')), tunic, 1.45, INK)
  c.line(B([[-14, -108], [14, -108]]), W.ochre, 6); c.line(B([[-27, -68], [-9, -72], [8, -68], [25, -74]]), W.ochre, 4.5); c.line(B([[-5, -154], [1, -138], [8, -154]]), W.ochre, 3.5)
  // the head: bare linen with a drawn profile, as they did it
  const head = curve(P('-7,-156 -12,-170 -10,-184 1,-191 12,-186 15,-177 22,-170 15,-168 16,-162 12,-156 4,-156'), 4)
  c.fill(B(head), W.cream, 0.1, { couch: 0, gap: 4 }); c.line(B(head), INK, 2.8)
  c.line(B([[7, -177], [12, -178]]), INK, 3.4); c.line(B([[5, -182], [12, -183], [15, -181]]), INK, 2); c.line(B([[9, -163], [15, -163]]), INK, 2.2)
  if (hat === 'helm') { c.shape(B(P('-13,-180 -4,-198 2,-208 9,-198 17,-182 2,-184')), W.teal, 1.2, INK, { w: 3, couch: 10 }); c.line(B([[14, -183], [17, -168]]), INK, 4) }
  else if (hat === 'cap') c.shape(B(curve(P('-14,-177 -10,-193 4,-198 16,-189 20,-181 2,-184 -14,-177'), 4)), W.ochre, 0.3, INK, { w: 2.8, couch: 0 })
  else c.shape(B(curve(P('-9,-163 -17,-175 -13,-190 1,-196 14,-189 16,-182 5,-186 -4,-181 -3,-170 -9,-163'), 4)), hair, 0.8, INK, { w: 2.6, couch: 0 })
  const h = q.front[2]
  if (prop === 'sword') { const d = pose === 'strike' ? [-0.75, -0.66] : [0.82, -0.57], tip = [h[0] + d[0] * 84, h[1] + d[1] * 84]; c.shape(T(tube([h, tip], 11, 3)), W.cream, 1, INK, { w: 2.6, couch: 0 }); c.line(T([[h[0] - d[1] * 15 + d[0] * 9, h[1] + d[0] * 15 + d[1] * 9], [h[0] + d[1] * 15 + d[0] * 9, h[1] - d[0] * 15 + d[1] * 9]]), W.ochre, 7) }
  if (prop === 'spear') { c.line(T([[h[0] - 4, h[1] + 96], [h[0] + 6, h[1] - 112]]), W.brown, 6.5); c.shape(T([[h[0] + 6, h[1] - 136], [h[0] + 14, h[1] - 112], [h[0] - 2, h[1] - 112]]), W.teal, 1.5, INK, { couch: 0 }) }
  if (prop === 'lance') { c.line(T([[h[0] - 78, h[1] - 14], [h[0] + 108, h[1] + 20]]), W.brown, 6.5); c.shape(T([[h[0] + 134, h[1] + 25], [h[0] + 106, h[1] + 27], [h[0] + 109, h[1] + 12]]), W.teal, 0.2, INK, { couch: 0 }); c.shape(T([[h[0] + 92, h[1] + 17], [h[0] + 60, h[1] + 2], [h[0] + 66, h[1] + 12]]), W.red, 0.4, INK, { couch: 0 }) }
  if (prop === 'hammer') { c.line(T([[h[0], h[1] + 8], [h[0] - 12, h[1] - 34]]), W.brown, 7); c.shape(T([[h[0] - 32, h[1] - 36], [h[0] - 4, h[1] - 50], [h[0] + 4, h[1] - 35], [h[0] - 24, h[1] - 21]]), W.blue, 0.4) }
  if (prop === 'stone') c.shape(T([[h[0] - 10, h[1] - 34], [h[0] + 26, h[1] - 36], [h[0] + 30, h[1] - 6], [h[0] - 8, h[1] - 3]]), W.sage, 0.5, INK)
  if (prop === 'quill') c.shape(T(curve([[h[0] + 6, h[1] + 4], [h[0] - 2, h[1] - 22], [h[0] - 18, h[1] - 42], [h[0] - 8, h[1] - 18], [h[0] + 6, h[1] + 4]], 4)), W.cream, 1, INK, { w: 2.2, couch: 0 })
  arm(q.front, tunic)
  if (prop === 'shield') shield(c, x + (h[0] + 4) * s * face, y + h[1] * s, { s, main: W.ochre })
}

// the long kite shield
export function shield(c, x, y, { s = 1, main = W.red, device = 0 } = {}) {
  const T = at(x, y, s), edge = curve(P('0,-44 22,-38 26,-16 16,22 0,62 -16,22 -26,-16 -22,-38 0,-44'), 5)
  c.shape(T(edge), main, device % 2 ? 0.2 : 1.4, INK)
  const other = main === W.teal ? W.ochre : W.teal
  if (device % 3 === 0) { c.line(T([[0, -38], [0, 52]]), other, 7); c.line(T([[-20, -16], [20, -16]]), other, 7) }
  else if (device % 3 === 1) { c.line(T(curve(P('-14,-24 6,-30 14,-12 -8,-2 -12,16 8,20'), 6)), W.cream, 5.5) }
  else { c.shape(T(oval(0, -12, 10, 10, 12)), other, 0, INK, { couch: 0 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; c.line(T([[Math.cos(a) * 14, -12 + Math.sin(a) * 14], [Math.cos(a) * 21, -12 + Math.sin(a) * 21]]), W.cream, 5) } }
}

export function horse(c, x, y, { s = 1, face = 1, coat = W.blue, mane = W.red, rider = null } = {}) {
  const T = at(x, y, s, face), leg = (pts, col) => { c.shape(T(tube(curve(pts, 5), 25, 9)), col, 1.35, INK, { w: 3 }); const [fx, fy] = pts.at(-1), [px] = pts.at(-2), d = fx >= px ? 1 : -1; c.shape(T([[fx - 7, fy - 7], [fx + 8 * d, fy - 3], [fx + 13 * d, fy + 9], [fx - 7, fy + 7]]), INK, 0, INK, { couch: 0 }) }
  const far = shade(coat, -0.26)
  leg([[58, -108], [92, -84], [88, -42]], far); leg([[-58, -100], [-52, -52], [-86, -22]], far)
  c.shape(T(curve(P('-80,-128 -96,-112 -118,-108 -132,-80 -126,-52 -112,-70 -100,-58 -98,-90 -84,-104'), 5)), mane, 1.1)
  c.shape(T(curve(P('-82,-134 -40,-142 10,-132 48,-148 66,-188 84,-206 92,-220 98,-204 128,-176 132,-160 118,-154 96,-172 82,-150 86,-112 62,-86 10,-80 -42,-88 -76,-86 -92,-108 -82,-134'), 6)), coat, 0.35)
  leg([[68, -106], [110, -100], [124, -62]], coat); leg([[-66, -104], [-86, -62], [-56, -14]], coat)
  c.shape(T(curve(P('44,-146 56,-186 80,-212 90,-214 76,-198 82,-192 66,-182 74,-176 60,-166 66,-158 50,-146'), 5)), mane, 1.2)
  c.line(T(oval(106, -186, 4, 3, 8)), INK, 3); c.line(T([[122, -163], [128, -168]]), INK, 2.6); c.line(T([[98, -204], [104, -174], [120, -154], [70, -124], [34, -128]]), W.brown, 4.5)
  c.shape(T(P('-34,-136 26,-134 34,-112 14,-92 -24,-94 -42,-112')), W.ochre, 0.7)
  if (rider) { const R = { ...rider, s: s * 0.82, face, pose: rider.pose ?? 'point' }; man(c, x - 4 * s * face, y - 62 * s, R) }
}

export function ship(c, x, y, { s = 1, face = 1, sail = W.red, band = W.ochre, crew = 4, seed = 0 } = {}) {
  const T = at(x, y, s, face), cols = [W.ochre, W.teal, W.red, W.sage, W.blue]
  c.line(T([[0, -62], [2, -270]]), W.brown, 9)
  // sail, bellied, in stripes
  for (let i = 0; i < 6; i++) { const a = -92 + i * 30, b = a + 30, belly = (u) => 24 * Math.sin((u + 1) * 1.5708 + 0.2) ** 2; c.shape(T([[a, -250], [b, -250], [b + belly(b / 92) * 0.9 + 6, -178], [b, -108], [a, -108], [a + belly(a / 92) * 0.9 + 6, -178]]), i % 2 ? W.cream : sail, 1.55, INK, { w: 2.6, couch: 24 }) }
  c.line(T([[-100, -250], [100, -250]]), W.brown, 8); c.line(T([[0, -268], [-150, -74]]), INK, 2.6); c.line(T([[0, -268], [156, -80]]), INK, 2.6)
  c.shape(T([[2, -270], [34, -280], [18, -264], [2, -256]]), band, 0.2, INK, { couch: 0 })
  for (let i = 0; i < crew; i++) { const cx = -108 + (216 / Math.max(1, crew - 1)) * i + ((seed + i * 7) % 9) - 4; head(c, x + cx * s * face, y - 66 * s, { s: s * 0.95, face, helm: (seed + i) % 3 > 0, tunic: cols[(seed + i) % 5] }) }
  // the dragon at the prow and its tail astern
  const prow = curve(P('128,-44 160,-66 178,-104 170,-142 188,-166'), 7)
  c.shape(T(tube(prow, 26, 12)), W.teal, 1.2)
  c.shape(T(curve(P('176,-170 196,-188 222,-180 212,-172 228,-162 204,-160 184,-154 176,-170'), 5)), W.teal, 0.3); c.line(T([[222, -171], [242, -178], [250, -166]]), W.red, 3.5); c.line(T(oval(196, -176, 3, 3, 8)), INK, 3); c.line(T([[186, -184], [170, -202], [184, -196]]), W.ochre, 4)
  c.shape(T(tube(curve(P('-126,-44 -160,-66 -176,-104 -162,-132 -140,-126 -144,-110 -156,-112'), 7), 24, 5)), W.teal, 1.2)
  const keel = curve(P('-158,-66 -122,-22 -60,0 40,2 110,-14 164,-66'), 7), gunwale = curve(P('164,-66 90,-54 0,-48 -90,-54 -158,-66'), 7)
  c.shape(T([...keel, ...gunwale]), W.blue, 0.04, INK)
  for (const [dy, col] of [[-36, W.ochre], [-22, W.red], [-9, W.sage]]) c.line(T(curve([[-138 - dy * 0.4, dy - 8], [-70, dy + 6 + (dy > -20 ? 2 : 0)], [20, dy + 12], [100, dy + 2], [144 + dy * 0.4, dy - 16]], 9)), col, 8.5)
  for (let i = 0; i < 6; i++) c.shape(T(oval(-92 + i * 36, -56 + Math.abs(i - 2.5) * -1.5, 14, 14, 14)), cols[(seed + i) % 5], i, INK, { couch: 0 })
}

export function head(c, x, y, { s = 1, face = 1, helm = true, tunic = W.red } = {}) {
  const T = at(x, y, s, face), f = curve(P('-9,0 -12,-14 -8,-28 6,-32 14,-24 14,-15 21,-10 14,-8 13,0 4,4 -9,0'), 4)
  c.shape(T(P('-18,22 -12,2 12,2 18,22')), tunic, 1.5, INK, { w: 2.8, couch: 0 })
  c.fill(T(f), W.cream, 0.1, { couch: 0, gap: 4 }); c.line(T(f), INK, 2.6); c.line(T([[5, -18], [10, -19]]), INK, 3.2); c.line(T([[8, -4], [13, -4]]), INK, 2)
  if (helm) { c.shape(T(P('-14,-20 -6,-36 1,-48 9,-36 17,-22 2,-24')), W.teal, 1.2, INK, { w: 2.8, couch: 0 }); c.line(T([[14, -23], [17, -9]]), INK, 3.4) }
  else c.shape(T(curve(P('-8,-6 -16,-20 -9,-34 7,-37 16,-27 4,-28 -5,-20 -8,-6'), 4)), W.brown, 0.8, INK, { w: 2.4, couch: 0 })
}

// towers, halls and walls on a mound. size grows with the work that went in.
export function castle(c, x, y, { s = 1, towers = 3, seed = 0 } = {}) {
  const T = at(x, y, s), cols = [W.ochre, W.sage, W.rose, W.teal, W.buff]
  const half = 90 + towers * 34
  const mound = curve([[-half - 60, 0], [-half - 14, -40], [-half * 0.5, -72], [0, -80], [half * 0.5, -72], [half + 14, -40], [half + 60, 0]], 9)
  c.shape(T(mound), W.green, 0.05, INK, { couch: 26 })
  for (let i = 1; i < 3; i++) c.line(T(mound.map(([a, b]) => [a * (1 - i * 0.2), b * (1 - i * 0.3)])), W.ochre, 4)
  const tower = (cx, w, h, col, roof) => {
    const top = -74 - h
    c.shape(T([[cx - w / 2, -70], [cx - w / 2, top], [cx + w / 2, top], [cx + w / 2, -70]]), col, 0, INK, { couch: 20 })
    for (let yy = -92; yy > top + 14; yy -= 34) c.line(T([[cx - w / 2 + 3, yy], [cx + w / 2 - 3, yy]]), shade(col, -0.35), 2.6)
    for (let yy = top + 26; yy < -112; yy += 62) { const a = curve([[cx - 9, yy + 30], [cx - 9, yy + 8], [cx, yy], [cx + 9, yy + 8], [cx + 9, yy + 30]], 4); c.shape(T(a), W.ink, 1.57, INK, { couch: 0 }) }
    if (roof === 'dome') { const d = curve([[cx - w / 2 - 10, top], [cx - w / 2 + 2, top - w * 0.42], [cx, top - w * 0.66], [cx + w / 2 - 2, top - w * 0.42], [cx + w / 2 + 10, top]], 8); c.shape(T(d), W.red, 1.57, INK); for (let k = 1; k < 4; k++) c.line(T(d.map(([a, b]) => [cx + (a - cx) * (1 - k * 0.22), top + (b - top) * (1 - k * 0.12)])), W.cream, 2.4) }
    else if (roof === 'spire') { c.shape(T([[cx - w / 2 - 12, top], [cx, top - w * 1.05], [cx + w / 2 + 12, top]]), W.blue, 1.0, INK); c.line(T([[cx - w / 3, top - 8], [cx + w / 5, top - w * 0.55]]), W.cream, 2.4) }
    else { const n = 4, m = w / (n * 2 - 1); c.shape(T([[cx - w / 2 - 8, top], [cx + w / 2 + 8, top], [cx + w / 2 + 8, top - 14], [cx - w / 2 - 8, top - 14]]), W.red, 0, INK, { couch: 0 }); for (let i = 0; i < n; i++) c.shape(T([[cx - w / 2 + i * m * 2, top - 14], [cx - w / 2 + i * m * 2 + m, top - 14], [cx - w / 2 + i * m * 2 + m, top - 30], [cx - w / 2 + i * m * 2, top - 30]]), col, 1.57, INK, { couch: 0 }) }
  }
  const side = towers - 1
  for (let i = side - 1; i >= 0; i--) { const left = i % 2, k = Math.floor(i / 2) + 1, cx = (left ? -1 : 1) * (56 + k * 48); tower(cx, 46, 130 + ((seed + i * 5) % 4) * 22 - k * 18, cols[(seed + i) % 5], ['spire', 'dome', 'flat'][(seed + i) % 3]) }
  tower(0, 118, 170 + Math.min(4, towers) * 12, cols[(seed + 3) % 5], seed % 2 ? 'dome' : 'flat')
  const door = curve([[-24, -72], [-24, -112], [0, -132], [24, -112], [24, -72]], 6)
  c.shape(T(door), W.brown, 1.57, INK); c.line(T([[0, -128], [0, -74]]), INK, 3); for (const yy of [-108, -90]) c.line(T([[-22, yy], [22, yy]]), W.ochre, 3)
}

// a long hall on arches, its roof laid in scales
export function hall(c, x, y, { bays = 4, seed = 0 } = {}) {
  const half = bays * 46, cols = [W.ochre, W.sage, W.rose, W.buff, W.teal], wall = cols[seed % 5], top = y - 190
  c.shape([[x - half - 12, y], [x - half - 12, y - 24], [x + half + 12, y - 24], [x + half + 12, y]], W.olive, 0, INK, { couch: 0 })
  c.shape([[x - half, y - 24], [x - half, top], [x + half, top], [x + half, y - 24]], wall, 1.57, INK, { couch: 24 })
  for (let i = 0; i < bays; i++) { const a = x - half + 14 + i * 92; c.shape(curve([[a, y - 24], [a, y - 100], [a + 32, y - 136], [a + 64, y - 100], [a + 64, y - 24]], 7), i % 2 ? W.blue : W.ink, 1.57); c.shape(oval(a + 32, top + 30, 11, 11, 12), W.cream, 0, INK, { couch: 0 }) }
  const roof = [[x - half - 28, top], [x - half + 34, top - 92], [x + half - 34, top - 92], [x + half + 28, top]]
  c.shape(roof, W.red, 0.9, INK)
  for (let r = 0; r < 3; r++) for (let a = x - half + 22 + (r % 2) * 17; a < x + half - 24; a += 34) c.line(curve([[a - 16, top - 74 + r * 26], [a, top - 60 + r * 26], [a + 16, top - 74 + r * 26]], 6), W.cream, 2.6)
  for (const a of [x - half + 34, x + half - 34]) { c.line([[a, top - 92], [a, top - 126]], W.brown, 5); c.shape(oval(a, top - 132, 9, 9, 10), W.ochre, 0, INK, { couch: 0 }) }
  flag(c, x, top - 92, { col: seed % 2 ? W.teal : W.blue })
}
export function ladder(c, x0, y0, x1, y1) {
  for (const d of [-14, 14]) c.line([[x0 + d, y0], [x1 + d, y1]], W.brown, 6.5)
  for (let k = 0.1; k < 1; k += 0.13) { const px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k; c.line([[px - 14, py], [px + 14, py]], W.brown, 5) }
}

export function flag(c, x, y, { col = W.red, face = 1 } = {}) { c.line([[x, y], [x, y - 52]], W.brown, 5); c.shape(at(x, y - 52, 1, face)([[0, 0], [38, 5], [28, 11], [40, 19], [0, 24]]), col, 0.1, INK, { w: 2.6, couch: 0 }) }

// the fault, given a body
export function beast(c, x, y, { s = 1, face = -1, skin = W.sage, wing = W.red } = {}) {
  const T = at(x, y, s, face)
  c.shape(T(tube(curve(P('-40,-66 -92,-44 -140,-60 -150,-104 -116,-118 -108,-92 -130,-86'), 8), 46, 6)), skin, 0.9)
  c.shape(T([[-148, -86], [-166, -76], [-150, -68]]), wing, 1, INK, { couch: 0 })
  const fan = curve(P('-22,-112 -84,-186 -66,-170 -54,-204 -34,-178 -8,-206 -2,-174 30,-182 16,-150 18,-110'), 3)
  c.shape(T(fan), wing, 1.25); for (const tip of [[-84, -186], [-54, -204], [-8, -206], [30, -182]]) c.line(T(curve([[0, -110], [tip[0] * 0.4, tip[1] * 0.78], tip], 6)), INK, 3.2)
  const leg = (dx, col) => { c.shape(T(tube(curve([[dx, -66], [dx + 24, -40], [dx + 14, -8]], 5), 26, 11)), col, 1.3); for (const k of [-8, 6, 20]) c.line(T([[dx + 12, -9], [dx + 14 + k, 2], [dx + 20 + k, 4]]), INK, 4) }
  leg(-40, shade(skin, -0.25))
  c.shape(T(curve(P('-52,-88 -20,-120 26,-112 52,-132 58,-166 82,-184 106,-176 100,-152 78,-148 74,-108 48,-70 0,-52 -40,-58 -52,-88'), 6)), skin, 0.5)
  leg(30, skin)
  c.shape(T(curve(P('80,-184 110,-200 142,-182 150,-168 122,-166 100,-158 82,-160 80,-184'), 5)), skin, 0.2)
  c.shape(T(curve(P('88,-156 118,-148 142,-144 130,-134 102,-132 84,-144 88,-156'), 4)), skin, 0.2)
  for (let i = 0; i < 4; i++) c.line(T([[106 + i * 11, -164 + i], [110 + i * 11, -156 + i], [114 + i * 11, -165 + i]]), W.cream, 2.8)
  c.line(T(curve(P('118,-152 148,-156 166,-142 180,-152'), 5)), W.red, 5); c.line(T([[174, -148], [182, -138]]), W.red, 4)
  c.shape(T(oval(106, -184, 6, 5, 10)), W.cream, 0, INK, { couch: 0 }); c.line(T([[107, -186], [107, -182]]), INK, 4)
  c.line(T([[96, -194], [82, -218], [94, -212]]), W.ochre, 5); c.line(T([[110, -196], [108, -222], [118, -210]]), W.ochre, 5)
  for (const [a, b] of [[-20, -86], [6, -82], [30, -96], [-6, -102], [56, -136]]) c.line(T(oval(a, b, 7, 6, 9)), W.ochre, 3.4)
  c.line(T(curve(P('-40,-70 0,-64 40,-80 66,-116 68,-150'), 6)), W.cream, 4)
}

// the interlaced trees that part one scene from the next
export function tree(c, x, y, seed = 0, s = 1) {
  const T = at(x, y, s, seed % 2 ? -1 : 1), a = [W.teal, W.sage, W.blue, W.green][seed % 4], b = [W.red, W.ochre, W.rose][seed % 3]
  c.shape(T(tube(curve(P('-4,0 8,-80 -10,-160 4,-240'), 8), 26, 13)), W.brown, 1.5)
  const branch = (pts, col) => { const k = curve(pts.map(([u, v]) => [u, v]), 9); c.shape(T(tube(k, 13, 5)), col, 1.2, INK, { w: 2.4, couch: 0 }); const [ex, ey] = k.at(-1), [px, py] = k.at(-5), ang = Math.atan2(ey - py, ex - px); for (const d of [-0.75, 0, 0.75]) { const q = ang + d, L = d ? 30 : 40; c.shape(T([[ex, ey], [ex + Math.cos(q - 0.4) * L * 0.6, ey + Math.sin(q - 0.4) * L * 0.6], [ex + Math.cos(q) * L, ey + Math.sin(q) * L], [ex + Math.cos(q + 0.4) * L * 0.6, ey + Math.sin(q + 0.4) * L * 0.6]]), d ? col : b, q, INK, { w: 2.4, couch: 0 }) } }
  branch([[0, -150], [44, -188], [34, -250], [-18, -288]], a); branch([[0, -182], [-46, -212], [-30, -276], [26, -302]], b); branch([[0, -232], [10, -270], [0, -332]], a); branch([[2, -88], [40, -112], [52, -150]], b); branch([[0, -118], [-42, -136], [-50, -172]], a)
  c.line(T([[-30, 6], [-4, -8], [26, 6]]), W.green, 6)
}

export function scroll(c, x, y, { s = 1 } = {}) {
  const T = at(x, y, s)
  c.line(T([[-4, -128], [8, -10]]), W.brown, 9); c.line(T([[-40, 0], [44, 0]]), W.brown, 9)
  c.shape(T([[-78, -196], [70, -222], [86, -130], [-62, -106]]), W.cream, 0.1, INK, { couch: 0, gap: 4 })
  for (let i = 0; i < 6; i++) c.line(T(curve([[-60 + i * 2, -178 + i * 13], [-26, -188 + i * 13], [12, -188 + i * 13], [52 + i * 2, -200 + i * 13]], 8)), i ? INK : W.red, i ? 2.4 : 5)
  for (const [a, b] of [[-78, -196], [70, -222]]) c.shape(T(oval(a + 4, b, 11, 11, 10)), W.ochre, 0, INK, { couch: 0 })
}

export function stones(c, x, y, n, seed = 0) {
  for (let i = 0; i < n; i++) { const dx = (i % 3) * 46 + (Math.floor(i / 3) * 23), dy = -Math.floor(i / 3) * 30, col = [W.sage, W.buff, W.teal, W.rose][(seed + i) % 4]; c.shape([[x + dx, y + dy], [x + dx + 4, y + dy - 27], [x + dx + 42, y + dy - 29], [x + dx + 44, y + dy - 2]], col, 0.4 + i, INK, { couch: 0 }) }
}

export function anvil(c, x, y) {
  c.shape([[x - 34, y], [x - 22, y - 24], [x - 18, y - 52], [x - 58, y - 68], [x - 34, y - 82], [x + 48, y - 82], [x + 44, y - 62], [x + 16, y - 52], [x + 20, y - 24], [x + 34, y]], W.blue, 0.2)
  for (const [dx, h, col] of [[76, 96, W.red], [104, 70, W.ochre], [58, 62, W.ochre], [94, 118, W.red]]) c.shape(curve([[x + dx - 16, y], [x + dx - 18, y - h * 0.4], [x + dx + 2, y - h], [x + dx, y - h * 0.55], [x + dx + 18, y - h * 0.3], [x + dx + 16, y]], 6), col, 1.4, INK, { w: 2.8, couch: 0 })
  c.line([[x - 6, y - 92], [x - 20, y - 116]], W.ochre, 3); c.line([[x + 10, y - 94], [x + 18, y - 122]], W.red, 3); c.line([[x + 22, y - 88], [x + 44, y - 102]], W.ochre, 3)
}

export function vat(c, x, y, col = W.red) {
  c.shape([[x - 50, y - 70], [x + 50, y - 70], [x + 38, y], [x - 38, y]], W.brown, 1.57)
  c.shape(oval(x, y - 70, 50, 14, 20), col, 0, INK, { couch: 0 })
  for (const yy of [-50, -20]) c.line([[x - 46 - yy * 0.1, y + yy], [x + 46 + yy * 0.1, y + yy]], W.ink, 5)
}
export function washing(c, x, y, w, seed = 0) {
  const cols = [W.red, W.teal, W.ochre, W.blue, W.sage, W.rose]
  c.line([[x, y], [x, y - 230]], W.brown, 8); c.line([[x + w, y], [x + w, y - 230]], W.brown, 8); c.line(curve([[x, y - 228], [x + w / 2, y - 206], [x + w, y - 228]], 12), W.ink, 3)
  const n = 4, cw = (w - 40) / n
  for (let i = 0; i < n; i++) { const a = x + 22 + i * cw, sag = y - 226 + 20 * Math.sin(Math.PI * (i + 0.5) / n); c.shape([[a, sag], [a + cw - 12, sag + 2], [a + cw - 8, sag + 104 + (i % 2) * 18], [a + (cw - 12) / 2, sag + 90], [a - 4, sag + 110]], cols[(seed + i) % 6], 1.5) }
}

export function gate(c, x, y) {
  const wall = [[x - 100, y], [x - 100, y - 190], [x + 100, y - 190], [x + 100, y]]
  c.shape(wall, W.buff, 0, INK, { couch: 22 })
  c.shape(curve([[x - 40, y], [x - 40, y - 86], [x, y - 124], [x + 40, y - 86], [x + 40, y]], 7), W.ink, 1.57)
  for (let i = -40; i <= 40; i += 20) c.line([[x + i, y], [x + i, y - 96 + Math.abs(i) * 0.6]], W.ochre, 4)
  c.line([[x - 40, y - 48], [x + 40, y - 48]], W.ochre, 4)
  c.shape([[x - 116, y - 190], [x, y - 262], [x + 116, y - 190]], W.red, 0.9)
}

export function comet(c, x, y, s = 1) {
  const T = at(x, y, s)
  for (let i = -3; i <= 3; i++) c.line(T(curve([[-6, i * 3], [-90, i * 12 - 6], [-190 + Math.abs(i) * 14, i * 17]], 10)), i % 2 ? W.red : W.ochre, 5)
  for (let i = 0; i < 8; i++) { const a = i * 0.785; c.shape(T([[Math.cos(a - 0.3) * 13, Math.sin(a - 0.3) * 13], [Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a + 0.3) * 13, Math.sin(a + 0.3) * 13]]), W.ochre, a, INK, { w: 2.4, couch: 0 }) }
  c.shape(T(oval(0, 0, 14, 14, 16)), W.red, 0.3, INK, { couch: 0 })
}
export function moon(c, x, y, stars = 7) {
  c.shape([...oval(x, y, 30, 30, 18, 0.9, 5.4), ...oval(x + 17, y - 3, 23, 25, 14, 4.55, 1.75)], W.blue, 0.8, INK, { couch: 0 })
  for (let i = 0; i < stars; i++) { const px = x + 62 + i * 37 + ((i * 29) % 17), py = y - 18 + ((i * 53) % 41); for (const a of [0, 0.79, 1.57, 2.36]) c.line([[px - Math.cos(a) * 9, py - Math.sin(a) * 9], [px + Math.cos(a) * 9, py + Math.sin(a) * 9]], a % 1.57 ? W.ochre : W.blue, 2.8) }
}

// border creatures, facing one another as they do along the edges of the old cloth
export function bird(c, x, y, face, col) {
  const T = at(x, y, 1, face)
  c.shape(T(curve(P('-30,-6 -12,-26 8,-26 16,-46 30,-46 40,-38 28,-36 28,-18 14,-4 -8,-2 -30,-6'), 4)), col, 0.4, INK, { w: 2.6, couch: 0 })
  c.shape(T(curve(P('-10,-18 -30,-40 -44,-46 -34,-26 -18,-10 -10,-18'), 4)), W.ochre, 0.8, INK, { w: 2.4, couch: 0 })
  c.line(T([[-30, -6], [-48, 4]]), col, 5); c.line(T([[40, -38], [50, -34]]), W.red, 3.5); c.line(T([[-2, -2], [-4, 12], [6, 12]]), INK, 2.6); c.line(T([[10, -4], [14, 12], [22, 12]]), INK, 2.6)
}
export function lion(c, x, y, face, col) {
  const T = at(x, y, 1, face)
  c.shape(T(curve(P('-38,-22 -12,-30 14,-26 22,-44 40,-46 46,-30 34,-20 26,-8 -28,-6 -38,-22'), 4)), col, 0.3, INK, { w: 2.6, couch: 0 })
  for (const [a, b] of [[-30, -40], [-18, -30], [14, 24], [26, 40]]) c.line(T([[a, -10], [b, 10], [b + 9, 10]]), col, 6)
  c.line(T(curve(P('-38,-22 -56,-34 -50,-52 -36,-46'), 6)), col, 4.5); c.shape(T(oval(32, -36, 15, 14, 12)), W.ochre, 0.5, INK, { w: 2.4, couch: 0 }); c.line(T([[34, -38], [38, -38]]), INK, 3.5)
}
export function bars(c, x, y0, y1, cols) { for (let i = 0; i < 2; i++) c.line([[x + i * 22, y1], [x + 34 + i * 22, y0]], cols[i], 6.5) }

// one who did not get up: lies in the lower border with the name of the deleted file
export function fallen(c, x, y, name, seed = 0) {
  const T = at(x, y, 0.72), cols = [W.teal, W.red, W.ochre, W.sage]
  c.shape(T(tube([[-70, -8], [-20, -14], [6, -20]], 16, 30)), cols[seed % 4], 0.1, INK, { w: 2.4 })
  c.line(T([[-70, -10], [-104, -4], [-112, -14]]), cols[(seed + 1) % 4], 8); c.line(T([[-68, -4], [-108, 6]]), cols[(seed + 1) % 4], 8)
  c.fill(T(oval(28, -20, 14, 13, 12)), W.cream, 0, { couch: 0 }); c.line(T(oval(28, -20, 14, 13, 12)), INK, 2.4); c.line(T([[24, -24], [31, -17]]), INK, 2.2); c.line(T([[31, -24], [24, -17]]), INK, 2.2)
  c.line(T([[-4, -22], [10, -48], [26, -54]]), W.brown, 4)
  const size = 17, t = name.toUpperCase().slice(0, 24)
  write(c, t, x + 40 + width(t, size) / 2, y - 22, size, W.ink, { w: 2.6 })
}
