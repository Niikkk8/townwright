// Every line on the sheet, in one draw call. A line is a thin strip, a number of pixels wide, that can draw itself from a to b.
// Coordinates are local to a slot (a building, usually); where the slot stands and how much of it is drawn is in a small texture.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import type { Part } from '../web/types.ts'
import type { Key, Pen, Ruin, Seg, Spot, Strokes, Triple } from './types.ts'

export const STYLE = { solid: 0, hidden: 1, centre: 2, phantom: 3, flow: 4, back: 5 } // back: solid, but dashed while the lamp shines through
const SLOTS = 4096, WIDE = 14
const seen = new Map<string, number[]>()
export const rgb = (hex: string | number[]) => { // a colour as it is written, not made linear: the drawing is never lit
  if (typeof hex !== 'string') return hex
  if (!seen.has(hex)) seen.set(hex, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))
  return seen.get(hex)!
}

// Rows of numbers kept in one buffer under keys, in blocks of 32, 64, 128... so that changing one key uploads only that key.
export class Rows {
  width: number
  room: number
  least: number
  keys: Map<Key, { at: number; size: number; used: number }>
  free: Map<number, number[]>
  top: number
  array!: Float32Array<ArrayBuffer>
  buffer!: THREE.InstancedInterleavedBuffer
  grown!: boolean
  constructor(width: number, room: number, least = 32) { this.width = width; this.least = least; this.keys = new Map(); this.free = new Map(); this.top = 0; this.room = room; this.make(new Float32Array(room * width)) }
  make(array: Float32Array<ArrayBuffer>) { this.array = array; this.buffer = new THREE.InstancedInterleavedBuffer(array, this.width, 1); this.buffer.setUsage(THREE.DynamicDrawUsage) }
  // room for n rows under this key; the old ones are gone. Returns the first row, or -1 when nothing is needed.
  take(key: Key, n: number) {
    const had = this.keys.get(key)
    let size = this.least
    while (size < n) size *= 2
    if (had && had.size === size) { this.blank(had.at + n, Math.max(0, had.used - n)); had.used = n; return had.at }
    if (had) this.drop(key)
    if (!n) return -1
    const spare = this.free.get(size)
    let at = spare?.pop()
    if (at === undefined) {
      at = this.top; this.top += size
      if (this.top > this.room) { while (this.room < this.top) this.room *= 2; const a = new Float32Array(this.room * this.width); a.set(this.array); this.make(a); this.grown = true }
    }
    this.keys.set(key, { at, size, used: n })
    return at
  }
  sent(at: number, n: number) { this.buffer.addUpdateRange(at * this.width, n * this.width); this.buffer.needsUpdate = true }
  blank(at: number, n: number) { if (n) { this.array.fill(0, at * this.width, (at + n) * this.width); this.sent(at, n) } }
  drop(key: Key) {
    const had = this.keys.get(key)
    if (!had) return
    this.blank(had.at, had.used); this.keys.delete(key)
    ;(this.free.get(had.size) ?? this.free.set(had.size, []).get(had.size))!.push(had.at)
  }
}
// one strip or box, repeated once for each row. parts: [name, how many numbers]
export function batch(scene: THREE.Scene, base: THREE.BufferGeometry, rows: Rows, parts: Part[], material: THREE.ShaderMaterial, order: number) {
  const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material)
  const wire = () => {
    const g = new THREE.InstancedBufferGeometry()
    g.setIndex(base.index); for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])
    let at = 0
    for (const [name, n] of parts) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(rows.buffer, n, at)); at += n }
    mesh.geometry.dispose(); mesh.geometry = g; rows.grown = false
  }
  wire(); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh)
  return { mesh, ready() { if (rows.grown) wire(); mesh.geometry.instanceCount = rows.top; mesh.visible = rows.top > 0 } }
}

// what every shader of the drawing needs to know about a slot
export const PLACE = `
uniform highp sampler2D slots;
vec4 s0, s1, s2, s3;
void slot(float n){ int i = int(n + .5); s0 = texelFetch(slots, ivec2(i, 0), 0); s1 = texelFetch(slots, ivec2(i, 1), 0); s2 = texelFetch(slots, ivec2(i, 2), 0); s3 = texelFetch(slots, ivec2(i, 3), 0); }
vec3 turn(vec3 p){ float c = cos(s1.x), s = sin(s1.x); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
// s3, while it is being knocked down (wreck.ts): how far it leans, which way, how far its floors have slipped, how red
vec3 place(vec3 p){
  vec3 q = vec3(p.x, p.y * s0.w, p.z);
  if (s3.z > 0.) {
    q.x += s3.z * sin(p.y * 2.7 + s3.y * 5.) * min(1., p.y); q.z += s3.z * .55 * cos(p.y * 3.9 + s3.y * 3.) * min(1., p.y);
    vec2 d = vec2(sin(s3.y), cos(s3.y)), c = vec2(0., -1.2); float u = dot(q.xz - c, d) - 1.2, a = cos(s3.x), b = sin(s3.x), y = q.y;
    q.xz += d * (u * a + y * b - u); q.y = max(.01, y * a - u * b);
  }
  return s0.xyz + turn(q);
}
vec3 ruin(vec3 c){ return mix(c, vec3(.8, .3, .21), s3.w); }
`

export class Ink {
  data: Float32Array
  slots: THREE.DataTexture
  spare: number[]
  lamp: THREE.Vector4
  shared: { slots: THREE.IUniform<THREE.DataTexture>; t: THREE.IUniform<number>; view: THREE.IUniform<THREE.Vector2>; ratio: THREE.IUniform<number>; lamp: THREE.IUniform<THREE.Vector4>; blue: THREE.IUniform<number[]> }
  rows: Rows
  batch: ReturnType<typeof batch>
  constructor(scene: THREE.Scene, { max = 60000 } = {}) {
    this.data = new Float32Array(SLOTS * 4 * 4)
    this.slots = new THREE.DataTexture(this.data, SLOTS, 4, THREE.RGBAFormat, THREE.FloatType); this.slots.needsUpdate = true
    this.spare = Array.from({ length: SLOTS - 1 }, (_, i) => SLOTS - 1 - i) // slot 0 is the sheet itself and never moves
    this.move(0, {}); this.state(0, { drawn: 1 })
    this.lamp = new THREE.Vector4(0, 6, 0, 0) // x, half width, strength (0 is off): see fill.ts
    this.shared = { slots: { value: this.slots }, t: { value: 0 }, view: { value: new THREE.Vector2(1, 1) }, ratio: { value: 1 }, lamp: { value: this.lamp }, blue: { value: rgb(LOOK.blue) } }
    this.rows = new Rows(WIDE, max)
    const strip = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); strip.setIndex([0, 1, 2, 2, 1, 3])
    this.batch = batch(scene, strip, this.rows, [['a', 3], ['b', 3], ['look', 4], ['tint', 4]], new THREE.ShaderMaterial({ uniforms: { ...this.shared, near: { value: 0.1 } }, side: THREE.DoubleSide, vertexShader: PLACE + `
uniform float t, near, ratio; uniform vec2 view; uniform vec3 blue; uniform vec4 lamp;
attribute vec3 a, b; attribute vec4 look, tint;
varying float along; varying float wx; flat varying vec3 c; flat varying vec2 kind;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.989, 78.233, 37.719))) * 43758.5453); }
void main(){
  slot(tint.w);
  gl_Position = vec4(2., 2., 2., 1.);
  float grow = clamp((s1.y - look.z) / max(1e-4, look.w - look.z), 0., 1.);
  if (look.x <= 0. || grow <= 0. || s1.w <= 0.) return;
  float style = mod(look.y, 8.), far = floor(look.y / 8.) * 4.;
  vec3 A = place(a), B = place(mix(a, b, grow));
  vec4 va = viewMatrix * vec4(A, 1.), vb = viewMatrix * vec4(B, 1.);
  float ga = -va.z - near, gb = -vb.z - near;
  if (ga < 0. && gb < 0.) return;
  float full = distance(A, B), from = 0., to = 1.; // a line that passes the eye is cut, not dropped
  if (ga < 0.) from = ga / (ga - gb); if (gb < 0.) to = ga / (ga - gb);
  vec4 ca = mix(va, vb, from), cb = mix(va, vb, to);
  float dist = min(-ca.z, -cb.z), fade = 1.;
  if (far > 0.) { if (dist > far) return; fade = smoothstep(far, far * .72, dist); }
  // towards the eye a little, along the line of sight: the same place on the screen, just in front of the wall it lies on
  ca.xyz *= .9982; cb.xyz *= .9982;
  vec4 pa = projectionMatrix * ca, pb = projectionMatrix * cb;
  vec2 half_ = view * .5, sa = pa.xy / pa.w * half_, sb = pb.xy / pb.w * half_, d = sb - sa;
  float len = length(d); d = len > .001 ? d / len : vec2(1., 0.);
  vec2 n = vec2(-d.y, d.x);
  // a hand is never quite steady, and least of all where somebody is working
  float roll = floor(t * 6.), sd = h(a + b * 1.7);
  float w0 = (h(a + sd) - .5) * .7 + (h(a + roll + sd) - .5) * 1.8 * s1.z, w1 = (h(b + sd) - .5) * .7 + (h(b + roll + sd * 2.) - .5) * 1.8 * s1.z;
  float px = look.x > 1.7 ? look.x * mix(1., .72, smoothstep(40., 130., dist)) : look.x > 1. ? mix(look.x, 1., smoothstep(45., 70., dist)) : look.x;
  vec4 p = position.x < .5 ? pa : pb;
  p.xy += (n * (position.y * px * .5 + (position.x < .5 ? w0 : w1)) * ratio) / half_ * p.w;
  gl_Position = p;
  along = mix(from, to, position.x) * full; wx = mix(A.x, B.x, position.x);
  // dashes get longer with distance instead of turning into a shimmer
  float unit = len / max(.001, full * (to - from));
  kind = vec2(style, exp2(max(0., ceil(log2(9. * ratio / max(.001, unit))))));
  c = ruin(mix(tint.rgb, s2.rgb, s2.a));
  c = mix(blue, c, s1.w * fade * (look.x < 1.7 ? mix(1., .55, smoothstep(34., 100., dist)) : mix(1.14, .86, smoothstep(36., 110., dist))) * min(1., look.x));
}`, fragmentShader: `
uniform float t; uniform vec4 lamp;
varying float along; varying float wx; flat varying vec3 c; flat varying vec2 kind;
void main(){
  float s = kind.x, k = kind.y, under = lamp.z * step(abs(wx - lamp.x), lamp.y);
  if (s > .5) {
    float q = along / k;
    if (s < 1.5) { if (mod(q, .28) > .18) discard; }
    else if (s < 2.5 || (s > 3.5 && s < 4.5)) { q = mod(q - (s > 3. ? t * 1.1 / k : 0.), 1.26); if (q > .86 && (q < .98 || q > 1.12)) discard; }
    else if (s < 3.5) { q = mod(q, 1.1); if (q > .58 && (q < .68 || q > .78) && (q < .88 || q > .98)) discard; }
    else if (under > .5 && mod(q, .28) > .18) discard;
  }
  gl_FragColor = vec4(mix(c, vec3(1.), under * .35), 1.);
}` }), 3)
  }
  slot() { const n = this.spare.pop(); if (n === undefined) return 0; this.move(n, {}); this.state(n, { drawn: 1, boil: 0, alpha: 1, tint: null }); return n } // 0 when there are none left: stay on the sheet
  free(n: number) { if (n) { this.state(n, { alpha: 0 }); this.ruin(n, null); this.spare.push(n) } }
  put(i: number, v: number) { if (this.data[i] !== Math.fround(v)) { this.data[i] = v; this.slots.needsUpdate = true } }
  move(n: number, { x = 0, y = 0, z = 0, sy = 1, yaw = 0 }: { x?: number; y?: number; z?: number; sy?: number; yaw?: number }) { this.put(n * 4, x); this.put(n * 4 + 1, y); this.put(n * 4 + 2, z); this.put(n * 4 + 3, sy); this.put((SLOTS + n) * 4, yaw) }
  ruin(n: number, r: Ruin | null) { const i = (SLOTS * 3 + n) * 4; this.put(i, r?.lean ?? 0); this.put(i + 1, r?.way ?? 0); this.put(i + 2, r?.buckle ?? 0); this.put(i + 3, r?.red ?? 0) }
  state(n: number, { drawn, boil, alpha, tint }: { drawn?: number; boil?: number; alpha?: number; tint?: string | null }) {
    const i = (SLOTS + n) * 4, j = (SLOTS * 2 + n) * 4
    if (drawn !== undefined) this.put(i + 1, drawn)
    if (boil !== undefined) this.put(i + 2, boil)
    if (alpha !== undefined) this.put(i + 3, alpha); else if (this.data[i + 3] === 0 && drawn !== undefined && !n) this.put(i + 3, 1)
    if (tint !== undefined) { const c = tint ? rgb(tint) : [0, 0, 0]; c.forEach((v, k) => this.put(j + k, v)); this.put(j + 3, tint ? 1 : 0) }
  }
  // segs: [{ a: [x, y, z], b, px, style, from, to, colour, far }]. far: not drawn from further away than this.
  set(key: Key, slot: number, segs: Seg[]) {
    const at = this.rows.take(key, segs.length)
    if (at < 0) return
    const o = this.rows.array
    let i = at * WIDE
    for (const s of segs) {
      const c = rgb(s.colour ?? LOOK.line)
      o[i++] = s.a[0]; o[i++] = s.a[1]; o[i++] = s.a[2]; o[i++] = s.b[0]; o[i++] = s.b[1]; o[i++] = s.b[2]
      o[i++] = s.px ?? 1.2; o[i++] = (s.style ?? 0) + 8 * Math.round((s.far ?? 0) / 4); o[i++] = s.from ?? 0; o[i++] = s.to ?? s.from ?? 0
      o[i++] = c[0]; o[i++] = c[1]; o[i++] = c[2]; o[i++] = slot
    }
    this.rows.sent(at, segs.length)
  }
  drop(key: Key) { this.rows.drop(key) }
  clear() { for (const k of [...this.rows.keys.keys()]) this.rows.drop(k) }
  update(dt: number, eye: THREE.PerspectiveCamera, { width, height, ratio = 1, lamp }: { width: number; height: number; ratio?: number; lamp?: THREE.Vector4 } = {} as never) {
    if (lamp) this.lamp.copy(lamp)
    this.shared.t.value = (this.shared.t.value + dt) % 600; this.shared.view.value.set(width * ratio, height * ratio); this.shared.ratio.value = ratio
    this.batch.mesh.material.uniforms.near.value = eye.near * 1.01
    this.batch.ready()
  }
}

// ---- things made of lines
const OVER = 0.06 // a draughtsman's corners cross
export const seg = (a: Spot, b: Spot, o: Pen = {}): Seg => ({ a, b, ...o })
// a run of points, joined. from and to are shared out along its length.
export function run(points: Spot[], o: Pen = {}): Seg[] {
  const long = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1], p[2] - points[i][2])), all = long.reduce((s, n) => s + n, 0) || 1, f = o.from ?? 0, t = o.to ?? f
  let at = 0
  return long.map((n, i) => { const s = { ...o, a: points[i], b: points[i + 1], from: f + ((t - f) * at) / all, to: f + ((t - f) * (at + n)) / all }; at += n; return s })
}
// a box standing on y, its front face at z + d / 2. up, flat: overrides for the uprights and for the level lines
export function box(w: number, h: number, d: number, x: number, y: number, z: number, o: Strokes = {}) {
  const [l, r, b, f] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2], out: Seg[] = [], k = o.over ?? ((o.px ?? 1.2) > 1.7 ? OVER : 0)
  for (const [px, pz] of [[l, f], [r, f], [r, b], [l, b]]) out.push(seg([px, y, pz], [px, y + h + k, pz], { ...o, ...o.up }))
  for (const yy of h ? [y, y + h] : [y]) for (const [p, q] of [[[l - k, yy, f], [r + k, yy, f]], [[r, yy, f + k], [r, yy, b - k]], [[r + k, yy, b], [l - k, yy, b]], [[l, yy, b - k], [l, yy, f + k]]]) out.push(seg(p, q, { ...o, ...o.flat }))
  return h ? out : out.slice(4)
}
// scallops all round a rectangle { x, y, w, h, z } (its centre), on an upright plane
export function cloud(rect: { x: number; y: number; w: number; h: number; z?: number }, o: Pen = {}) {
  const { x, y, w, h, z = 0 } = rect, pts: Spot[] = []
  const side = (ax: number, ay: number, bx: number, by: number) => {
    const long = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.min(10, Math.round(long / 0.42))), nx = (by - ay) / long, ny = -(bx - ax) / long
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const u = (i + j / 5) / n, out = Math.sin((j / 5) * Math.PI) * (long / n) * 0.42; pts.push([ax + (bx - ax) * u + nx * out, ay + (by - ay) * u + ny * out, z]) }
  }
  const [l, r, b, t] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2]
  side(l, b, r, b); side(r, b, r, t); side(r, t, l, t); side(l, t, l, b); pts.push(pts[0])
  return run(pts, { px: 1.6, ...o })
}
export function arrow(a: Spot, b: Spot, o: Strokes = {}) { // a line with a head at b
  const A = new THREE.Vector3(...(a as Triple)), B = new THREE.Vector3(...(b as Triple)), d = B.clone().sub(A).normalize(), n = new THREE.Vector3(-d.y, d.x, 0)
  if (n.lengthSq() < 0.01) n.set(1, 0, 0)
  n.normalize()
  const size = o.size ?? 0.22, wing = (s: number) => B.clone().addScaledVector(d, -size).addScaledVector(n, s * size * 0.34).toArray(), f = o.from ?? 0, t = o.to ?? f, late = f + (t - f) * 0.9
  return [seg(a, b, { ...o, to: late }), seg(b, wing(1), { ...o, from: late, to: t }), seg(b, wing(-1), { ...o, from: late, to: t })]
}
// a dimension line from a to b, moved by off, with 45 degree ticks at each fraction in ticks (0 and 1 are always there)
export function dim(a: Spot, b: Spot, off: Spot, ticks: number[] = [], o: Strokes = {}) {
  const at = (p: Spot) => p.map((v, i) => v + off[i]), A = at(a), B = at(b), size = o.tick ?? 0.13, over = o.over ?? 0.12, d = new THREE.Vector3(...(B as Triple)).sub(new THREE.Vector3(...(A as Triple))).normalize(), n = new THREE.Vector3(...(off as Triple))
  if (n.lengthSq() < 1e-6) n.set(0, 0, 1)
  n.normalize()
  const f = o.from ?? 0, t = o.to ?? f, mid = f + (t - f) * 0.3, out: Seg[] = [], ext = (p: Spot) => p.map((v, i) => v + off[i] + n.getComponent(i) * over), gap = (p: Spot) => p.map((v, i) => v + off[i] * 0.12)
  out.push(seg(gap(a), ext(a), { ...o, to: mid }), seg(gap(b), ext(b), { ...o, to: mid }))
  out.push(seg(A.map((v: number, i) => v - d.getComponent(i) * over), B.map((v, i) => v + d.getComponent(i) * over), { ...o, from: mid }))
  for (const u of [0, ...ticks, 1]) { const p = A.map((v: number, i) => v + (B[i] - v) * u), q = (s: number) => p.map((v, i) => v + (d.getComponent(i) + n.getComponent(i)) * size * s); out.push(seg(q(-1), q(1), { ...o, px: Math.max(1.6, o.px ?? 1), from: mid + (t - mid) * u, to: mid + (t - mid) * Math.min(1, u + 0.1) })) }
  return out
}
