// A file as a building: one solid floor for each thing in it, the first on top.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { title } from './blocks.ts'
import { LINE, code, fontFor } from './screens.ts'
import { LOOK } from './look.ts'
import { HATCH } from './fill.ts'
import { STYLE, box as wires, run, seg } from './ink.ts'
import type { Block, BlockKind, Building, Floor, Mould, Name, Seg, Tower, Wash } from './types.ts'

export const GAP = 0.09, BAR = 0.3 // between floors; the strip on each floor that carries its name
const PAD = 0.14

const paint = (g: THREE.BufferGeometry, colour: THREE.ColorRepresentation) => {
  const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3))
}
const TINT: Record<BlockKind, number> = { function: 1, class: 1, test: 0.85, heading: 0.85, value: 0.42, imports: 0.22 }
export const colourOf = (accent: string, kind: BlockKind) => new THREE.Color(LOOK.muted).lerp(new THREE.Color(accent), TINT[kind] ?? 0.6)

// how tall and wide each floor is. Short of space, floors show fewer lines of code.
export function plan(lines: string[], list: Block[]): Tower {
  const most = Math.max(3, Math.min(12, Math.floor(70 / list.length)))
  const floors = list.map((b): Floor => {
    const show = Math.min(most, b.to - b.from), long = Math.max(...lines.slice(b.from, b.to).map((l) => l.length), 10)
    const w = b.kind === 'imports' ? 4.3 : 2.7 + Math.min(1.5, long / 90 * 1.5)
    const d = b.kind === 'class' ? 2.9 : b.kind === 'imports' ? 2.8 : b.kind === 'value' ? 1.8 : 2.3
    return { ...b, show, w, d, h: BAR + (b.kind === 'imports' ? Math.min(show, 4) : show) * LINE + 0.07, open: false } as Floor
  })
  let y = 0.08
  for (let i = floors.length - 1; i >= 0; i--) { floors[i].y = y; y += floors[i].h + GAP }
  return { floors, top: y - GAP, wide: Math.max(...floors.map((f) => f.w)) }
}

// the solid parts and the faces, as one mesh each however many floors there are
function roof(f: Floor, accent: string, solid: THREE.BufferGeometry[], trim: THREE.BufferGeometry[]) {
  const top = f.y + f.h, wall = new THREE.Color(LOOK.wall), tint = colourOf(accent, f.kind)
  let n = Math.floor(f.w * 997 + f.h * 131 + f.from * 17) % 97
  const rnd = () => (n = (n * 53 + 11) % 97) / 97
  const put = (g: THREE.BufferGeometry, list: THREE.BufferGeometry[], colour: THREE.Color) => list.push(paint(g, colour))
  const box = (w: number, h: number, d: number, x: number, z: number, list = solid, colour = wall.clone().lerp(tint, 0.35), y: number = top) => put(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), list, colour)
  for (const [w, d, x, z] of [[f.w, 0.08, 0, -0.04], [f.w, 0.08, 0, -f.d + 0.04], [0.08, f.d, -f.w / 2 + 0.04, -f.d / 2], [0.08, f.d, f.w / 2 - 0.04, -f.d / 2]]) box(w, 0.13, d, x, z)
  const units = 1 + Math.floor(rnd() * 3)
  for (let i = 0; i < units; i++) box(0.35 + rnd() * 0.5, 0.14 + rnd() * 0.22, 0.3 + rnd() * 0.35, (rnd() - 0.5) * (f.w - 1), -0.35 - rnd() * (f.d - 0.8))
  const kind = rnd()
  if (kind < 0.33) { // a water tank on legs
    const x = (rnd() - 0.5) * (f.w - 1.1), z = -f.d * 0.6
    put(new THREE.CylinderGeometry(0.27, 0.27, 0.4, 16).translate(x, top + 0.45, z), solid, wall.clone().lerp(tint, 0.6)); put(new THREE.ConeGeometry(0.31, 0.16, 16).translate(x, top + 0.73, z), trim, tint)
    for (const [a, b] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) box(0.035, 0.26, 0.035, x + a, z + b)
  } else if (kind < 0.66) { // a mast
    const x = (rnd() - 0.5) * (f.w - 0.8), z = -f.d * 0.7, tall = 0.7 + rnd() * 0.9
    box(0.035, tall, 0.035, x, z); box(0.3, 0.025, 0.025, x, z, solid, wall, top + tall * 0.7); box(0.09, 0.09, 0.09, x, z, trim, new THREE.Color('#ff5a5a'), top + tall)
  } else { // panels tipped to the sky
    for (let i = 0; i < 3; i++) put(new THREE.BoxGeometry(0.36, 0.02, 0.55).rotateX(0.45).translate(-0.45 + i * 0.45, top + 0.2, -f.d * 0.65), trim, new THREE.Color('#2b4a86'))
  }
}

export function shell(tower: Tower, accent: string) {
  const solid: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], face: THREE.BufferGeometry[] = [], at: number[] = [], seed: number[] = []
  for (const f of tower.floors) {
    if (f.open || f.hidden) continue
    const tint = colourOf(accent, f.kind)
    solid.push(paint(new THREE.BoxGeometry(f.w, f.h, f.d).translate(0, f.y + f.h / 2, -f.d / 2), new THREE.Color(LOOK.wall).lerp(tint, LOOK.tint)))
    trim.push(paint(new THREE.BoxGeometry(f.w + 0.07, 0.045, f.d + 0.07).translate(0, f.y + f.h, -f.d / 2), tint))
    const p = new THREE.PlaneGeometry(f.w, f.h - 0.02).translate(0, f.y + f.h / 2, 0.006), uv = p.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (f.w / tower.wide), (f.y + uv.getY(i) * f.h) / tower.top)
    face.push(p)
    for (let y = f.y + 0.14; y < f.y + f.h - 0.06; y += 0.22) for (let z = -0.22; z > -f.d + 0.12; z -= 0.3) for (const x of [-f.w / 2 - 0.012, f.w / 2 + 0.012]) { at.push(x, y, z); seed.push(Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 13.1 + f.from)) % 1) }
    const block = (colour: string, w: number, h: number, d: number, x: number, y: number, z = 0.02) => trim.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour))
    if (f.hot) { // the agent changed this one: it stays lit
      for (const y of [f.y + 0.02, f.y + f.h - 0.01]) block('#7dffc4', f.w + 0.14, 0.035, 0.05, 0, y, 0.03)
      for (const x of [-f.w / 2 - 0.05, f.w / 2 + 0.05]) block('#7dffc4', 0.045, f.h, 0.05, x, f.y + f.h / 2, 0.03)
    }
    if (f.tested) block('#34e27a', 0.13, 0.13, 0.13, -f.w / 2 - 0.13, f.y + f.h - 0.16)
    if (f.todo) { block('#d8dded', 0.025, 0.5, 0.025, f.w / 2 + 0.12, f.y + f.h - 0.02); block('#ffb020', 0.3, 0.17, 0.02, f.w / 2 + 0.28, f.y + f.h + 0.14) }
  }
  const up = tower.floors.find((f) => !f.open && !f.hidden)
  if (up && !LOOK.studs) roof(up, accent, solid, trim)
  if (up && LOOK.studs) for (let x = -up.w / 2 + 0.3; x < up.w / 2 - 0.15; x += 0.46) for (let z = -0.3; z > -up.d + 0.15; z -= 0.46) solid.push(paint(new THREE.CylinderGeometry(0.14, 0.14, 0.11, 14).translate(x, up.y + up.h + 0.055, z), new THREE.Color(LOOK.wall).lerp(colourOf(accent, up.kind), LOOK.tint)))
  const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => (list.length ? mergeGeometries(list) : new THREE.BufferGeometry())
  const lights = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
  const out = { solid: join(solid), trim: join(trim), face: join(face), lights } as Record<Mould, THREE.BufferGeometry>
  out.edges = LOOK.edges && solid.length ? new THREE.EdgesGeometry(out.solid, 35) : new THREE.BufferGeometry()
  for (const g of [...solid, ...trim, ...face]) g.dispose()
  return out
}

// ---- the same building as a drawing: lines, washes and lettering, in the order a draughtsman puts them down.
// Order runs from 0 to 1: footprint to .15, uprights to .45, floors to .8, details to .95, names last.
const FAINT = '#56718a'
// each folder's roofs are touched in with its own coloured pencil, faintly
const PENCILS = ['#b5634f', '#4f8a78', '#b08a3c', '#6d6aa8', '#8a9a4c', '#4d86a8', '#a5607e', '#8c7259'], pencils = new Map<string, string>()
const pencil = (folder: string) => pencils.get(folder) ?? pencils.set(folder, PENCILS[pencils.size % PENCILS.length]).get(folder)!
export function draft(f: Building, { near = false } = {}) {
  const { floors, top } = f.tower, segs: Seg[] = [], boxes: Wash[] = [], names: Name[] = [], new_ = !f.born && (f.fresh || f.soon || f.dated), line = new_ ? STYLE.phantom : STYLE.solid
  const base = floors.at(-1), first = floors[0], from = (q: Floor) => (f.fresh ? 0.35 + 0.55 * (q.from / Math.max(1, f.lines.length)) : 0.36 + 0.36 * (q.y / top))
  const outline = { px: 2.2, style: line }, thin = { px: 1.2, colour: LOOK.line2, style: line }, fine = { px: 1, colour: LOOK.line3, far: 44 }
  // the plan
  segs.push(...wires(base!.w, 0, base!.d, 0, 0.014, -base!.d / 2, { ...outline, px: 2, from: 0, to: 0.14 }))
  if (f.soon || f.fresh) for (const [x, z] of [[-1, 0], [1, 0], [-1, -1], [1, -1]]) { const px = x * (base!.w / 2 + 0.22), pz = z * base!.d - (z ? -0.0 : 0) + (z ? -0.22 : 0.22); segs.push(seg([px, 0, pz], [px, 0.5, pz], { px: 1.6, from: 0.05, to: 0.15 }), seg([px - 0.12, 0.014, pz], [px + 0.12, 0.014, pz], { px: 1.2, from: 0.05, to: 0.1 })) } // survey pegs
  if (f.soon) return { segs, boxes, names }
  boxes.push({ x: 0, y: 0.006, z: -base!.d / 2, w: Math.min(base!.w, 3.6), h: top, d: base!.d, tone: '#152636', hatch: HATCH.shadow, order: 0.16 })
  const slim = Math.min(...floors.map((q) => q.w)) - 0.24, thinD = Math.min(...floors.map((q) => q.d)) - 0.24
  boxes.push({ x: 0, y: 0, z: -thinD / 2 - 0.1, w: slim, h: top - 0.05, d: thinD, tone: LOOK.blueDeep, order: 0.4 })
  floors.forEach((q, i) => {
    const at = from(q), late = at + 0.1, z = -q.d / 2, u = q.y / top, v = (q.y + q.h) / top, l = -q.w / 2, r = q.w / 2, t = q.y + q.h
    const tall = { ...outline, from: 0.15 + 0.3 * u, to: 0.15 + 0.3 * v }
    if (q.open) { segs.push(...wires(q.w, q.h, q.d, 0, q.y, z, { px: 1.4, style: STYLE.phantom, colour: LOOK.line2 })); return } // it has been taken out to be read
    for (const [x, zz] of [[l, 0], [r, 0]]) segs.push(seg([x, q.y, zz], [x, t, zz], tall))
    segs.push(seg([r, q.y, -q.d], [r, t, -q.d], tall), seg([l, q.y, -q.d], [l, t, -q.d], { ...tall, style: new_ ? STYLE.phantom : STYLE.back, px: 1.6 }))
    const lid = i === 0 ? { ...outline, from: at, to: late } : { ...thin, from: at, to: late }
    segs.push(seg([l, t, 0], [r, t, 0], lid), seg([r, t, 0], [r, t, -q.d], lid), seg([l, t, 0], [l, t, -q.d], lid), seg([r, t, -q.d], [l, t, -q.d], { ...lid, style: i || new_ ? lid.style : STYLE.solid }))
    segs.push(seg([l, q.y, 0], [r, q.y, 0], { ...fine, from: at, to: late }), seg([r, q.y, 0], [r, q.y, -q.d], { ...fine, from: at, to: late }))
    boxes.push({ x: 0, y: q.y, z, w: q.w, h: q.h, d: q.d, tone: LOOK.wash[q.kind] ?? LOOK.wall, order: at + 0.02 })
    // left side: the windows of a wall in the light
    for (let zz = -0.45; zz > -q.d + 0.3; zz -= 0.55) if (q.h > 0.5) segs.push(seg([l - 0.004, q.y + 0.14, zz], [l - 0.004, t - 0.14, zz], { ...fine, far: 36, from: 0.75, to: 0.9 }))
    if (!near) { // the code itself, as a draughtsman shows small text: a stroke for each line, as long and as far in as the line is
      const cw = (q.w - PAD * 2 - 0.3) / 80
      for (let k = 0; k < Math.min(q.show, Math.floor((q.h - BAR) / LINE)); k++) {
        const text = f.lines[q.from + k] ?? '', a = text.search(/\S/), b = Math.min(80, text.trimEnd().length)
        if (a < 0 || b - a < 1) continue
        const y = t - BAR - (k + 0.5) * LINE, s = 0.72 + 0.2 * (1 - y / top)
        segs.push(seg([l + PAD + 0.3 + a * cw, y, 0.004], [l + PAD + 0.3 + b * cw, y, 0.004], { px: 1.2, colour: FAINT, far: 40, from: s, to: s + 0.05 }))
      }
      names.push({ text: title(q), at: [l + PAD, t - BAR * 0.52, 0.02], size: 0.27, shift: [0, -0.35], vanish: 5.5, weight: 0.5, order: [Math.min(0.98, at + 0.12), Math.min(1, at + 0.24)], room: q.w - PAD * 2 - 0.55 })
      names.push({ text: String(q.to - q.from), at: [r - PAD, t - BAR * 0.52, 0.02], size: 0.22, shift: [0, -0.35], vanish: 5.5, align: 'right', colour: LOOK.line2, order: [Math.min(0.98, at + 0.2), Math.min(1, at + 0.25)] })
    }
    if (q.tested) boxes.push({ x: l - 0.12, y: t - 0.26, z: 0.02, w: 0.2, h: 0.2, d: 0.06, tone: LOOK.mint, hatch: HATCH.flat, order: 0.86 }) // a test file that imports this one names it
    if (q.todo) { segs.push(seg([r + 0.06, t - 0.3, 0.02], [r + 0.06, t + 0.42, 0.02], { px: 1.6, from: 0.8, to: 0.9 })); boxes.push({ x: r + 0.23, y: t + 0.2, z: 0.02, w: 0.32, h: 0.2, d: 0.03, tone: LOOK.gold, hatch: HATCH.flat, order: 0.88 }) }
  })
  // the roof: a parapet, and what a flat roof has on it
  const q = first
  if (!q.open) {
    const y = q.y + q.h, at = { from: 0.8, to: 0.92 }, w = q.w, d = q.d
    boxes.push({ x: 0, y, z: -d / 2, w: w - 0.3, h: 0.012, d: d - 0.3, tone: pencil(f.folder), hatch: HATCH.flat, order: 0.8 })
    segs.push(...wires(w - 0.3, 0, d - 0.3, 0, y + 0.012, -d / 2, { px: 1, colour: LOOK.line2, far: 80, ...at }))
    let n = Math.floor(w * 997 + q.h * 131 + f.lines.length * 17) % 97
    const rnd = () => (n = (n * 53 + 11) % 97) / 97, kind = rnd(), x = (rnd() - 0.5) * (w - 1.8), z = -d * 0.68, o = { px: 1.2, far: 40, ...at }
    if (kind < 0.35) { // a water tank on legs
      boxes.push({ x, y: y + 0.28, z, w: 0.46, h: 0.5, d: 0.46, tone: LOOK.roof, order: 0.9, far: 40 })
      const ring = (yy: number, r: number) => run(Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 6) * Math.PI) * r, yy, z + Math.sin((i / 6) * Math.PI) * r]), o)
      segs.push(...ring(y + 0.28, 0.32), ...ring(y + 0.78, 0.32)); for (let i = 0; i < 6; i++) { const a = (i / 3) * Math.PI, c = [x + Math.cos(a) * 0.32, z + Math.sin(a) * 0.32]; segs.push(seg([c[0], y + 0.28, c[1]], [c[0], y + 0.78, c[1]], { ...o, colour: LOOK.line3 }), seg([c[0], y + 0.78, c[1]], [x, y + 0.98, z], o)); if (i % 2) segs.push(seg([c[0], y, c[1]], [c[0], y + 0.28, c[1]], o)) }
    } else if (kind < 0.7) { // the head of a stair, and a mast
      segs.push(...wires(0.8, 0.5, 0.6, x, y, z, o), ...wires(0.24, 0.36, 0, x, y, z + 0.31, { ...o, colour: LOOK.line3 }), seg([x + 0.75, y, z], [x + 0.75, y + 1.3, z], o)); boxes.push({ x, y, z, w: 0.8, h: 0.5, d: 0.6, tone: LOOK.roof, order: 0.9, far: 40 })
      for (const h of [0.8, 1, 1.2]) segs.push(seg([x + 0.75 - 0.24 + h * 0.08, y + h, z], [x + 0.75 + 0.24 - h * 0.08, y + h, z], o))
    } else for (let i = 0; i < 3; i++) { // panels tipped to the light
      const px = -0.7 + i * 0.7, p = [[px - 0.27, y + 0.08, z + 0.3], [px + 0.27, y + 0.08, z + 0.3], [px + 0.27, y + 0.42, z - 0.25], [px - 0.27, y + 0.42, z - 0.25]]
      segs.push(...run([...p, p[0]], o), seg([px, y + 0.08, z + 0.3], [px, y + 0.42, z - 0.25], { ...o, colour: LOOK.line3 }), seg(p[2], [px + 0.27, y, z - 0.25], o), seg(p[3], [px - 0.27, y, z - 0.25], o))
    }
  }
  // the front door, as a plan shows one: the leaf open, and the quarter circle it swings through
  const hinge = -0.36, leaf = 0.72, o = { px: 1.2, colour: LOOK.line2, far: 72, from: 0.82, to: 0.95 }
  segs.push(seg([hinge, 0.014, 0], [hinge, 0.014, leaf], o), ...run(Array.from({ length: 7 }, (_, i) => [hinge + Math.sin((i / 12) * Math.PI) * leaf, 0.014, Math.cos((i / 12) * Math.PI) * leaf]), o))
  return { segs, boxes, names }
}
// the fronts only, for the few buildings close enough to have their code lettered in full
export function fronts(tower: Tower) {
  const list = tower.floors.filter((f) => !f.open).map((f) => { const p = new THREE.PlaneGeometry(f.w, f.h - 0.02).translate(0, f.y + f.h / 2, 0.006), uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (f.w / tower.wide), (f.y + uv.getY(i) * f.h) / tower.top); return p })
  const g = list.length ? mergeGeometries(list) : new THREE.BufferGeometry()
  for (const p of list) p.dispose()
  return g
}
// a file name on one line or two, broken where a name breaks
export function twoLines(name: string, most = 11) {
  if (name.length <= most) return name
  let best = -1
  for (let i = 2; i < name.length - 1; i++) if ('.-_'.includes(name[i]) && (best < 0 || Math.abs(i - name.length / 2) < Math.abs(best - name.length / 2))) best = i
  return best < 0 ? name : name.slice(0, best) + '\n' + name.slice(best)
}

// every floor's face on one canvas. near: the code itself under each name. Far: the name, big.
export function facade(canvas: HTMLCanvasElement, file: Building, tower: Tower, accent: string, ppu: number, near: boolean) {
  const g = canvas.getContext('2d')!
  g.letterSpacing = '0.01px'
  if (LOOK.draft) g.clearRect(0, 0, canvas.width, canvas.height); else { g.fillStyle = LOOK.paper; g.fillRect(0, 0, canvas.width, canvas.height) }
  for (const f of tower.floors) {
    const y = canvas.height - (f.y + f.h) * ppu, w = f.w * ppu, h = f.h * ppu, tint = '#' + colourOf(accent, f.kind).getHexString()
    if (LOOK.draft) { g.fillStyle = LOOK.wash[f.kind] ?? LOOK.wall; g.fillRect(0, y, w, h); g.fillStyle = LOOK.line3; g.fillRect(PAD * ppu, y + BAR * ppu * 0.94, w - 2 * PAD * ppu, 1.5) }
    else { g.fillStyle = tint + '2b'; g.fillRect(0, y, w, near ? BAR * ppu : h); g.fillStyle = tint; g.fillRect(0, y, 0.06 * ppu, h) }
    g.textBaseline = 'middle'; g.textAlign = 'left'
    if (near) {
      g.fillStyle = LOOK.title; g.font = `700 ${0.17 * ppu}px "${LOOK.face}", system-ui`
      g.fillText(title(f), PAD * ppu, y + BAR * ppu * 0.52, w - 1.1 * ppu)
      g.textAlign = 'right'; g.fillStyle = LOOK.dim; g.font = `400 ${0.12 * ppu}px "${LOOK.face}", system-ui`
      g.fillText(f.to - f.from > f.show ? `${f.to - f.from} lines` : `line ${f.from + 1}`, w - PAD * ppu, y + BAR * ppu * 0.52)
      g.textAlign = 'left'
      const cw = (w - (PAD + 0.36) * ppu) / 70
      g.font = fontFor(g, cw)
      for (let r = 0; r < Math.min(f.show, Math.floor((f.h - BAR) / LINE)); r++) code(g, file, f.from + r, { x: (PAD + 0.3) * ppu, mid: y + (BAR + (r + 0.5) * LINE) * ppu, cw, cols: 70, gutter: 0.1 * ppu })
    } else {
      const size = Math.min(h * 0.62, 0.42 * ppu)
      g.fillStyle = LOOK.title; g.font = `700 ${size}px "${LOOK.face}", system-ui`
      g.fillText(title(f), PAD * ppu, y + h / 2 + 1, w - 2 * PAD * ppu)
    }
  }
}

// the name of the file, standing on the roof
export function sign(file: { name: string }, accent: string, aniso: number) {
  const c = Object.assign(document.createElement('canvas'), { width: 768, height: 128 }), g = c.getContext('2d')!
  g.font = `700 76px "${LOOK.face}", system-ui`
  const w = Math.min(752, g.measureText(file.name).width + 56)
  g.fillStyle = LOOK.paper + 'f2'; g.beginPath(); g.roundRect((768 - w) / 2, 8, w, 112, 22); g.fill()
  g.strokeStyle = accent; g.lineWidth = 5; g.stroke()
  g.fillStyle = LOOK.title; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file.name, 384, 68, 700)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso
  const s = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.55), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }))
  return s
}
