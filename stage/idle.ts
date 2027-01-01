// What the drawing does by itself when nobody is working on it: field notes, the exposure lamp, the redraw, and the air in the room.
// Whatever it says is counted from the repo (facts.ts). Whatever an agent does wins: everything here stops at once.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { STYLE, run, seg } from './ink.ts'
import { HATCH } from './fill.ts'
import { day } from './facts.ts'
import { CALM } from './instruments.ts'
import type { Drawing } from './world.ts'
import type { Fact } from './facts.ts'
import type { Building, Ctx, Listeners, OnStage, Seg, Spot } from './types.ts'

const REST = 8, NOTE = { every: [22, 32] as const, alone: 18, plot: 1.15, hold: 4, rub: 0.45, again: 12 } // seconds nobody works before it starts; the field notes; how many different ones before one may come back
const LAMP = { first: 90, every: 210, takes: 7 }, REDRAW = { first: 240, every: 600, sink: 1.5, draws: 10, back: 0.35 }
const TALLER = 1.2 // how much the elevation is stretched, as in paper.ts
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (u: number) => { u = clamp(u); return u * u * (3 - 2 * u) }
const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a)
const works = () => (globalThis as OnStage).town?.crew[0]

// three branches outside the window, as shadows: one in each colour channel, so that each can move by itself
function branches() {
  const S = 1024, layers = [0, 1, 2].map((k) => {
    const g = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d')!
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round'; g.filter = `blur(${[2.5, 5, 3.5][k]}px)`
    let n = 7 + k * 13; const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647
    const leaf = (x: number, y: number, a: number, l: number) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.3, -l * 0.26, l * 0.72, -l * 0.2, l, 0); g.bezierCurveTo(l * 0.72, l * 0.2, l * 0.3, l * 0.26, 0, 0); g.fill(); g.restore() }
    const twig = (x: number, y: number, a: number, long: number, thick: number) => {
      const steps = Math.round(long / 26)
      for (let i = 0; i < steps; i++) { const nx = x + Math.cos(a) * 26, ny = y + Math.sin(a) * 26; g.lineWidth = Math.max(2, thick * (1 - i / steps)); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (rnd() - 0.46) * 0.14; if (i) leaf(x, y, a + (i % 2 ? 1 : -1) * (0.55 + rnd() * 0.5), 50 + rnd() * 34); if (thick > 6 && i % 5 === 3) twig(x, y, a + (rnd() < 0.5 ? 1 : -1) * 0.7, long * 0.45, thick * 0.55) }
      leaf(x, y, a, 62)
    }
    twig(-20, [150, 470, 790][k], [0.22, -0.02, -0.2][k], [640, 760, 560][k], 11)
    return g.getImageData(0, 0, S, S).data
  })
  const out = new Uint8Array(S * S * 4)
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = layers[c][i * 4]
  const t = new THREE.DataTexture(out, S, S); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

/** A field note on the sheet. out: it is being rubbed out. */
interface Note { t: number; f: Building; q: Fact; size: number; at: Spot; hot: string; said: string | null; out: boolean }
/** The town drawn again in the order it was committed. */
interface Redraw { t: number; back: number | null; list: { f: Building; at: number }[]; said: string; close: boolean }

export class Idle {
  quiet: number
  ctx: Ctx
  time: number
  still: number
  pool: { f: Building; said: Fact[] }[]
  told: Building[]
  note: Note | null
  nextNote: number
  nextLamp: number
  lamp: { t: number; out: number | null } | null
  nextDraw: number
  redraw: Redraw | null
  slot: number
  leaves: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  caps: THREE.Mesh[]
  glow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  fall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  rig: THREE.Group
  tube: THREE.Mesh
  on: Listeners
  asked?: number
  kinds?: string[]
  constructor(ctx: Ctx) {
    const { scene, ink } = ctx
    this.ctx = ctx; this.time = 0; this.quiet = 0; this.still = 0; this.pool = []; this.told = []; this.note = null; this.nextNote = 1; this.nextLamp = LAMP.first - REST; this.lamp = null; this.nextDraw = REDRAW.first - REST; this.redraw = null; this.slot = ink.slot()
    // sunlight through a window, with leaves in it. From above it lies over the whole town; from near by only on the paper, behind
    // everything, so that it never touches the code
    const map = { value: branches() }, t = { value: 0 }, plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.leaves = [false, true].map((over) => new THREE.Mesh(plane, new THREE.ShaderMaterial({
      transparent: over, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map, t, amount: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map; uniform float t, amount; varying vec2 u;
vec2 sway(vec2 p, vec2 root, float a){ p -= root; a *= .4 + length(p) * 1.5; float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y) + root; }
void main(){
  float gust = .35 + .65 * smoothstep(.2, 1., sin(t * .37) * .6 + sin(t * .91) * .4);
  float a = texture2D(map, sway(u, vec2(0., .15), (.07 * sin(t * .8) + .03 * sin(t * 2.3)) * gust)).r, b = texture2D(map, sway(u, vec2(0., .46), (.06 * sin(t * .66 + 1.7) + .025 * sin(t * 2.9)) * gust)).g, c = texture2D(map, sway(u, vec2(0., .77), (.08 * sin(t * .73 + 3.1) + .03 * sin(t * 2.6)) * gust)).b;
  // two panes of a tall window, thrown slantwise across the table
  vec2 w = vec2(u.x + (u.y - .5) * .34 - .1, u.y); float pane = 0.;
  for (int i = 0; i < 2; i++) for (int j = 0; j < 3; j++) { vec2 d = abs(w - vec2(.17 + .37 * float(i), .2 + .3 * float(j))) - vec2(.165, .132); pane = max(pane, smoothstep(.016, -.016, max(d.x, d.y))); }
  float leaf = max(a, max(b, c)), sun = pane * (1. - leaf * .92);
  gl_FragColor = vec4(vec3(.25, .24, .185) * sun, leaf * .3 * smoothstep(1., .72, u.x)) * amount;
}` })))
    this.leaves.forEach((m, i) => { m.renderOrder = i ? 5 : -4; m.frustumCulled = false; m.visible = false; scene.add(m) })
    // the lamp itself: a glass tube in brass sockets, carried across above the roofs
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 20, 1).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff7df', toneMapped: false })), brass = new THREE.MeshStandardMaterial({ color: '#c89b4a', metalness: 0.9, roughness: 0.3 })
    this.caps = [-1, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2, 24).rotateX(Math.PI / 2), brass))
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { on: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; vec4 a = modelViewMatrix * vec4(0., 0., position.y, 1.), b = modelViewMatrix * vec4(0., 0., position.y + .01, 1.); vec2 d = normalize(b.xy / b.z - a.xy / a.z); a.xy += vec2(-d.y, d.x) * position.x * 9.; gl_Position = projectionMatrix * a; }',
      fragmentShader: 'uniform float on; varying vec2 u; void main(){ float d = abs(u.x); gl_FragColor = vec4(vec3(1., .93, .74) * (exp(-d * d * 40.) * .9 + exp(-d * 4.) * .5) * (1. - d) * on * smoothstep(1., .97, abs(u.y)), 1.); }' }))
    glow.frustumCulled = false; this.glow = glow
    // the light that falls from it, thinning out towards the paper
    this.fall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0).rotateY(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: glow.material.uniforms,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float on; varying vec2 u; void main(){ gl_FragColor = vec4(vec3(.62, .8, 1.) * .3 * on * u.y * u.y * smoothstep(0., .03, u.x) * smoothstep(1., .97, u.x), 1.); }' }))
    this.rig = new THREE.Group(); this.rig.add(tube, glow, this.fall, ...this.caps); this.tube = tube; this.rig.visible = false; scene.add(this.rig)

    const stir = () => this.stir()
    this.on = { town: () => { this.stop(true); this.quiet = 0; this.pool = []; this.told = [] }, layout: () => this.place(), edit: stir, gone: stir, split: stir, leave: stir, command: stir, agent: ({ agent }) => { if (agent.state !== 'done') stir() } }
    const hand = () => { this.still = 0; if (this.redraw) this.cancel() }
    const view = ctx.renderer.domElement
    view.addEventListener('pointerdown', hand); view.addEventListener('wheel', hand, { passive: true }); addEventListener('keydown', hand)
  }
  // somebody is at work: put everything back
  stir() { this.quiet = 0; this.stop() }
  stop(now = false) {
    if (this.lamp) { this.lamp.out = 0.3 }
    if (this.note && !this.note.out) this.note.t = Math.max(this.note.t, NOTE.plot + NOTE.hold)
    if (this.redraw) { if (now) { this.redraw = null; const w = this.ctx.world(); if (w) w.sheet = null; this.ctx.ui.asof?.(null); this.ctx.letters.drop('as of') } else this.cancel() }
    if (now) { this.wipe(); this.lamp = null; this.rig.visible = false; this.ctx.ink.lamp.set(0, 6, 0, 0) }
  }
  place() {
    const s = this.ctx.paper.size
    if (!s) return
    const w = (s.x1 - s.x0) * 0.56, d = s.z1 - this.ctx.paper.back; for (const m of this.leaves) { m.scale.set(w, 1, d); m.position.set(s.x0 + w / 2, 0.004, this.ctx.paper.back + d / 2) }
  }

  update(dt: number) {
    const { ctx } = this, world = ctx.world()
    if (!world?.laid || !ctx.paper.size) return
    this.time += dt; this.still += dt
    const busy = ctx.busy() || !!works()?.active || [...world.files.values()].some((f) => f.typing)
    this.quiet = busy ? 0 : this.quiet + dt
    // the air in the room, always
    if (LOOK.weather && !CALM) {
      ctx.paper.uniforms.lift.value = 0.45 * (0.5 - 0.5 * Math.cos((this.time / 14) * Math.PI * 2))
      const sun = smooth((world.now - 3) / 4) * (0.72 + 0.28 * Math.sin(this.time * 0.23)), high = smooth((ctx.eye.position.y - 22) / 22)
      this.leaves.forEach((m, i) => { const u = m.material.uniforms; u.t.value = this.time; u.amount.value = sun * (i ? high : 1 - high); m.visible = u.amount.value > 0.01 })
    }
    const idle = this.quiet > REST && world.now > REST, open = ctx.cam.mode !== 'read'
    // long after the last agent has finished, step back and look at the whole sheet. The next edit is followed as before
    if (this.quiet > 25 && this.still > 25 && ctx.cam.mode === 'follow' && !ctx.cam.touched) ctx.cam.set('overview')
    this.gather(world)
    if (this.redraw) this.redrawing(dt, world)
    else if (this.lamp) this.shine(dt)
    if (this.note) this.show(dt, world)
    if (!idle || this.redraw || !open) return
    this.nextLamp -= dt; this.nextDraw -= dt; this.nextNote -= dt
    if (this.nextDraw <= 0 && !this.lamp && !this.note && this.still > 20 && ctx.cam.mode === 'overview' && !CALM && this.history(world)) { this.nextDraw = REDRAW.every; return }
    if (this.nextDraw <= 0 && this.note && this.still > 20 && ctx.cam.mode === 'overview') return // wait for the note to go
    if (this.nextLamp <= 0 && !CALM) { this.nextLamp = LAMP.every; this.lamp = { t: 0, out: null }; return }
    if (this.nextNote <= 0 && !this.note) this.nextNote = this.begin(world) ? (ctx.links.curves.length < 10 ? NOTE.alone : between(NOTE.every)) : 1
  }

  // ---- field notes: one true sentence about one building
  gather(world: Drawing) { // looked up one file at a time, so that no frame has to wait for it
    if (this.pool.length > 14 || this.time - (this.asked ?? 0) < 0.35) return
    this.asked = this.time
    const files = [...world.files.values()].filter((f) => f.tower && !f.soon && !this.pool.some((p) => p.f === f) && !this.told.includes(f))
    if (!files.length) return
    const { links, facts } = this.ctx, users = (f: Building) => links.users.get(f.path)?.size ?? 0, r = Math.random()
    const f = r < 0.2 ? files.reduce((m, q) => (users(q) > users(m) ? q : m)) : r < 0.35 ? files.reduce((m, q) => (q.lines.length > m.lines.length ? q : m)) : r < 0.5 ? files.reduce((m, q) => ((q.born ?? 0) > (m.born ?? 0) ? q : m)) : files[Math.floor(Math.random() * files.length)]
    const said = facts.facts(f, links, world).filter((q) => q.kind !== 'floors').sort((a, b) => b.weight - a.weight)
    if (said.length) this.pool.push({ f, said: said.slice(0, 3) })
  }
  begin(world: Drawing) {
    const { cam, eye, letters, ink, fill, paper } = this.ctx, far = cam.mode === 'overview' || cam.dist > 45
    const fit = this.pool.filter((p) => world.files.get(p.f.path) === p.f && p.f !== world.noted && p.f.shown === null && (far || (p.f.pos.distanceTo(eye.position) < 42 && new THREE.Vector3(p.f.pos.x, 2, p.f.pos.z).project(eye).toArray().every((v, i) => Math.abs(v) < (i ? 0.9 : 0.6)))))
    if (!fit.length) { if (this.pool.length > 14) this.pool.splice(0, 5); return false }
    const recent = this.kinds ?? [], worth = fit.flatMap((p) => p.said.map((q) => ({ p, q, w: q.weight ** 2 * (q.kind === 'lines' && p.said.length > 1 ? 0 : 1) * (recent.includes(q.kind) ? 0.12 : 1) })))
    let r = Math.random() * worth.reduce((s, e) => s + e.w, 0); const { p, q } = worth.find((e) => (r -= e.w) <= 0) ?? worth[0]
    this.pool.splice(this.pool.indexOf(p), 1); this.kinds = [q.kind, ...recent].slice(0, 3)
    this.told = [p.f, ...this.told].slice(0, Math.min(NOTE.again, Math.max(0, world.files.size - 1)))

    const f = p.f, { top, wide } = f.tower, x = f.pos.x, z = f.pos.z, ppu = (eye.projectionMatrix.elements[5] * innerHeight * 0.5) / eye.position.distanceTo(f.pos), size = clamp(12 / 0.7 / ppu, 0.3, 3.8), small = size * 0.62, pad = size * 0.6
    const hot = { untested: LOOK.gold, todo: LOOK.gold, tested: LOOK.mint }[q.kind] ?? LOOK.line, name = f.path.length > 44 ? '…' + f.path.slice(-43) : f.path
    const w = Math.max(letters.width(q.text, size), letters.width(name, small)) + pad * 2, h = size * 2.35, s = x > (world.bounds.min.x + world.bounds.max.x) / 2 ? -1 : 1, px = x + s * (wide / 2 + size * 1.1), l = s > 0 ? px : px - w, m = l + w / 2
    // high enough that nothing in front of it is in the way
    const slope = Math.tan(Math.max(0.05, letters.pitch)); let y = top + size * 1.3
    for (const g of world.files.values()) if (g !== f && g.tower && g.pos.z > z && Math.abs(g.pos.x - m) < w / 2 + 2) y = Math.max(y, g.tower.top + 1.2 - (g.pos.z - g.tower.floors.at(-1)!.d - z) * slope)
    y = Math.min(y, top + size * 5)
    const zf = z + 0.12, tint = { colour: hot }, k = size * 0.55, segs: Seg[] = []
    // the building again, in a heavy line whose ends run on past its corners
    const W = wide / 2 + 0.1, D = f.tower.floors.at(-1)!.d
    for (const X of [-W, W]) segs.push(seg([x + X, -0, zf], [x + X, top + k, zf], { ...tint, px: 2.6, from: 0, to: 0.16 }))
    segs.push(seg([x - W - k, top + 0.04, zf], [x + W + k, top + 0.04, zf], { ...tint, px: 2.6, from: 0.08, to: 0.24 }), seg([x - W - k, 0.03, zf], [x + W + k, 0.03, zf], { ...tint, px: 2.6, from: 0, to: 0.16 }))
    segs.push(seg([x + W, top + 0.04, zf + k], [x + W, top + 0.04, z - D - k], { ...tint, px: 2, from: 0.1, to: 0.26 }), seg([x - W, top + 0.04, zf + k], [x - W, top + 0.04, z - D - k], { ...tint, px: 2, from: 0.1, to: 0.26 }))
    // out of its corner at 45 degrees, up, and along under the words
    segs.push(...run([[x + s * W, top + 0.04, zf], [px, Math.min(y, top + 0.04 + Math.abs(px - x - s * W)), zf], [px, y, zf + size * 0.5]], { ...tint, px: 2, from: 0.2, to: 0.42 }))
    const zb = zf + size * 0.5 // the board stands a little in front, clear of the names behind it
    segs.push(...run([[l, y, zb], [l + w, y, zb], [l + w, y + h, zb], [l, y + h, zb], [l, y, zb]], { px: 2, colour: hot, from: 0.36, to: 0.52 }))
    // where the same building is on the elevation at the back
    const { foot, zw } = paper.size, H = top * TALLER, base = paper.back, up: Spot[] = []
    if (z - D < base + 90 && eye.position.z > zw) {
      for (let i = 0; i <= 8; i++) { const c = paper.map(x, base - 7 * (Math.PI / 2) * (i / 8)); up.push([c[0], Math.max(0.03, c[1]), c[2] + 0.12]) }
      segs.push(...run([[x, 0.03, z - D], ...up, [x, foot, zw + 0.12]], { px: 2, style: STYLE.hidden, colour: hot, from: 0.12, to: 0.62 }))
      segs.push(...run([[x - W, foot, zw + 0.12], [x - W, foot + H, zw + 0.12], [x + W, foot + H, zw + 0.12], [x + W, foot, zw + 0.12], [x - W, foot, zw + 0.12]], { px: 3.2, colour: hot, from: 0.6, to: 0.9 }))
      for (let v = 0.7; v < H + wide; v += 1.1) { const a = [Math.max(-W, W - v), Math.max(0, v - 2 * W)], b = [Math.min(W, W - v + H), 0]; b[1] = v - (W - b[0]); if (b[1] > a[1] && v - (W - a[0]) >= 0) segs.push(seg([x + a[0], foot + (v - (W - a[0])), zw + 0.11], [x + b[0], foot + Math.min(H, b[1]), zw + 0.11], { px: 1.2, colour: hot, from: 0.75, to: 0.95 })) }
    }
    ink.state(this.slot, { drawn: 0, alpha: 1 }); ink.set('field note', this.slot, segs)
    fill.set('field note', this.slot, [{ x: m, y, z: zb - 0.08, w, h, d: 0.1, tone: LOOK.blueDeep, hatch: HATCH.flat, order: 0.36 }])
    letters.put('field name', this.slot, name, { at: [l + pad, y + h - small * 1.12, zb + 0.04], size: small, colour: LOOK.line2, order: [0.5, 0.7] })
    this.note = { t: 0, f, q, size, at: [l + pad, y + size * 0.46, zb + 0.04], hot, said: null, out: false }
    return true
  }
  show(dt: number, world: Drawing) {
    const n = this.note, { ink, letters } = this.ctx
    n!.t += dt
    if (world.files.get(n!.f.path) !== n!.f || n!.f.pos.distanceToSquared(n!.f.node.position) > 1) n!.t = Math.max(n!.t, NOTE.plot + NOTE.hold)
    const left = n!.t - NOTE.plot - NOTE.hold, u = left > 0 ? 1 - left / NOTE.rub : smooth(n!.t / NOTE.plot)
    if (u <= 0) return this.wipe()
    ink.state(this.slot, { drawn: u })
    // the figure counts up to what is true
    const v = n!.q.value, now = v ? Math.round(v * (1 - (1 - clamp((n!.t - 0.45) / 1.1)) ** 3)) : 0, text = v ? n!.q.text.replace(v.toLocaleString('en-US'), now.toLocaleString('en-US')) : n!.q.text
    if (text !== n!.said) { n!.said = text; letters.put('field text', this.slot, text, { at: n!.at, size: n!.size, colour: n!.hot, weight: 1.6, order: [0.45, 0.85] }) }
  }
  wipe() { const { ink, fill, letters } = this.ctx; ink.drop('field note'); fill.drop('field note'); letters.drop('field name'); letters.drop('field text'); this.note = null }

  // ---- the exposure lamp: a bar of light goes over the sheet, and under it you see through the walls
  shine(dt: number) {
    const { ink, paper, world } = this.ctx, l = this.lamp, s = paper.size, wide = clamp((s.x1 - s.x0) * 0.05, 3, 9)
    l!.t += dt; if (l!.out !== null) l!.out -= dt
    const u = l!.t / LAMP.takes, on = smooth(l!.t / 0.5) * smooth((LAMP.takes - l!.t) / 0.5) * (l!.out === null ? 1 : clamp(l!.out / 0.3))
    if (u >= 1 || (l!.out !== null && l!.out <= 0)) { this.lamp = null; this.rig.visible = false; ink.lamp.set(0, 6, 0, 0); return }
    const x = s.x0 - wide + (s.x1 - s.x0 + wide * 2) * (0.5 - 0.5 * Math.cos(Math.PI * (0.08 + 0.84 * u))), y = Math.max(...[...world().files.values()].map((f) => f.tower?.top ?? 0)) + 2.2, z0 = paper.back - 1, long = s.z1 + 1 - z0
    ink.lamp.set(x, wide, on, 0)
    this.rig.visible = true; this.rig.position.set(x, y, z0 + long / 2); this.tube.scale.set(on, on, long); this.glow.scale.set(1, long, 1); this.fall.scale.set(1, y, long); this.glow.material.uniforms.on.value = on; this.caps.forEach((c, i) => { c.position.z = (i ? 1 : -1) * (long / 2 + 0.6); c.scale.setScalar(on) })
  }

  // ---- the redraw: back to bare paper, and the town again in the order it was committed
  history(world: Drawing) {
    const files = [...world.files.values()].filter((f) => f.tower && !f.soon), dates = [...new Set(files.map((f) => f.born).filter(Boolean))].sort((a, b) => a! - b!)
    if (dates.length < 3) return false
    files.sort((a, b) => (a.born ?? 9e15) - (b.born ?? 9e15) || a.path.localeCompare(b.path))
    const n = files.length, span = REDRAW.draws - 1.5
    this.redraw = { t: 0, back: null, list: files.map((f, i) => ({ f, at: REDRAW.sink + 0.2 + (span * i) / n })), said: '', close: dates.at(-1)! - dates[0]! < 14 * 86400 } // a young repo: the time of day says more
    return true
  }
  cancel() { if (this.redraw && this.redraw.back === null) this.redraw.back = 0 }
  redrawing(dt: number, world: Drawing) {
    const r = this.redraw, { ink, ui, letters, paper } = this.ctx
    r!.t += dt
    const over = r!.t > REDRAW.sink + REDRAW.draws, clouds = works()?.records
    if (over && r!.back === null) r!.back = 0
    if (r!.back !== null) {
      r!.back += dt
      const u = r!.back / REDRAW.back
      if (u >= 1) { for (const { f } of r!.list) f.draw = null; world.sheet = null; for (const c of clouds?.values() ?? []) if (c.slot) ink.state(c.slot, { drawn: 0.02 + 0.98 * c.p }); ui.asof?.(null); letters.drop('as of'); this.redraw = null; return }
      for (const { f } of r!.list) f.draw = Math.max(f.draw ?? 1, u)
      world.sheet = { brushed: 1, front: 1, wall: Math.max(world.sheet?.wall ?? 1, u) }
      return
    }
    const down = 1 - smooth(r!.t / REDRAW.sink)
    let done = 0, last: number | null = null
    for (const { f, at } of r!.list) {
      const u = (r!.t - at) / 1.3
      f.draw = r!.t < REDRAW.sink ? down : clamp(u); if (u > 0) { done++; if (f.born) last = f.born }
    }
    world.sheet = { brushed: 1, front: 1, wall: r!.t < REDRAW.sink ? down : clamp((r!.t - REDRAW.sink - 1) / (REDRAW.draws - 1.5)) }
    for (const c of clouds?.values() ?? []) if (c.slot) ink.state(c.slot, { drawn: 0 })
    if (r!.t < REDRAW.sink) return
    const at = new Date(last! * 1000), when = !last ? '' : r!.close ? `${day(last)}, ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}` : day(last), text = `${when} · ${done} FILE${done === 1 ? '' : 'S'}`
    if (text === r!.said || !last) return
    r!.said = text; ui.asof?.(when, done)
    const { L, Q } = paper.frame, size = clamp((Q - L) * 0.0165, 1, 3)
    letters.put('as of', 0, text, { at: [L + (Q - L) * 0.485, 0.012, world.bounds.max.z + 9.6], size, mode: 'ground', colour: LOOK.line, weight: 2 })
  }
}
