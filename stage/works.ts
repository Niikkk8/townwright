// What an agent's work leaves on the sheet: clouds round what changed, lines struck out and rubbed away, a crane where it is
// writing, numbered leaders to whatever names the thing it changed, and a stamp when the run is over.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { STYLE, box, run, seg } from './ink.ts'
import { HEAD, LINE, PPU, WIDE, WIN, code, fontFor } from './screens.ts'
import { Dividers } from './dividers.ts'
import { CALM, Crumbs, Pool, Prints, Shade, clamp, out, shapes, smooth } from './instruments.ts'
import type { Drawing, World } from './world.ts'
import type { Print, PrintRow, Tool } from './instruments.ts'
import type { Actor, Building, Ctx, Listeners, News, Pen, Seg, Spot } from './types.ts'
import type { Source } from './screens.ts'

const STRUCK = 14, STAMPS = 8, NUMBERED = 12, IDLE = 20 // the most lines struck, stamps dropped and leaders drawn at once; seconds a crane waits
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const signed = (e: { plus: number; minus: number }) => [e.plus && `+${e.plus}`, e.minus && `−${e.minus}`].filter(Boolean).join('  ')

// ---- a revision cloud: scallops that bulge away from the floor, flat enough not to touch the writing above and below
function scallops({ w, h, y, z }: { w: number; h: number; y: number; z: number }, o: Pen) {
  const pts: Spot[] = [], l = -w / 2, r = w / 2, b = y - h / 2, t = y + h / 2
  const side = (ax: number, ay: number, bx: number, by: number, deep: number) => {
    const long = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.min(10, Math.round(long / 0.46))), nx = (by - ay) / long, ny = (ax - bx) / long
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const u = (i + j / 5) / n, d = Math.sin((j / 5) * Math.PI) * deep; pts.push([ax + (bx - ax) * u + nx * d, ay + (by - ay) * u + ny * d, z]) }
  }
  side(l, b, r, b, 0.085); side(r, b, r, t, 0.15); side(r, t, l, t, 0.085); side(l, t, l, b, 0.15); pts.push(pts[0])
  return run(pts, o)
}

/** Old lines that went together: where the gap is now, and which they were. */
interface Group { at: number; first: number; lines: string[]; was: Source }
/** One of those, as a piece of paper over the page. */
interface Patch {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  u: { map: { value: THREE.Texture }; struck: { value: Float32Array }; rub: { value: THREE.Vector4 }; fade: { value: number } } & Record<string, THREE.IUniform>
  n: number
  r: number
  start: number
  ext: THREE.Vector2[]
}
// ---- lines that were taken out, struck through and rubbed off the page they were on
class Cut {
  f!: Building
  works!: Works
  rows!: number
  patches?: Patch[] | null
  groups!: Group[]
  struck!: number
  y0!: number
  total!: number
  waited!: number
  t!: number
  pencil?: Tool | null
  line!: number
  rubber?: Tool | null
  pass!: number
  over!: boolean
  path!: string
  constructor(works: Works, f: Building, groups: Group[], total: number) {
    Object.assign(this, { works, f, groups, total, t: 0, waited: 0, patches: null, over: false, path: f.path })
  }
  hold() { const t = this.f.typing; if (t && t.k === 0) t.n = -t.speed * 0.06 } // nothing is written there until it has been cleared
  begin() {
    const { f } = this, world = this.works.ctx.world(), s = world.size(f)
    let left = STRUCK; this.rows = 0; this.patches = []
    for (const g of this.groups) {
      const r = g.at - f.top, n = Math.min(g.lines.length, left, Math.floor((s.y + s.h / 2 - HEAD - 0.06) / LINE - r))
      if (r < 0 || r >= s.rows + 1 || n < 1 || !left) continue
      left -= n
      const c = Object.assign(document.createElement('canvas'), { width: WIDE * PPU, height: Math.round(n * LINE * PPU) }), q = c.getContext('2d')!, lh = LINE * PPU, cw = (c.width - 0.4 * PPU) / 80, ext: THREE.Vector2[] = []
      q.letterSpacing = '0.01px'; q.fillStyle = LOOK.sheet!.paper; q.fillRect(0, 0, c.width, c.height); q.fillStyle = LOOK.sheet!.title; q.fillRect(0, 0, 5, c.height); q.fillRect(c.width - 5, 0, 5, c.height)
      q.font = fontFor(q, cw); q.textBaseline = 'middle'
      for (let i = 0; i < n; i++) {
        const text = g.lines[i].replaceAll('\t', '  '), from = Math.max(0, text.search(/\S/)), to = Math.max(from + 2, Math.min(80, text.trimEnd().length))
        code(q, g.was, g.first + i, { x: 0.3 * PPU, mid: (i + 0.5) * lh + 1, cw, cols: 80, gutter: 0.08 * PPU, number: LOOK.redInk, ink: LOOK.sheet!.ink, rest: LOOK.sheet!.number })
        ext.push(new THREE.Vector2((0.3 + (from * cw) / PPU) / WIDE, (0.3 + (to * cw) / PPU) / WIDE))
      }
      const map = new THREE.CanvasTexture(c); map.anisotropy = 8
      while (ext.length < STRUCK) ext.push(new THREE.Vector2())
      const u = { map: { value: map }, rows: { value: n }, ext: { value: ext }, struck: { value: new Float32Array(STRUCK) }, rub: { value: new THREE.Vector4(-1, 0, 3, 1) }, ink: { value: new THREE.Color(LOOK.redInk).convertLinearToSRGB() }, fade: { value: 0 } }
      const mesh = new THREE.Mesh(this.works.plane, new THREE.ShaderMaterial({ uniforms: u, transparent: true, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `
uniform sampler2D map; uniform float rows, fade; uniform vec2 ext[${STRUCK}]; uniform float struck[${STRUCK}]; uniform vec4 rub; uniform vec3 ink; varying vec2 q;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
void main(){
  float row = (1. - q.y) * rows; int i = int(min(row, rows - 1.)); float v = fract(row) - .5, rough = h(floor(vec2(q.x * 420., row * 9.)));
  vec3 c = texture2D(map, q).rgb;
  vec2 e = ext[i]; float a = e.x - .01, b = mix(a, e.y + .012, struck[i]), y = v + .05 * sin(q.x * 31. + float(i) * 2.) + .035 * sin(q.x * 83.) - (q.x - a) * .1;
  c = mix(c, ink, step(a, q.x) * step(q.x, b) * (1. - smoothstep(.07, .12, abs(y))) * (.78 + .22 * rough));
  float p = floor((row + (rough - .5) * .5) / rub.z), x = q.x + (rough - .5) * .05; // rub: which pass, how far across it, rows in a pass, which way
  if (p < rub.x || (p == rub.x && (rub.w > 0. ? x < rub.y : x > rub.y))) discard;
  if (p == rub.x) c = mix(c, vec3(.78, .76, .72), .3 * smoothstep(.16, 0., abs(x - rub.y)));
  gl_FragColor = vec4(c, fade);
}` }))
      mesh.scale.set(WIDE, n * LINE, 1); mesh.position.set(0, s.h / 2 - HEAD - (r + n / 2) * LINE, 0.031); mesh.renderOrder = 5
      f.open.add(mesh); this.patches.push({ mesh, u, n, r, start: this.rows, ext }); this.rows += n
    }
    this.struck = 0.24 + this.rows * 0.06; this.y0 = s.h / 2
    if (this.total > this.rows && this.patches.length) this.works.ctx.ui.say(`${this.total} lines struck out, ${this.rows} shown`, LOOK.redInk)
    if (!this.patches.length) this.end()
  }
  update(dt: number) {
    const { f, works } = this, world = works.ctx.world()
    this.hold()
    if (!world.files.has(f.path) || (f.shown === null && this.patches)) return this.end()
    if (!this.patches) { this.waited += dt; if (f.roll >= 1 && f.drawn && f.shown !== null && !f.dirty) this.begin(); else if (this.waited > 4) this.end(); return }
    f.until = Math.max(f.until ?? 0, world.now + 4)
    this.t += dt
    const o = f.open.position, wx = f.node.position.x, wz = f.node.position.z + o.z, wy = o.y * f.grow, start = 0.22
    // the red pencil: a stroke for each line, each begun 60 ms after the last
    const t = this.t - start, write = t < this.struck
    let head: { p: Patch; i: number; u: number } | null = null
    for (const p of this.patches) {
      p.u.fade.value = clamp(this.t / 0.12)
      for (let i = 0; i < p.n; i++) { const u = out((t - (p.start + i) * 0.06) / 0.24); if (u > 0 && u < 1 && !head) head = { p, i, u }; p.u.struck.value[i] = u }
    }
    if (write) {
      this.pencil ??= works.pencils.take()
      if (head && this.pencil) {
        const { p, i, u } = head, e = p.ext[i], x = (e.x - 0.01 + (e.y - e.x + 0.02) * u - 0.5) * WIDE, y = p.mesh.position.y + p.mesh.scale.y / 2 - (i + 0.5) * LINE
        if (this.line !== p.start + i) { this.line = p.start + i; works.ctx.sound.strike() }
        const to = V(wx + x, wy + y, wz + 0.045); if (this.pencil.moved) this.pencil.position.lerp(to, 1 - Math.exp(-dt * 40)); else this.pencil.position.copy(to); this.pencil.moved = true
        this.pencil.scale.setScalar(0.8); this.pencil.rotation.set(0, -0.75, 0.55 + u * 0.12)
      }
      return
    }
    if (this.pencil) { this.pencil.moved = false; works.pencils.give(this.pencil); this.pencil = null }
    // the rubber: across and back, three lines at a time
    let q = t - this.struck - 0.1
    for (const p of this.patches) {
      const passes = Math.ceil(p.n / 3), one = 0.24, all = passes * one
      if (q > all) { p.u.rub.value.x = 99; q -= all; continue }
      if (q < 0) return
      const k = Math.floor(q / one), u = smooth((q % one) / one), way = k % 2 ? -1 : 1, l = Math.min(...p.ext.slice(0, p.n).map((e) => e.x)) - 0.03, r = Math.max(...p.ext.slice(0, p.n).map((e) => e.y)) + 0.05, x = way > 0 ? l + (r - l) * u : r + (l - r) * u
      p.u.rub.value.set(k, x, 3, way)
      this.rubber ??= works.erasers.take()
      const y = p.mesh.position.y + p.mesh.scale.y / 2 - Math.min(p.n, k * 3 + 1.5) * LINE, at = V(wx + (x - 0.5) * WIDE, wy + y, wz + 0.05)
      if (this.rubber) { this.rubber.scale.setScalar(0.66); this.rubber.rotation.set(0, -1.02, 0.32 + way * 0.14); this.rubber.position.set(at.x + 0.18, at.y + 0.09, at.z + 0.29) }
      if (this.pass !== p.start * 9 + k) { this.pass = p.start * 9 + k; works.ctx.sound.rub() }
      for (let i = 0; i < 2; i++) works.crumbs.drop(V(at.x, at.y - 0.06 + Math.random() * 0.1, at.z + 0.05), V(way * (0.5 + Math.random()), 0.3 + Math.random() * 1.1, 1.4 + Math.random() * 1.6), ['#243648', '#d8d1bf', '#c22d16', '#243648', '#d9d0ba'][Math.floor(Math.random() * 5)], 0.018 + Math.random() * 0.024)
      return
    }
    this.end()
  }
  end() {
    if (this.over) return
    this.over = true
    const t = this.f.typing; if (t && t.k === 0) t.n = 0
    for (const p of this.patches ?? []) { this.f.open.remove(p.mesh); p.u.map.value.dispose(); p.mesh.material.dispose() }
    if (this.pencil) { this.pencil.moved = false; this.works.pencils.give(this.pencil) }
    if (this.rubber) this.works.erasers.give(this.rubber)
  }
}

// ---- the crane beside a building that is being written on. Mast, jib and hook are drawn once; only where they are changes.
const MAST = [-2.62, 1] as const, OVER = [0, 1.9] as const, ARM = Math.hypot(OVER[0] - MAST[0], OVER[1] - MAST[1]), POINT = -Math.atan2(OVER[1] - MAST[1], OVER[0] - MAST[0])
let cranes = 0
const M = new THREE.Matrix4()
class Crane {
  mast!: number
  jib!: number
  id!: string
  tall!: number
  f!: Building
  works!: Works
  over!: boolean
  dying!: boolean
  t!: number
  last!: number
  floor!: number | null
  reach!: number
  high!: number
  spin!: number
  yaw!: number
  run!: number
  rope!: number
  swing!: number
  sway!: number
  sig!: string
  agent?: Actor
  constructor(works: Works, f: Building, agent: Actor) {
    const { ink } = works.ctx
    Object.assign(this, { works, f, agent, id: 'crane' + ++cranes, t: 0, high: 0, tall: 0, reach: 0, yaw: 2.3, spin: 0, run: 1, rope: 0.35, sway: 0, swing: 0, last: works.now, dying: false, over: false, mast: ink.slot(), jib: ink.slot() })
    if (!this.mast || !this.jib) { this.end(); return } // a repo so big that no slot is left does without
    ink.state(this.mast, { drawn: 0 }); ink.state(this.jib, { drawn: 0 })
    const c = agent.colour, o = { px: 1.7, from: 0, to: 0.5 }, thin = { px: 1, colour: LOOK.line2, from: 0.2, to: 0.7 }, segs: Seg[] = [], long = 4.25
    for (const z of [-0.14, 0.14]) segs.push(seg([-1.5, 0.1, z], [long, 0.1, z], o))
    segs.push(seg([0.1, 0.52, 0], [long - 0.3, 0.52, 0], o), seg([long - 0.3, 0.52, 0], [long, 0.1, 0.14], o), seg([long - 0.3, 0.52, 0], [long, 0.1, -0.14], o))
    for (let x = 0.2, i = 0; x < long - 0.3; x += 0.36, i++) for (const z of [-0.14, 0.14]) segs.push(seg([x, 0.1, z], [x + 0.18, 0.52, 0], thin), seg([x + 0.18, 0.52, 0], [x + 0.36, 0.1, z], thin))
    for (let x = -1.5; x < long; x += 0.36) segs.push(seg([x, 0.1, -0.14], [x, 0.1, 0.14], thin))
    segs.push(...box(0.5, 0.42, 0.42, -1.25, -0.34, 0, { ...o, over: 0 }), ...box(0.38, 0.44, 0.34, 0.02, -0.02, 0.32, { ...o, colour: c, over: 0 }), seg([-0.17, 0.24, 0.49], [0.21, 0.24, 0.49], { ...thin, colour: c }))
    for (const z of [-0.14, 0.14]) segs.push(seg([-0.15, 0.1, z], [0, 1.25, 0], o), seg([0.15, 0.1, z], [0, 1.25, 0], o))
    segs.push(seg([0, 1.25, 0], [2.7, 0.52, 0], { ...thin, px: 1.3 }), seg([0, 1.25, 0], [-1.4, 0.1, 0], { ...thin, px: 1.3 }), seg([0, 1.25, 0], [0, 1.62, 0], o))
    for (let i = 0; i < 5; i++) segs.push(seg([0, 1.6 - i * 0.045, 0], [0.42 - i * 0.03, 1.55 - i * 0.03, 0], { px: 2.4, colour: c, from: 0.7, to: 0.9 })) // a flag in its agent's colour
    ink.set(this.id + ' jib', this.jib, segs)
  }
  build(tall: number) { // the mast, bay by bay, for as high as it will have to go. It climbs when a higher floor is worked on
    this.tall = tall
    const r = 0.17, o = { px: 1.7 }, thin = { px: 1, colour: LOOK.line2 }, segs: Seg[] = [], n = Math.ceil(tall / 0.5), at = (y: number) => y / tall, C = [[-r, r], [r, r], [r, -r], [-r, -r]]
    segs.push(...box(0.9, 0.12, 0.9, 0, 0.014, 0, { ...o, over: 0, from: 0, to: 0.05 }))
    for (const [x, z] of C) segs.push(seg([x, 0.12, z], [x, tall, z], { ...o, from: 0, to: 1 }))
    for (let i = 0; i < n; i++) { const a = 0.12 + ((tall - 0.12) * i) / n, b = 0.12 + ((tall - 0.12) * (i + 1)) / n, q = { ...thin, from: at(a), to: at(b) }; for (let k = 0; k < 4; k++) { const [p, s] = [C[k], C[(k + 1) % 4]], up = (i + k) % 2; segs.push(seg([p[0], up ? b : a, p[1]], [s[0], up ? a : b, s[1]], q)); if (k !== 2) segs.push(seg([p[0], b, p[1]], [s[0], b, s[1]], { ...q, from: at(b), to: at(b) })) } }
    // scaffold round the floor in hand
    const q = this.f.shown !== null ? this.f.tower.floors[this.f.shown] : null
    if (q) {
      const s = { px: 1.2, colour: LOOK.line2, from: 0.5, to: 0.9 }, w = q.w / 2 + 0.24, X = (x: number) => x - MAST[0], Z = (z: number) => z - MAST[1]
      for (const x of [-w, w]) for (const z of [0.3, -q.d - 0.2]) segs.push(seg([X(x), 0, Z(z)], [X(x), q.y + q.h + 0.35, Z(z)], s))
      for (const y of [q.y - 0.05, q.y + q.h + 0.05]) segs.push(...run([[X(-w), y, Z(0.3)], [X(w), y, Z(0.3)], [X(w), y, Z(-q.d - 0.2)], [X(-w), y, Z(-q.d - 0.2)], [X(-w), y, Z(0.3)]], s))
    }
    this.works.ctx.ink.set(this.id + ' mast', this.mast, segs)
  }
  update(dt: number) {
    if (this.over) return
    const { f, works } = this, { ink } = works.ctx, world = works.ctx.world(), p = f.node.position, open = f.shown !== null && f.tower && !this.dying
    this.t += dt
    if (!world.files.has(f.path) || (!f.typing && works.now - this.last > IDLE)) this.dying = true
    const s = open ? world.size(f) : null, top = s ? s.y + s.h / 2 : 0, need = s ? Math.max(2.8, top + 1.35) : this.tall || 3
    if (open && (Math.abs(need - this.tall) > 0.25 || this.floor !== f.shown)) { this.floor = f.shown; this.build(need) }
    // up, then out, then round; down in the opposite order
    if (this.dying) { this.reach = Math.max(0, this.reach - dt / 0.3); if (this.reach <= 0) this.high = Math.max(0, this.high - dt * Math.max(9, this.tall * 1.6)); if (this.high <= 0) return this.end() }
    else { this.high += clamp(this.tall - this.high, -dt * 6, dt * Math.max(8, this.tall * 2.4)); if (this.high > this.tall * 0.9) this.reach = Math.min(1, this.reach + dt / 0.28) }
    const to = this.dying ? 2.3 : POINT + (open ? 0 : Math.sin(this.t * 0.31) * 0.5 + 0.35)
    if (this.reach > 0.4) { this.spin += ((to - this.yaw) * (open ? 46 : 3) - this.spin * (open ? 9.5 : 2.6)) * dt; this.yaw += this.spin * dt }
    this.run += ((open ? ARM : 1.6) - this.run) * (1 - Math.exp(-dt * 6))
    const hang = open ? Math.max(0.3, this.high - top - 0.42) : 0.9 + Math.sin(this.t * 0.5) * 0.25
    if (this.reach > 0.6) this.rope += (hang - this.rope) * (1 - Math.exp(-dt * 7))
    this.swing += (-this.sway * 26 - this.swing * 2.4 - this.spin * 5) * dt; this.sway = clamp(this.sway + this.swing * dt, -0.5, 0.5) // the hook is heavy and hangs behind
    ink.move(this.mast, { x: p.x + MAST[0], y: 0, z: p.z + MAST[1] }); ink.state(this.mast, { drawn: this.tall ? this.high / this.tall : 0 })
    ink.move(this.jib, { x: p.x + MAST[0], y: this.high, z: p.z + MAST[1], yaw: this.yaw }); ink.state(this.jib, { drawn: this.reach })
    // trolley, rope, hook, and the slings to the corners of the sheet
    const held = open && f.open.visible && this.reach >= 1 && Math.abs(this.yaw - POINT) < 0.25, c = Math.cos(this.yaw), n = Math.sin(this.yaw), x = p.x + MAST[0] + c * this.run, z = p.z + MAST[1] - n * this.run, y = this.high + 0.08, hx = x + (held ? 0 : -n * this.sway * this.rope), hz = z - (held ? 0 : c * this.sway * this.rope), hy = y - this.rope
    const sig = this.reach < 1 ? 'none' : `${hx.toFixed(2)}${hy.toFixed(2)}${hz.toFixed(2)}${held}${(p.x + top).toFixed(2)}`
    if (sig === this.sig) return
    this.sig = sig
    if (this.reach < 1) return ink.drop(this.id + ' hook')
    const a = { px: 1.8, colour: this.agent!.colour }, w = { px: 1.2, colour: LOOK.line }, segs = [...box(0.34, 0.12, 0.3, x, y - 0.06, z, { ...a, over: 0 }), seg([x - 0.05, y, z], [hx - 0.05, hy + 0.2, hz], w), seg([x + 0.05, y, z], [hx + 0.05, hy + 0.2, hz], w), ...box(0.2, 0.18, 0.12, hx, hy + 0.04, hz, { ...a, over: 0 })]
    segs.push(...run([[hx, hy + 0.04, hz], [hx, hy - 0.06, hz], [hx + 0.07, hy - 0.12, hz], [hx + 0.02, hy - 0.19, hz], [hx - 0.06, hy - 0.15, hz]], { ...a, px: 2.4 }))
    if (held) for (const k of [-1, 1]) segs.push(seg([hx, hy - 0.12, hz], [p.x + k * (WIDE / 2 - 0.04), top + 0.02, p.z + f.open.position.z], w))
    ink.set(this.id + ' hook', 0, segs)
  }
  end() {
    if (this.over) return
    this.over = true
    const { ink } = this.works.ctx
    for (const k of [' mast', ' jib', ' hook']) ink.drop(this.id + k)
    ink.free(this.mast); ink.free(this.jib)
  }
}

/** A file changed since the page opened: its clouds. */
interface Changed {
  f: Building
  names: Map<string, { n: number; colour: string }>
  slot: number
  p: number // how much is drawn
  seen: Set<string>
  sig: string
  n: number // of the last edit
  latest: Set<string>
  keys?: Set<string>
  print?: { x: number; z: number }
}
/** Who names what was changed, for the parts list. */
export interface Callers { f: Building; by: string[]; list: { n: number; path: string; floor: string; name?: string }[]; more: number }
/** A line and when it is drawn. */
interface Run { pts: Spot[]; from: number; to: number }
/** The disc behind a number. */
interface Balloon { at: THREE.Vector3; R: number; from: number }
interface Leaders { slot: number; t: number; heads: Run[]; discs: Balloon[]; keys: string[]; stay: number }
/** A stamp on its way down. quiet: only its print. */
interface Stamped extends Print { key: string; rows: PrintRow[]; wait?: number; quiet?: boolean }
type Drop = Stamped & { t: number; wait: number; yaw: number; hit?: boolean; body?: Tool | null }
/** A building being rubbed out. */
interface Falling { f: Building; t: number; x: number; z: number; top: number; w: number; slot: number; rubber: Tool | null; k?: number }

export class Works {
  ctx: Ctx
  now: number
  records: Map<string, Changed>
  callers: Callers | null
  ghosts: Map<string, { x: number; z: number; slot: number }>
  cuts: Cut[]
  cranes: Crane[]
  drops: Drop[]
  falling: Falling[]
  jolts: { x: number; z: number; t: number; power: number }[]
  lines: WeakMap<Building, string[]>
  plane!: THREE.PlaneGeometry
  shade!: Shade
  crumbs!: Crumbs
  prints!: Prints
  discs!: THREE.InstancedMesh
  shots!: { wait: number; run: () => void }[]
  stamps!: Pool
  erasers!: Pool
  pencils!: Pool
  on!: Listeners
  leaders?: Leaders | null
  vacant!: Building | null
  dots!: boolean
  looked?: number
  constructor(ctx: Ctx) {
    this.ctx = ctx; this.now = 0
    this.records = new Map() // path -> { f, n, names: floor name -> { n, colour }, ... }: every file changed while the sheet has been open
    this.callers = null // { f, by, list: [{ n, path, floor, name }], more } for the parts list, while the leaders show
    this.ghosts = new Map(); this.cuts = []; this.cranes = []; this.drops = []; this.falling = []; this.jolts = []; this.lines = new WeakMap()
    if (!ctx.ink) return
    this.plane = new THREE.PlaneGeometry(1, 1)
    this.shade = new Shade(ctx.scene); this.crumbs = new Crumbs(ctx.scene); this.prints = new Prints(ctx.scene, ctx.renderer)
    this.discs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: LOOK.cotton, toneMapped: false }), NUMBERED); this.discs.frustumCulled = false; this.discs.visible = false; ctx.scene.add(this.discs)
    this.shots = []
    const s = shapes(); this.stamps = new Pool(ctx.scene, s.stamp, STAMPS); this.erasers = new Pool(ctx.scene, s.eraser, 4); this.pencils = new Pool(ctx.scene, s.pencil, 2)
    Dividers.kit = { ink: ctx.ink, sound: ctx.sound, shade: this.shade }
    this.on = { town: (e) => this.town(e.world), layout: () => this.layout(), edit: (e) => this.edit(e), landed: (e) => this.landed(e), gone: (e) => this.gone(e), done: (e) => this.done(e), command: (e) => this.command(e), split: (e) => this.split(e), open: () => ctx.sound.rustle(), leave: ({ agent }) => { for (const c of this.cranes) if (c.agent === agent) c.last = Math.min(c.last, this.now - IDLE + 4) } }
  }
  // is any of this still moving? (for whatever only happens when nothing else does)
  get active() { return !!(this.cuts.length || this.cranes.length || this.drops.length || this.falling.length || this.leaders) }

  town(world: World) {
    const { ink } = this.ctx
    for (const c of [...this.cuts, ...this.cranes]) c.end()
    for (const r of this.records.values()) ink.free(r.slot)
    for (const g of this.ghosts.values()) ink.free(g.slot)
    for (const d of this.falling) { ink.drop('void ' + d.f.path); ink.free(d.slot); this.erasers.give(d.rubber) }
    for (const d of this.drops) this.stamps.give(d.body)
    this.unlead(); this.records.clear(); this.ghosts.clear(); this.prints.clear(); this.crumbs.clear()
    this.cuts = []; this.cranes = []; this.drops = []; this.falling = []; this.jolts = []; this.shots = []
    for (const f of world.files.values()) this.lines.set(f, f.lines)
    // a file that goes leaves its place empty, so that nothing else has to move: the sheet keeps its shape until a file is added
    const lay = world.layout
    world.layout = () => {
      const lost = this.vacant; this.vacant = null
      if (lost && [...world.files.values()].every((f) => f.pos) && world.districts.get(lost.folder)?.files.some((f) => world.files.has(f.path))) {
        for (const d of world.districts.values()) d.files = d.files.filter((f) => world.files.has(f.path))
        world.laid = true; world.imports = null; (world as Drawing).paperDue = true
      } else lay.call(world)
    }
  }
  layout() { // buildings may have moved
    this.unlead()
    const files = [...this.ctx.world().files.values()]
    for (const [path, g] of this.ghosts) if (files.some((f) => Math.abs(f.pos.x - g.x) < 4 && Math.abs(f.pos.z - g.z) < 4)) this.lay(path)
    for (const path of this.prints.keys.keys()) { const f = this.ctx.world().files.get(path), r = this.records.get(path); if (f && r?.print && Math.hypot(r.print.x - f.pos.x, r.print.z - f.pos.z) > 0.5) this.prints.drop(path) }
  }

  // ---- an edit arrives
  edit({ f, agent, added, lost, fresh, bulk, n }: News['edit']) {
    const was = this.lines.get(f); this.lines.set(f, f.lines)
    if (this.ghosts.has(f.path)) this.lay(f.path)
    if (bulk) return
    this.unlead()
    const r = this.records.get(f.path) ?? { f, names: new Map(), slot: this.ctx.ink.slot(), p: 1, seen: new Set(), sig: '' } as unknown as Changed
    r.f = f; r.n = n; r.latest = new Set(); this.records.set(f.path, r)
    if (!fresh) for (const q of f.tower.floors) if (added.some((i) => i >= q.from && i < q.to) || (f.gone && f.gone.line >= q.from && f.gone.line <= q.to)) { if (r.latest.size < 12) r.latest.add(q.name); r.names.set(q.name, { n, colour: agent?.colour ?? LOOK.line }) }
    if (!fresh && was && lost.length) {
      for (const c of this.cuts) if (c.f === f) c.end()
      const groups = this.taken(was, f, added)
      if (groups.length) this.cuts.push(new Cut(this, f, groups, lost.length))
    }
    if (agent) {
      let c: Crane | null | undefined = this.cranes.find((q) => q.agent === agent && !q.dying)
      if (c && c.f !== f) { c.dying = true; c = null }
      if (!c && this.cranes.filter((q) => !q.dying).length < 6 && !this.cranes.some((q) => q.f === f && !q.dying)) this.cranes.push((c = new Crane(this, f, agent)))
      if (c) c.last = this.now
    }
  }
  // which lines went, and where they were: the old lines, less the ones that are still there
  taken(was: string[], f: Building, added: number[]) {
    const fresh = new Set(added), groups: Group[] = []
    let i = 0, g: Group | null = null
    for (let j = 0; j <= f.lines.length; j++) {
      if (j < f.lines.length && fresh.has(j)) continue
      let at = j; while (at > 0 && fresh.has(at - 1)) at--
      while (i < was.length && (j === f.lines.length || was[i] !== f.lines[j])) { if (!g || g.first + g.lines.length !== i) groups.push((g = { at, first: i, lines: [], was: { path: f.path, lines: was } })); g.lines.push(was[i++]) }
      i++; g = null
    }
    return groups
  }

  // ---- clouds and their deltas
  clouds(dt: number) {
    const { ink, letters } = this.ctx
    for (const [path, r] of this.records) {
      const f = r.f, p = f.node.position
      if (!f.tower || !r.slot) continue
      ink.move(r.slot, { x: p.x, y: p.y, z: p.z, sy: f.grow })
      if (r.p < 1) { r.p = Math.min(1, r.p + dt / 0.95) }
      ink.state(r.slot, { drawn: 0.02 + 0.98 * r.p })
      const list = r.names.size && !f.typing ? f.tower.floors.filter((q) => r.names.has(q.name) && !q.open && !q.hidden) : [], sig = list.map((q) => q.name + q.y.toFixed(2) + q.h.toFixed(2) + r.names.get(q.name)!.n).join() + r.n
      if (sig === r.sig) continue
      r.sig = sig
      const segs: Seg[] = [], keys = new Set<string>()
      let start = false
      list.forEach((q, i) => {
        const e = r.names.get(q.name), now = r.latest.has(q.name) && e!.n === r.n, mark = q.name + e!.n, plot = now && !r.seen.has(mark), colour = now ? e!.colour : LOOK.line2, o = { px: now ? 2.2 : 1.4, colour, from: 0, to: plot ? 0.75 : 0 }
        if (plot) { start = true; r.seen.add(mark) }
        const y = q.y + q.h / 2; segs.push(...scallops({ w: q.w + 0.22, h: q.h + 0.07, y, z: 0.07 }, o))
        const x = q.w / 2 + 0.72, k = 0.33, late = { ...o, from: plot ? 0.75 : 0, to: plot ? 0.9 : 0 }
        segs.push(...run([[x - k, y - 0.24, 0.07], [x + k, y - 0.24, 0.07], [x, y + 0.36, 0.07], [x - k, y - 0.24, 0.07]], late))
        const key = `delta ${path} ${i}`; keys.add(key)
        letters.put(key, r.slot, String(e!.n), { at: [x, y - 0.18, 0.08], size: e!.n > 9 ? 0.32 : 0.42, colour, align: 'center', weight: 1, order: [plot ? 0.9 : 0, plot ? 0.95 : 0] })
      })
      ink.set('cloud ' + path, r.slot, segs)
      for (const k of r.keys ?? []) if (!keys.has(k)) letters.drop(k)
      r.keys = keys
      if (start) { r.p = 0; ink.state(r.slot, { drawn: 0.02 }) }
    }
  }
  forget(path: string) {
    const r = this.records.get(path)
    if (!r) return
    this.ctx.ink.drop('cloud ' + path); for (const k of r.keys ?? []) this.ctx.letters.drop(k)
    this.ctx.ink.free(r.slot); this.records.delete(path)
  }

  // ---- who names the thing that changed: leaders out to numbered balloons
  landed({ f, agent, reached, total, by }: News['landed']) {
    this.unlead()
    if (!total || !f.tower) { this.later(0, () => (this.ctx.cam.cut = null)); return } // what was written stays in view
    const { ink, letters } = this.ctx, colour = agent?.colour ?? LOOK.line, list = reached.slice(0, NUMBERED), mine = f.tower.floors.find((q) => f.touched?.has(q.name)) ?? f.tower.floors[0], a = f.pos
    const far = Math.max(4, ...list.map(({ u }) => Math.hypot(u.pos.x - a.x, u.pos.z - a.z))), R = clamp((far + 14) * 0.021, 0.5, 2.3), high = Math.max(f.tower.top, ...list.map(({ u }) => u.tower.top)) + 2 * R + 1.4
    // out one way, then off at 45 degrees: leaders that share a street share a line, and none crosses another
    list.sort((p, q) => Math.atan2(p.u.pos.z - a.z, p.u.pos.x - a.x) - Math.atan2(q.u.pos.z - a.z, q.u.pos.x - a.x) || p.q.y - q.q.y)
    const slot = ink.slot(), at0 = (q: number) => [a.x + mine.w / 2 + 0.06, q, a.z + 0.1], segs: Seg[] = [], heads: Run[] = [], discs: Balloon[] = [], stacks = new Map<Building, number>(), o = { px: 2, colour }, keys: string[] = []
    if (!slot) return
    if (list.some(({ u }) => u !== f)) segs.push(seg(at0(mine.y + mine.h / 2), at0(high), { ...o, from: 0, to: 0.18 }))
    list.forEach(({ u, q, name }, i: number) => {
      const late = i * 0.012, k = stacks.get(u) ?? 0; stacks.set(u, k + 1)
      let mid: Spot
      if (u === f) { // in the same building: out to the side and along
        const x = a.x + f.tower.wide / 2 + 0.7 + (k % 2) * (2 * R + 0.2), y = q.y + q.h / 2, y0 = mine.y + mine.h / 2
        const pts = [at0(y0), [x + R, y0, a.z + 0.1], [x + R, y > y0 ? y - R : y + R, a.z + 0.1]]
        segs.push(...run(pts, { ...o, from: 0, to: 0.7 })); heads.push({ pts, from: 0, to: 0.7 }); mid = [x + R, y, a.z + 0.1]
        segs.push(seg([x, y, a.z + 0.1], [a.x + q.w / 2 + 0.05, y, a.z + 0.1], { ...o, from: 0.88, to: 0.95 }))
      } else {
        const x1 = u.pos.x + u.tower.wide / 2 + 0.55, z1 = u.pos.z + 0.1, [x0, , z0] = at0(0), dx = x1 - x0, dz = z1 - z0, m = Math.min(Math.abs(dx), Math.abs(dz)), y = u.tower.top + 0.5 + R + k * (2 * R + 0.15)
        const bend = Math.abs(dx) > Math.abs(dz) ? [x1 - Math.sign(dx) * m, high, z0] : [x0, high, z1 - Math.sign(dz) * m], pts = [[x0, high, z0], bend, [x1, high, z1], [x1, y + R, z1]], r = { from: 0.18 + late, to: 0.68 + late }
        segs.push(...run(pts, { ...o, ...r })); heads.push({ pts, ...r }); mid = [x1, y, z1]
        const y2 = q.y + q.h / 2, x2 = u.pos.x + q.w / 2 + 0.06
        if (!k) segs.push(seg([x1, y - R, z1], [x1, Math.min(...list.filter((e) => e.u === u).map((e) => e.q.y + e.q.h / 2)), z1], { ...o, px: 1.6, from: 0.8, to: 0.93 }))
        segs.push(seg([x1, y2, z1], [x2, y2, z1], { ...o, from: 0.93, to: 0.97 }))
        for (const s of [1, -1]) segs.push(seg([x2, y2, z1], [x2 + 0.24, y2 + s * 0.09, z1], { ...o, from: 0.97, to: 1 }))
      }
      segs.push(...run(Array.from({ length: 21 }, (_, j) => [mid[0] + Math.sin((j / 10) * Math.PI) * R, mid[1] + Math.cos((j / 10) * Math.PI) * R, mid[2]]), { ...o, px: 2.2, from: 0.68 + late, to: 0.82 + late }))
      const [w, h] = [q.w / 2 + 0.07, q.h / 2 + 0.04], c = [u.pos.x, q.y + q.h / 2, u.pos.z + 0.08]
      segs.push(...run([[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].map(([x, y]) => [c[0] + x, c[1] + y, c[2]]), { ...o, px: 1.7, from: 0.95, to: 1 })) // the floor it is found on
      discs.push({ at: V(mid[0], mid[1], mid[2] - 0.02), R, from: 0.72 + late })
      const key = 'leader ' + i; keys.push(key)
      letters.put(key, slot, String(i + 1), { at: [mid[0], mid[1], mid[2] + 0.02], size: R * 1.35, align: 'center', shift: [0, -0.35], weight: 0.5, colour: LOOK.navy, order: [0.82 + late, 0.82 + late] })
    })
    ink.state(slot, { drawn: 0 }); ink.set('leaders', slot, segs)
    this.callers = { f, by, list: list.map(({ u, q, name }, i) => ({ n: i + 1, path: u.path, floor: q.name, name })), more: total - list.length }
    this.leaders = { slot, t: -1.3, heads, discs, keys, stay: 7 }
    // a moment to read the last line, then back far enough to see all the balloons
    this.later(0, () => (this.ctx.cam.cut = null))
    this.later(1.1, () => { if (this.leaders?.slot !== slot || [...this.ctx.world().files.values()].some((q) => q.typing)) return; if (discs.some((d) => Math.hypot(d.at.x - f.pos.x, d.at.z - f.pos.z) > 14)) return /* too far apart to see from one place: stay, the list names them */; this.look([V(a.x, 0, a.z), ...discs.flatMap((d) => [d.at.clone().addScalar(R), d.at.clone().addScalar(-R)]), ...heads.flatMap((h) => h.pts.map((p) => V(...p)))], 5.6, { pitch: 0.42, yaw: 0.12, least: 15 }) })
  }
  lead(dt: number) {
    const q = this.leaders
    if (!q) return
    const { ink } = this.ctx
    if (q.t < 0 && q.t + dt >= 0) this.ctx.sound.pulse()
    q.t += dt
    if (q.t < 0) return
    const grow = 1.25, u = q.t < grow ? q.t / grow : q.t > q.stay ? 1 - (q.t - q.stay) / 0.5 : 1
    if (u <= 0) return this.unlead()
    ink.state(q.slot, { drawn: u })
    this.discs.visible = true; this.discs.count = q.discs.length
    q.discs.forEach((d, i) => { const k = clamp((u - d.from) / 0.1), s = d.R * (k < 1 ? k * (1 + 0.25 * Math.sin(k * Math.PI)) : 1); this.discs.setMatrixAt(i, M.makeScale(s, s, 1).setPosition(d.at)) }); this.discs.instanceMatrix.needsUpdate = true
    if (q.t < grow) { // the point of the pencil, ahead of each line
      const segs: Seg[] = []
      for (const h of q.heads) {
        const k = (u - h.from) / (h.to - h.from)
        if (k <= 0 || k >= 1) continue
        const parts = run(h.pts, { from: 0, to: 1 }), s = parts.find((e) => k <= e.to!) ?? parts.at(-1), v = (k - s!.from!) / (s!.to! - s!.from! || 1), p = s!.a.map((n, i) => n + (s!.b[i] - n) * v)
        segs.push(seg([p[0] - 0.09, p[1], p[2]], [p[0] + 0.09, p[1], p[2]], { px: 7, colour: LOOK.line }))
      }
      ink.set('leader points', 0, segs); this.dots = true
    } else if (this.dots) { ink.drop('leader points'); this.dots = false }
  }
  unlead() {
    const q = this.leaders
    if (!q) return
    const { ink, letters } = this.ctx
    ink.drop('leaders'); ink.drop('leader points'); for (const k of q.keys) letters.drop(k)
    ink.free(q.slot); this.discs.visible = false; this.leaders = this.callers = null
  }

  // ---- a file is deleted: crossed out, stamped, rubbed out from the roof down
  gone({ f }: News['gone']) {
    const { ink } = this.ctx, w = f.tower.wide, top = f.tower.top, x = f.pos.x, z = f.pos.z
    this.forget(f.path); this.prints.drop(f.path); this.vacant = f
    for (const c of this.cuts) if (c.f === f) c.end()
    const now = { f, t: 0, x, z, top, w, slot: ink.slot(), rubber: null }
    if (this.falling.filter((q) => q.t < 2).length > 3 || !f.slot) { this.haunt(now); this.prints.put(f.path, [['VOID', 128]], { x, z: z + 1.5, w: 3.4, yaw: 0.1, colour: LOOK.red }); ink.free(now.slot); return } // many at once: no ceremony
    this.falling.push(now)
    const o = { px: 3.2, colour: LOOK.red }, l = -w / 2 - 0.2
    ink.move(now.slot, { x, z }); ink.state(now.slot, { drawn: 0 })
    ink.set('void ' + f.path, now.slot, [seg([l, -0.0, 0.14], [-l, top + 0.25, 0.14], { ...o, from: 0, to: 0.45 }), seg([l, top + 0.25, 0.14], [-l, 0, 0.14], { ...o, from: 0.5, to: 1 })])
    this.stamp({ key: f.path, x, z: z + 1.5, w: 3.4, rows: [['VOID', 128]], colour: LOOK.red, wait: 0.5, yaw: 0.1 })
    this.look([V(x - 2.6, 0, z + 2.5), V(x + 3.4, 0, z + 2.5), V(x, top + 1, z)], 3.6, { pitch: 0.34, least: 11, yaw: 0.1, of: f })
    this.ctx.sound.strike()
  }
  fall(dt: number) {
    const { ink } = this.ctx
    for (const d of [...this.falling]) {
      d.t += dt
      const start = 1.25, span = clamp(0.7 + d.top * 0.09, 0.9, 1.7), u = clamp((d.t - start) / span)
      ink.state(d.slot, { drawn: d.t < start ? clamp(d.t / 0.42) : 1, alpha: 1 })
      d.f.leaving = d.t < start ? 1.001 : Math.max(dt * 1.5, 1 - u) // world.ts takes a building off the paper as this runs down
      if (d.t >= start && u < 1) {
        if (!d.rubber) { d.rubber = this.erasers.take(); this.ctx.sound.rub() }
        const y = d.top * (1 - u), k = (d.t - start) / 0.22, sweep = Math.sin(k * Math.PI), x = d.x + sweep * d.w * 0.42
        if (Math.floor(k) !== d.k) { d.k = Math.floor(k); this.ctx.sound.rub() }
        if (d.rubber) { d.rubber.scale.setScalar(1.9); d.rubber.position.set(x + 0.55, y + 0.3, d.z + 0.95); d.rubber.rotation.set(0, -1, 0.4 + Math.cos(k * Math.PI) * 0.16); this.shade.rod(V(x, y, d.z + 0.6), V(x + 1, y + 0.4, d.z + 1.3), 0.4, 0.5) }
        for (let i = 0; i < 4; i++) this.crumbs.drop(V(x + (Math.random() - 0.5) * 0.7, y + 0.1, d.z + 0.15 + Math.random() * 0.3), V(Math.cos(k * Math.PI) * 1.6 + Math.random() - 0.5, 0.6 + Math.random() * 1.6, 0.6 + Math.random() * 1.8), ['#cfd6d8', '#93a6b6', '#17498a', '#cf7a64', '#f3efe6'][Math.floor(Math.random() * 5)], 0.045 + Math.random() * 0.06)
        // the cross goes with what it was drawn on
        const l = -d.w / 2 - 0.2, cut = (a: Spot, b: Spot): [Spot, Spot] => { const h = d.top + 0.25, q = clamp(y / h); return a[1] < b[1] ? [a, [a[0] + (b[0] - a[0]) * q, h * q, 0.14]] : [[b[0] + (a[0] - b[0]) * q, h * q, 0.14], b] }
        ink.set('void ' + d.f.path, d.slot, [[[l, 0, 0.14], [-l, d.top + 0.25, 0.14]], [[l, d.top + 0.25, 0.14], [-l, 0, 0.14]]].map(([a, b]) => seg(...cut(a, b), { px: 3.2, colour: LOOK.red })))
      }
      if (u >= 1) { ink.drop('void ' + d.f.path); ink.free(d.slot); this.erasers.give(d.rubber); this.falling.splice(this.falling.indexOf(d), 1); if (!this.ctx.world().files.has(d.f.path)) this.haunt(d) }
    }
  }
  haunt({ f, x, z, w }: { f: Building; x: number; z: number; w: number }) { // where it stood, for the rest of the session
    const { ink, letters } = this.ctx, slot = 0, key = 'ghost ' + f.path, o = { px: 1.4, colour: LOOK.line3, style: STYLE.hidden }
    this.ghosts.set(f.path, { x, z, slot })
    ink.set(key, slot, box(w, 0, 2.4, x, 0.02, z - 1.2, o))
    letters.put(key, slot, f.name, { at: [x, 0.02, z - 0.95], size: Math.min(0.72, (w - 0.4) / this.ctx.letters.width(f.name)), mode: 'ground', align: 'center', colour: LOOK.line3, weight: 1 })
  }
  lay(path: string) { const g = this.ghosts.get(path); if (!g) return; this.ctx.ink.drop('ghost ' + path); this.ctx.letters.drop('ghost ' + path); this.prints.drop(path); this.ghosts.delete(path) }

  // ---- stamps. They come from above, hit hard, and the paper feels it
  stamp(d: Stamped) { this.drops.push({ t: 0, wait: 0, yaw: 0, ...d }) }
  done({ agent, files }: News['done']) {
    const world = this.ctx.world()
    if (!files.length) return
    this.unlead()
    for (const { f } of files) if (!f.held) f.until = world.now - 0.01 // the sheets are rolled up and put away
    const list = [...files].sort((a, b) => b.plus + b.minus - a.plus - a.minus), apart = Math.max(...list.map((e) => Math.hypot(e.f.pos.x - list[0].f.pos.x, e.f.pos.z - list[0].f.pos.z))), many = list.length > 1, wave = many ? 4.5 : 1.4 // the first from close by, then the rest from further back
    list.forEach(({ f, plus, minus }, i) => {
      const r = this.records.get(f.path), text = signed({ plus, minus }), yaw = -0.05 + (((i * 7) % 5) - 2) * 0.035, d = { key: f.path, x: f.pos.x, z: f.pos.z + (i && apart > 40 ? 1.75 : 1.5), w: i && apart > 40 ? 4.8 : 3.7, yaw, rows: [[f.fresh ? 'NEW FILE' : 'REVISED', 84], ...(text ? [[text, 58]] : [])] as PrintRow[], colour: agent.colour }
      if (r) r.print = { x: d.x, z: d.z }
      this.stamp({ ...d, wait: i ? wave + Math.min(i, STAMPS) * 0.12 : 1.4, quiet: i >= STAMPS })
    })
    const p = this.ctx.paper.frame, b = world.bounds, w = clamp((p.Q - p.L) * 0.13, 7, 12), at = new Date(), end = V(p.Q - Math.max(w / 2 + 1.4, Math.min(w * 3.2 + 1.4, (p.Q - p.L) * 0.26)) /* clear of the map in the corner, and of the title */, 0, Math.min(p.F - w / 4 - 0.6, b.max.z + 9.5)), near = list[0].f
    this.later(0, () => this.look([V(near.pos.x - 2.5, 0, near.pos.z + 3), V(near.pos.x + 3.6, 0, near.pos.z + 3), V(near.pos.x, 3.6, near.pos.z)], 2.7, { pitch: 0.5, yaw: 0.14, least: 11, of: near }))
    this.later(2.7, () => this.look([...list.flatMap(({ f }) => [V(f.pos.x - 2, 0, f.pos.z + 3), V(f.pos.x + 2, f.tower.top, f.pos.z)]), end.clone().add(V(w / 2, 0, w / 4)), end.clone().add(V(-w / 2, 0, w / 4))], 6, { pitch: 0.72, yaw: -0.1, least: 20 }))
    this.stamp({ key: '\nissued', x: end.x, z: end.z, w, yaw: 0.07, wait: wave + 0.75 + Math.min(list.length, STAMPS) * 0.12, colour: agent.colour, rows: [['ISSUED', 104], [`${files.length} FILE${files.length > 1 ? 'S' : ''} · ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, 42]] })
  }
  press(dt: number) {
    for (const d of [...this.drops]) {
      if ((d.wait -= dt) > 0) continue
      if (!d.body && !d.quiet) { d.body = this.stamps.take(); if (!d.body) { d.wait = 0.1; continue } }
      d.t += dt
      const fall = 0.42, hit = d.quiet || d.t >= fall, high = d.w * 0.95
      if (hit && !d.hit) {
        d.hit = true; this.prints.put(d.key, d.rows, d)
        if (!d.quiet) { this.ctx.sound.thud(); this.jolt(d.x, d.z, d.w / 3.7) }
      }
      if (d.quiet) { this.drops.splice(this.drops.indexOf(d), 1); continue }
      // hangs a moment, falls faster and faster, gives a little, waits, is lifted
      const u = clamp((d.t - 0.13) / (fall - 0.13)), rest = d.t - fall, lift = clamp((rest - 0.2) / 0.38), y = d.t < fall ? high * (1 - u * u * u) + (d.t < 0.13 ? 0 : 0) : lift * lift * high * 1.25, squash = rest > 0 && rest < 0.2 ? Math.exp(-rest * 16) * Math.cos(rest * 46) * 0.16 : 0, size = d.w * smooth(d.t / 0.13) * (1 - smooth((lift - 0.7) / 0.3)), b = d.body
      b!.position.set(d.x, 0.02 + y, d.z); b!.scale.set(size * 0.52 * (1 + squash * 0.5), size * 0.52 * (1 - squash), size * 0.52 * (1 + squash * 0.5))
      b!.rotation.set(0, d.yaw, 0); b!.rotateX((d.t < fall ? (1 - u) * 0.2 : -lift * 0.34)); b!.rotateZ(d.t < fall ? (1 - u) * -0.1 : lift * 0.12)
      const c = Math.cos(d.yaw) * d.w * 0.4, n = Math.sin(d.yaw) * d.w * 0.4, dark = 0.75 * smooth(d.t / 0.13) * (1 - lift), wide = d.w * (0.3 + 0.12 * (y / high))
      if (dark > 0.02) this.shade.rod(V(d.x - c + y * 0.3, 0, d.z + n - y * 0.2), V(d.x + c + y * 0.3, 0, d.z - n - y * 0.2), wide, dark * (1 - 0.55 * (y / (high * 1.3))))
      if (lift >= 1) { this.stamps.give(b); this.drops.splice(this.drops.indexOf(d), 1) }
    }
  }
  jolt(x: number, z: number, power = 1) { if (!CALM) this.jolts.push({ x, z, t: 0, power }) }
  shake(dt: number) { // a wave through the paper: what stands near the blow hops, what is further off hops later and less
    if (!this.jolts.length) return
    for (const j of this.jolts) j.t += dt
    this.jolts = this.jolts.filter((j) => j.t < 0.9)
    for (const f of this.ctx.world().files.values()) {
      let y = 0
      for (const j of this.jolts) { const d = Math.hypot(f.pos.x - j.x, f.pos.z - j.z); if (d > 17) continue; const t = j.t - d * 0.016; if (t > 0 && t < 0.5) y += Math.max(0, Math.sin(t * 17) * Math.exp(-t * 7)) * 0.34 * j.power * Math.exp(-d / 7) }
      f.node.position.y = Math.min(0.4, y)
    }
  }
  // the circles an agent draws while a command runs are worth a look from above
  command({ agent }: News['command']) { this.later(0, () => { // by then it knows which file it goes to
    const world = this.ctx.world(), f = agent.bot.file
    if (!f?.pos || agent.state !== 'run' || [...world.files.values()].some((q) => q.typing || (q.marks.size && world.now - Math.max(...q.marks.values()) < 5)) || this.now - (this.looked ?? -99) < 15) return
    this.looked = this.now; if (!f.held) f.until = Math.min(f.until ?? 0, world.now)
    this.look([V(f.pos.x + 0.2, 0, f.pos.z + 4.2), V(f.pos.x + 5.3, 0, f.pos.z + 4.2), V(f.pos.x + 2.7, 2.6, f.pos.z + 1)], 4.6, { pitch: 0.5, least: 9, yaw: 0.14, of: f }); if (this.ctx.cam.cut) this.ctx.cam.cut.agent = agent
  }) }
  // a helper climbs out of the one that sends it: look at where they stand, not at their labels
  split({ boss }: News['split']) {
    if (!boss?.bot.goal) return
    this.later(0, () => { const g = boss.bot.goal; this.look([V(g.x - 2.6, 0, g.z + 0.4), V(g.x + 2.6, 0, g.z + 0.4), V(g.x, 4.1, g.z)], 2.6, { pitch: 0.17, yaw: 0.08, least: 8, of: boss.bot.file ?? null }) })
  }

  // ---- the camera, while it follows: a place from which all of these are in the frame
  later(wait: number, run: () => void) { this.shots.push({ wait, run }) }
  look(points: THREE.Vector3[], seconds: number, { pitch, yaw, least, of = null }: { pitch: number; yaw: number; least: number; of?: Building | null }) {
    const { cam, eye } = this.ctx
    if (cam.mode !== 'follow') return
    const turn = yaw + seconds * 0.025, back = V(Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(turn) * Math.cos(pitch)), right = V(Math.cos(turn), 0, -Math.sin(turn)), up = back.clone().cross(right), tall = Math.tan((eye.fov * Math.PI) / 360), wide = tall * eye.aspect
    const at = points.reduce((s, p) => s.add(p), V()).divideScalar(points.length)
    let dist = least
    for (let k = 0; k < 6; k++) {
      const seen = points.map((p) => { const v = p.clone().sub(at); return [v.dot(right), v.dot(up), v.dot(back)] })
      dist = Math.max(least, ...seen.map(([x, y, z]) => z + Math.max(Math.abs(x) / (wide * 0.84), Math.abs(y) / (tall * 0.76))))
      const xs = seen.map(([x, , z]) => x / (dist - z)), ys = seen.map(([, y, z]) => y / (dist - z))
      at.addScaledVector(right, ((Math.max(...xs) + Math.min(...xs)) / 2) * dist * 0.8).addScaledVector(up, ((Math.max(...ys) + Math.min(...ys)) / 2) * dist * 0.8)
    }
    cam.cut = { at, dist: Math.min(165, dist), pitch, yaw, of, until: cam.clock + seconds }
  }

  update(dt: number) {
    const world = this.ctx.world()
    if (!world || !this.ctx.ink) return
    this.now += dt
    for (const s of [...this.shots]) if ((s.wait -= dt) <= 0) { this.shots.splice(this.shots.indexOf(s), 1); s.run() }
    const shot = this.ctx.cam.cut
    if (shot?.agent?.state === 'run' && this.now - this.looked! < 12) shot.until = Math.max(shot.until, this.ctx.cam.clock + 0.4) // for as long as it goes on, within reason
    this.shade.flush() // what the agents asked for since the last frame, and these
    for (const c of this.cuts) c.update(dt)
    this.cuts = this.cuts.filter((c) => !c.over)
    for (const c of this.cranes) { c.update(dt); if (!c.over && !c.dying && c.t < 0.5 && c.f.roll < 0.1 && c.f.shown !== null) c.f.roll = 0 } // the sheet is let go once the crane has it
    this.cranes = this.cranes.filter((c) => !c.over)
    this.clouds(dt); this.lead(dt); this.fall(dt); this.press(dt); this.shake(dt); this.crumbs.update(dt)
  }
}
