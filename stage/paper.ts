// The sheet: blue brushed on to cotton paper, lying on a desk, its far end curled up into a wall that carries the front elevation.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { STYLE, dim, rgb, run, seg } from './ink.ts'
import { Desk } from './desk.ts'
import type { World } from './world.ts'
import type { Letters } from './letters.ts'
import type { Ink } from './ink.ts'
import type { Building, District, Seg, Spot } from './types.ts'

const R = 7, TALLER = 1.2, MARGIN = 3.4 // radius of the curl; how much the elevation is stretched upwards; the bare edge
export const FRONT = 17 // paper in front of the city, for the title
const PLATES = 256, GRID = 256
export const PATTERNS = 8

// four kinds of unevenness in one tiling picture: cloudy, brushed, fibres, leaves
function noise(size = 256) {
  let n = 11
  const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647, data = new Uint8Array(size * size * 4), sum = new Float32Array(size * size * 4)
  const add = (channel: number, cx: number, cy: number, amount: number) => {
    const g = Float32Array.from({ length: cx * cy }, rnd)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x / size) * cx, v = (y / size) * cy, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % cx, j1 = (j + 1) % cy
      sum[(y * size + x) * 4 + channel] += amount * ((g[j * cx + i] * (1 - s) + g[j * cx + i1] * s) * (1 - t) + (g[j1 * cx + i] * (1 - s) + g[j1 * cx + i1] * s) * t)
    }
  }
  for (const [c, x, y, k] of [[0, 4, 4, 0.5], [0, 9, 9, 0.28], [0, 23, 23, 0.14], [0, 61, 61, 0.08], [1, 3, 48, 0.45], [1, 6, 110, 0.35], [1, 14, 200, 0.2], [2, 40, 210, 0.4], [2, 210, 40, 0.35], [2, 128, 128, 0.25], [3, 11, 9, 0.55], [3, 26, 21, 0.45]]) add(c, x, y, k)
  for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, sum[i] * 255))
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return t
}

const COMMON = `
precision highp float;
uniform sampler2D grain; uniform vec4 sheet; uniform vec3 cotton, desk; uniform float t, lift;
varying vec2 p; varying vec3 w; varying float up;
// strips of tape across the corners, half on the paper and half on the desk
// the desk lamp: warm over the city, falling away to a cool dusk at the edges
vec3 lampLight(vec2 q){
  vec2 m = vec2(mix(sheet.x, sheet.y, .46), mix(sheet.z, sheet.w, .66)), r = vec2(sheet.y - sheet.x, sheet.w - sheet.z) * vec2(.56, .48);
  float d = length((q - m) / r);
  return mix(vec3(1.14, 1.1, 1.02), vec3(.76, .8, .88), smoothstep(.2, 1.3, d));
}
float tape(vec2 q){
  float a = 0.;
  for (int i = 0; i < 2; i++) { vec2 o = q - vec2(i == 0 ? sheet.x + .7 : sheet.y - .7, sheet.w - .7); o.x *= i == 0 ? 1. : -1.; o = vec2(o.x + o.y, o.y - o.x) * .7071; a = max(a, step(abs(o.x), 2.5 + .12 * sin(o.y * 31.)) * step(abs(o.y), .75)); }
  return a;
}`

const SHEET = COMMON + `
uniform sampler2D ids; uniform highp sampler2D plates; uniform vec3 blue, deep, line3, line; uniform vec4 lamp; uniform float brushed, leaf, curl;
vec2 Dx, Dy;
// lines at every whole v, px pixels wide; past a certain distance only their average is left
float ln(float v, vec2 g, float px){ float d = abs(dot(Dx, g)) + abs(dot(Dy, g)), u = .5 - abs(fract(v) - .5); return mix(1. - smoothstep((px * .5 - .5) * d, (px * .5 + .5) * d, u), px * d, smoothstep(.22, .5, d)); }
float pattern(float id, vec2 q){
  if (id > 7.5) { id -= 8.; q = vec2(q.y, -q.x); vec2 s = Dx; Dx = vec2(s.y, -s.x); s = Dy; Dy = vec2(s.y, -s.x); }
  if (id < .5) return ln((q.x + q.y) * 1.1, vec2(1.1), 1.);
  if (id < 1.5) { float r = q.y * 1.25; return max(ln(r, vec2(0., 1.25), 1.), ln(q.x * .55 + .5 * mod(floor(r), 2.), vec2(.55, 0.), 1.)); }
  if (id < 2.5) { vec2 c = floor(q * 1.7), f = fract(q * 1.7) - .5, j = fract(sin(vec2(dot(c, vec2(12.9, 78.2)), dot(c, vec2(39.3, 11.1)))) * 4375.5) - .5; float d = (length(Dx) + length(Dy)) * .85, r = length(f - j * .55); return mix(1. - smoothstep(.1 - d, .1 + d, r), .05, smoothstep(.25, .6, d)); }
  if (id < 3.5) { float z = abs(fract(q.x * .42) - .5) * 2.4; return ln((q.y + z) * 1.5, vec2(1.5), 1.); }
  if (id < 4.5) return max(ln((q.x + q.y) * .85, vec2(.85), 1.), ln((q.x - q.y) * .85, vec2(.85, -.85), 1.));
  if (id < 5.5) return ln(q.y * 1.35 + .5 * sin(q.x * .35 + 1.7 * sin(q.y * .55)), vec2(.3, 1.6), 1.);
  if (id < 6.5) return ln(q.y * 1.2 + .24 * sin(q.x * 2.4), vec2(.5, 1.2), 1.);
  return 0.;
}
void main(){
  vec2 q = p; Dx = dFdx(q); Dy = dFdy(q);
  vec4 cloudy = texture2D(grain, q * .0091), fine = texture2D(grain, q * .061), brush = texture2D(grain, q * vec2(.012, .021) + .3);
  // the paper
  vec3 paper = cotton * (.93 + .1 * fine.z + .05 * cloudy.x);
  // how far inside the coated part, with the edge pulled about by the brush
  vec2 in_ = min(q - vec2(sheet.x, sheet.z), vec2(sheet.y, sheet.w) - q);
  float inside = min(in_.x, in_.y), ragged = inside - ${MARGIN.toFixed(1)} + (brush.y - .5) * 2.6 + (fine.y - .5) * .9;
  float coat = smoothstep(-.12, .16, ragged);
  coat *= 1. - .55 * smoothstep(.56, .7, fine.y) * smoothstep(2.4, 0., ragged); // bare streaks where the brush ran dry
  // it is brushed on in seven strokes when the page opens
  float band = floor((q.y - sheet.z) / (sheet.w - sheet.z) * 7.), reach = (brushed * 2.1 - band * .13 - (brush.y - .5) * .25), across = (q.x - sheet.x) / (sheet.y - sheet.x);
  coat *= smoothstep(0., .03, reach - (mod(band, 2.) < .5 ? across : 1. - across));
  vec3 c = mix(blue, deep, clamp(.1 + (cloudy.x - .42) * 1.5 + (brush.y - .5) * .55, 0., .85));
  c = mix(c, vec3(.17, .28, .39), clamp((.5 - cloudy.x) * 1.1 + (brush.y - .56) * .5, 0., .5));
  c = mix(c, deep, .75 * smoothstep(2.2, .1, ragged)); // it dries darkest at the edge
  // squared paper
  float g = ln(q.x, vec2(1., 0.), 1.) + ln(q.y, vec2(0., 1.), 1.), G = max(ln(q.x / 6., vec2(1. / 6., 0.), 1.2), ln(q.y / 6., vec2(0., 1. / 6.), 1.2));
  float quiet = .03 * min(1., g) + .1 * G;
  // folders: one look-up says which plate might be here
  vec2 u = (q - vec2(sheet.x, sheet.z)) / vec2(sheet.y - sheet.x, sheet.w - sheet.z);
  if (up < .5) {
    float id = floor(texture2D(ids, u).r * 255. + .5);
    if (id > .5) {
      vec4 r = texelFetch(plates, ivec2(int(id) - 1, 0), 0), k = texelFetch(plates, ivec2(int(id) - 1, 1), 0);
      vec2 a = q - r.xy, b = r.xy + r.zw - q;
      if (min(min(a.x, a.y), min(b.x, b.y)) > 0.) { c = mix(c, vec3(.155, .262, .37), .62); quiet = .06 * G; c = mix(c, line3, pattern(k.x, a) * k.y * smoothstep(.0, .3, brushed - .5)); }
    }
  }
  c = mix(c, line3, quiet);
  // creases, from when the sheet was folded
  for (int i = 1; i < 4; i++) { float x = q.x - mix(sheet.x, sheet.y, float(i) / 4.) + .06 * sin(q.y * .5); c += (smoothstep(.16, 0., abs(x - .07)) - .8 * smoothstep(.2, 0., abs(x + .1))) * .006; paper *= 1. - .015 * smoothstep(.2, 0., abs(x)); }
  c = mix(paper, c, coat);
  // somebody put a cup down
  vec2 o = q - vec2(sheet.x + 9.5, sheet.w - 3.4); float ring = length(o), a = atan(o.y, o.x);
  c *= 1. - 0. * (vec3(.2, .34, .5) * (smoothstep(.2, .05, abs(ring - 2.1 + .05 * sin(a * 3.))) * (.55 + .45 * sin(a * 1. + 1.)) + .12 * step(ring, 2.1))) * smoothstep(.2, 1., cloudy.x + .55);
  // the curl turns away from the lamp and the wall catches a little of it
  c *= mix(1., mix(.72, .97, smoothstep(.0, 1., up)), smoothstep(0., .12, up) ); c *= 1. - .16 * smoothstep(.0, .5, up) * smoothstep(1., .5, up);
  c *= 1. - .28 * smoothstep(1.15, 2.6, up);
  float tp = tape(q); c = mix(c, vec3(.86, .81, .62) * (.94 + .12 * fine.z), tp * 0. * step(up, .01));
  if (leaf > 0.) { vec2 s = q * .021 + vec2(sin(t * .21) * .012, cos(t * .17) * .01); float lf = smoothstep(.5, .6, texture2D(grain, s).w) * smoothstep(.1, .9, u.x); c *= 1. - .2 * leaf * lf; }
  float under = lamp.z * smoothstep(lamp.y * 1.7, 0., abs(w.x - lamp.x)); c += vec3(.12, .15, .17) * under * (.35 + .65 * coat);
  gl_FragColor = vec4(c * lampLight(q), 1.);
}`
const DESK = COMMON + `
void main(){
  vec4 n = texture2D(grain, p * vec2(.004, .03)), f = texture2D(grain, p * .07);
  vec3 c = desk * (.8 + .35 * n.y + .1 * f.z);
  vec2 mid = vec2(sheet.x + sheet.y, sheet.z + sheet.w) * .5, half_ = vec2(sheet.y - sheet.x, sheet.w - sheet.z) * .5, d = abs(p - mid - vec2(.8, .5)) - half_;
  float out_ = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  c *= 1. - .62 * smoothstep(3.6, -.4, out_); // the shadow of the paper
  c = mix(c, vec3(.86, .81, .62) * .8, tape(p) * 0.);
  c = mix(c, desk * .5, smoothstep(20., 150., length(p - mid) - length(half_) * .6));
  gl_FragColor = vec4(c * lampLight(p), 1.);
}`

/** The sheet: its edges, and where the wall stands that carries the elevation. */
interface Size { x0: number; x1: number; z0: number; z1: number; high: number; foot: number; zw: number; top: number }
/** How much of it is there, each 0 to 1. */
export interface Brushed { brushed: number; front: number; wall: number }
/** A building seen from the front. */
interface Seen { f: Building; l: number; r: number; h: number; z: number }

export class Paper {
  scene: THREE.Scene
  ink: Ink
  letters: Letters
  wall: number
  front: number
  since: number
  ids: THREE.DataTexture
  rects: THREE.DataTexture
  uniforms: Record<string, THREE.IUniform>
  sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  desk: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  props: Desk
  back!: number
  size!: Size
  swatches!: unknown[]
  place!: (i: number, x: number, z: number, w: number, d: number, pattern: number, strong: number) => void
  list!: District[]
  frame!: { L: number; Q: number; F: number; T: number }
  shape!: number
  constructor(scene: THREE.Scene, ink: Ink, letters: Letters) {
    this.scene = scene; this.ink = ink; this.letters = letters; this.wall = ink.slot(); this.front = ink.slot(); this.since = 0
    const col = (h: string) => ({ value: rgb(h) }), grain = noise()
    this.ids = new THREE.DataTexture(new Uint8Array(GRID * GRID), GRID, GRID, THREE.RedFormat); this.ids.unpackAlignment = 1
    this.rects = new THREE.DataTexture(new Float32Array(PLATES * 2 * 4), PLATES, 2, THREE.RGBAFormat, THREE.FloatType)
    // for the idle show: lift curls the front corners, leaf is the strength of the leaf shadows, brushed runs 0 to 1 when the sheet is coated
    this.uniforms = { ...ink.shared, grain: { value: grain }, sheet: { value: new THREE.Vector4() }, ids: { value: this.ids }, plates: { value: this.rects }, cotton: col(LOOK.cotton), desk: col(LOOK.desk), deep: col(LOOK.blueDeep), line3: col(LOOK.line3), line: col(LOOK.line), lift: { value: 0 }, leaf: { value: 0 }, brushed: { value: 0 } }
    const vertex = `attribute vec3 flat_; uniform float lift; uniform vec4 sheet; varying vec2 p; varying vec3 w; varying float up;
      void main(){ p = flat_.xy; up = flat_.z; w = position; vec2 k = abs(vec2(p.x - mix(sheet.x, sheet.y, step((sheet.x + sheet.y) * .5, p.x)), p.y - sheet.w)); w.y += lift * exp(-dot(k, k) * .035) * step(up, .001); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`
    this.sheet = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: SHEET, depthWrite: false }))
    this.desk = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: DESK, depthWrite: false }))
    this.sheet.frustumCulled = this.desk.frustumCulled = false; this.sheet.renderOrder = -5; this.desk.renderOrder = -6
    scene.add(this.desk, this.sheet)
    this.props = new Desk(scene)
  }
  // a point of the flat sheet, where it really is: along the desk, round the curl, up the wall
  map(x: number, z: number) {
    const s = this.back - z
    if (s <= 0) return [x, 0, z]
    const a = s / R
    return a < Math.PI / 2 ? [x, R * (1 - Math.cos(a)), this.back - R * Math.sin(a)] : [x, R + s - (R * Math.PI) / 2, this.back - R]
  }
  layout(world: World) {
    const b = world.bounds, tall = Math.max(1, ...[...world.files.values()].map((f) => f.tower?.top ?? 0)) * TALLER, high = Math.max(14, tall + 9)
    const side = Math.max(9, (48 - (b.max.x - b.min.x)) / 2), x0 = b.min.x - side, x1 = b.max.x + side, // never too narrow to be lettered
      z1 = b.max.z + FRONT, back = (this.back = b.min.z - 7), z0 = back - (R * Math.PI) / 2 - high
    this.size = { x0, x1, z0, z1, high, foot: R + 1.6, zw: back - R, top: R + 6 + tall }
    this.uniforms.sheet.value.set(x0, x1, z0, z1)
    this.props.layout(this.size, back)
    // the sheet, as rows of points that follow the curl
    const nx = 40, zs = [...Array.from({ length: 13 }, (_, i) => z1 + ((back - z1) * i) / 12), ...Array.from({ length: 16 }, (_, i) => back - (R * Math.PI) / 2 * ((i + 1) / 16)), z0], pos: number[] = [], flat: number[] = [], index: number[] = []
    zs.forEach((z, j) => { for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, m = this.map(x, z), s = back - z; pos.push(...m); flat.push(x, z, s <= 0 ? 0 : s < (R * Math.PI) / 2 ? s / ((R * Math.PI) / 2) : 1 + (s - (R * Math.PI) / 2) / high) } if (j) for (let i = 0; i < nx; i++) { const a = (j - 1) * (nx + 1) + i, c = a + nx + 1; index.push(a, a + 1, c, c, a + 1, c + 1) } })
    this.sheet.geometry.dispose()
    this.sheet.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('flat_', new THREE.Float32BufferAttribute(flat, 3)); this.sheet.geometry.setIndex(index)
    const D = 420
    this.desk.geometry.dispose()
    this.desk.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-D, -0.3, D, D, -0.3, D, -D, -0.3, -D, D, -0.3, -D], 3)).setAttribute('flat_', new THREE.Float32BufferAttribute([-D, D, 0, D, D, 0, -D, -D, 0, D, -D, 0], 3)); this.desk.geometry.setIndex([0, 1, 2, 2, 1, 3])
    this.ink.move(this.front, {}); this.ink.move(this.wall, {})
    this.plates(world); this.margin(); this.title(world); this.elevation(world)
  }
  // which plate is where, for the shader, and each folder's border and dimension line
  plates(world: World) {
    const { x0, x1, z0, z1 } = this.size, ids = this.ids.image.data, r = this.rects.image.data, list = [...world.districts.values()]
    ids!.fill(0); r!.fill(0)
    this.swatches = []
    const place = (i: number, x: number, z: number, w: number, d: number, pattern: number, strong: number) => {
      r!.set([x, z, w, d], i * 4); r!.set([pattern, strong, 0, 0], (PLATES + i) * 4)
      const cell = (v: number, a: number, b: number) => Math.max(0, Math.min(GRID - 1, Math.floor(((v - a) / (b - a)) * GRID)))
      for (let gz = cell(z, z0, z1); gz <= cell(z + d, z0, z1); gz++) for (let gx = cell(x, x0, x1); gx <= cell(x + w, x0, x1); gx++) ids![gz * GRID + gx] = i + 1
    }
    const segs: Seg[] = []
    list.slice(0, PLATES - PATTERNS - 1).forEach((d, i) => {
      d.pattern = i % (PATTERNS * 2)
      place(i, d.x, d.z, d.w, d.d, d.pattern, 0.22)
      const y = 0.012, [a, b, c, e] = [d.x, d.x + d.w, d.z, d.z + d.d], o = { px: 2, from: 0, to: 0.3 }, k = 0.35, gate = d.gate
      segs.push(seg([a - k, y, c], [b + k, y, c], o), seg([b, y, c - k], [b, y, e + k], o), seg([a, y, c - k], [a, y, e + k], o), seg([a - k, y, e], [gate - 0.9, y, e], o), seg([gate + 0.9, y, e], [b + k, y, e], o))
      for (const s of [-0.9, 0.9]) segs.push(seg([gate + s, y, e - 0.35], [gate + s, y, e + 0.35], o)) // the gate, where its roads come out
      let lines = 0; for (const f of d.files) lines += f.lines.length
      let name = (d.folder || world.name) + '/'; const fits = (t: string) => this.letters.width(t, 1.75) < d.w + 2
      while (!fits(name) && /^(…\/)?[^/]+\/./.test(name)) name = '…/' + name.replace(/^(…\/)?[^/]+\//, '') // the end of a long path says which folder it is
      const rest = `${d.files.length} FILE${d.files.length === 1 ? '' : 'S'} · ${lines.toLocaleString('en-US')} LINE${lines === 1 ? '' : 'S'}`
      segs.push(...dim([a, y, e], [b, y, e], [0, 0, 1.05], [], { px: 1, colour: LOOK.line3, from: 0.3, to: 0.6 }))
      const big = Math.max(1.05, Math.min(1.75, (1.75 * (d.w + 2)) / this.letters.width(name, 1.75))), small = 1.05, wide = this.letters.width(name, big), one = wide + 0.8 + this.letters.width(rest, small) < d.w + 1.6
      this.letters.put('folder ' + i, this.front, name, { at: [a, y, e + 2.75], size: big, mode: 'ground', order: [0.4, 0.7], weight: 1, minPx: 11 })
      this.letters.put('folder# ' + i, this.front, rest, { at: one ? [a + wide + 0.8, y, e + 2.75] : [a, y, e + 4], size: small, mode: 'ground', colour: LOOK.line2, order: [0.5, 0.9], weight: 1 })
    })
    for (let i = list.length; this.letters.texts.has('folder ' + i); i++) { this.letters.drop('folder ' + i); this.letters.drop('folder# ' + i) }
    this.ids.needsUpdate = this.rects.needsUpdate = true
    this.ink.set('plates', this.front, segs)
    this.place = place; this.list = list
  }
  // zones along the edge, as on a map: A to H down the side, 1 to 12 along the front
  margin() {
    const { x0, x1, z0, z1 } = this.size, segs: Seg[] = [], y = 0.012, navy = LOOK.navy, m = MARGIN - 0.9, put = (k: string, text: string, x: number, z: number) => this.letters.put('zone ' + k, this.front, text, { at: [x, y, z], size: 1.35, colour: navy, mode: 'ground', align: 'center', order: [0.1, 0.1], shift: [0, -0.35] })
    const o = { px: 1.2, colour: navy, from: 0, to: 0.3 }
    segs.push(...run([[x0 + 0.5, y, this.back], [x0 + 0.5, y, z1 - 0.5], [x1 - 0.5, y, z1 - 0.5], [x1 - 0.5, y, this.back]], o))
    for (let i = 0; i < 12; i++) { const a = x0 + 0.5 + ((x1 - x0 - 1) * i) / 12, w = (x1 - x0 - 1) / 12; if (i) segs.push(seg([a, y, z1 - 0.5], [a, y, z1 - m + 0.2], o)); put('x' + i, String(i + 1), a + w / 2, z1 - 1.5) }
    const deep = z1 - m - this.back, n = 8
    for (let i = 0; i < n; i++) { const a = this.back + (deep * i) / n, w = deep / n; if (i) for (const [s, t] of [[x0 + 0.5, x0 + m - 0.2], [x1 - 0.5, x1 - m + 0.2]]) segs.push(seg([s, y, a], [t, y, a], o)); put('l' + i, 'ABCDEFGH'[i], x0 + 1.5, a + w / 2); put('r' + i, 'ABCDEFGH'[i], x1 - 1.5, a + w / 2) }
    // the frame just inside the blue, and on up the wall
    const f = (v: number, s: number) => v + s * (MARGIN + 1.1), at = (x: number, z: number) => { const q = this.map(x, z); return q[1] ? [q[0], q[1], q[2] + 0.05] : [q[0], y, q[2]] }, up = Array.from({ length: 13 }, (_, i) => this.back - ((R * Math.PI) / 2) * (i / 12)), L = f(x0, 1), Q = f(x1, -1), F = f(z1, -1), T = z0 + MARGIN + 1.1, heavy = { px: 2, from: 0, to: 0.5 }
    segs.push(...run([at(L, F), at(Q, F)], heavy), ...run([at(L, F), ...up.map((z) => at(L, z)), at(L, T)], heavy), ...run([at(Q, F), ...up.map((z) => at(Q, z)), at(Q, T)], heavy), seg(at(L, T), at(Q, T), heavy))
    this.ink.set('margin', this.front, segs)
    this.frame = { L, Q, F, T }
  }
  // the name of the drawing, in letters three units high, and what its marks mean
  title(world: World) {
    const b = world.bounds, y = 0.012, { L, Q } = this.frame, z = b.max.z + 9
    let lines = 0; for (const f of world.files.values()) lines += f.lines.length
    const name = world.name.toUpperCase(), sub = `GENERAL ARRANGEMENT · ${world.files.size} FILE${world.files.size === 1 ? '' : 'S'} · ${lines.toLocaleString('en-US')} LINE${lines === 1 ? '' : 'S'} · N.T.S.`
    const room = (Q - L) * 0.56, size = Math.min(4, room / this.letters.width(name)), small = Math.min(1.5, room / this.letters.width(sub))
    this.letters.put('title', this.front, name, { at: [L + 1.6, y, z + 0.4], size, mode: 'ground', weight: 3, order: [0.3, 0.9] })
    this.letters.put('subtitle', this.front, sub, { at: [L + 1.7, y, z + 2.4], size: small, mode: 'ground', colour: LOOK.line2, weight: 1, order: [0.6, 1] })
    // the key to the marks, in the right-hand corner
    const files = [...world.files.values()], anyBorn = files.some((f) => f.born), segs: Seg[] = [], marks: [kind: string, text: string][] = []
    if (files.some((f) => f.tower?.floors.some((q) => q.todo))) marks.push(['todo', 'TODO OR FIXME INSIDE'])
    if (files.some((f) => f.covered?.size)) marks.push(['test', 'NAMED IN A TEST FILE'])
    if (anyBorn && files.some((f) => !f.born && !f.fresh)) marks.push(['phantom', 'NO COMMIT WHEN THE SERVER STARTED'])
    if (world.imports?.size) marks.push(['road', 'IMPORTS, FROM THE FILE USED TO ITS USER'])
    for (let i = 0; i < 5; i++) this.letters.drop('key ' + i)
    const wide = Math.max(0, ...marks.map(([, t]) => this.letters.width(t, 0.92))) + 3.4, x = L + 1.6 + Math.max(this.letters.width(name, size), this.letters.width(sub, small)) + 5
    marks.forEach(([kind, text], i) => {
      const zz = b.max.z + 7.7 + i * 1.35, o = { from: 0.6, to: 1 }
      if (kind === 'todo') { segs.push(seg([x + 0.7, y, zz + 0.4], [x + 0.7, y, zz - 0.5], { ...o, px: 1.6 })); for (let k = 0; k < 5; k++) segs.push(seg([x + 0.7, y, zz - 0.45 + k * 0.1], [x + 1.5, y, zz - 0.45 + k * 0.1], { ...o, px: 2.4, colour: LOOK.gold })) }
      else if (kind === 'test') for (let k = 0; k < 5; k++) segs.push(seg([x + 0.8, y, zz - 0.3 + k * 0.12], [x + 1.35, y, zz - 0.3 + k * 0.12], { ...o, px: 2.6, colour: LOOK.mint }))
      else segs.push(seg([x, y, zz], [x + 2.4, y, zz], { ...o, px: 1.6, style: kind === 'road' ? STYLE.flow : STYLE.phantom }))
      this.letters.put('key ' + i, this.front, text, { at: [x + 3, y, zz + 0.32], size: 0.92, mode: 'ground', colour: LOOK.line2, order: [0.7, 1], weight: 1 })
    })
    this.ink.set('key', this.front, segs)
  }
  // the whole city seen square from the front, projected on to the wall
  elevation(world: World) {
    const { foot, zw } = this.size, z = zw + 0.06, files = [...world.files.values()].filter((f) => f.tower).map((f) => ({ f, l: f.pos.x - f.tower.wide / 2, r: f.pos.x + f.tower.wide / 2, h: f.tower.top * TALLER, z: f.pos.z }))
    const segs: Seg[] = [], P = (x: number, h: number) => [x, foot + h, z]
    if (files.length) {
      files.sort((a, b) => b.z - a.z || a.l - b.l)
      const n = files.length
      files.forEach((q, i) => {
        const behind = files.some((g) => g.z > q.z && g.l < q.r - 0.3 && g.r > q.l + 0.3 && g.h >= q.h - 0.01), from = 0.1 + 0.6 * (i / n), o = behind ? { px: 1, style: STYLE.hidden, colour: '#56718a', from, to: from + 0.2 } : { px: 1.2, colour: LOOK.line2, from, to: from + 0.2 }
        segs.push(...run([P(q.l, 0), P(q.l, q.h), P(q.r, q.h), P(q.r, 0)], o))
      })
      // the skyline: the highest thing at every x
      const cuts = [...new Set(files.flatMap((q) => [q.l, q.r]))].sort((a, b) => a - b), sky: Spot[] = []
      const topAt = (x: number) => files.reduce<Partial<Seen> & { h: number }>((m, q) => (q.l < x && q.r > x && q.h > m.h ? q : m), { h: 0 })
      const makers = new Set<Partial<Seen> & { h: number }>()
      cuts.forEach((x, i) => { if (i === cuts.length - 1) return; const m = topAt((x + cuts[i + 1]) / 2); if (m.f) makers.add(m); if (sky.length && sky.at(-1)![1] !== foot + m.h) sky.push(P(x, m.h)); else if (!sky.length) sky.push(P(x, 0), P(x, m.h)); else sky.pop(); sky.push(P(cuts[i + 1], m.h)) })
      sky.push(P(cuts.at(-1)!, 0))
      segs.push(...run(sky, { px: 2.4, from: 0.6, to: 1 }))
      // ground line, with the earth below it
      const [a, b] = [this.frame.L + 2, this.frame.Q - 2]
      segs.push(seg(P(a, 0), P(b, 0), { px: 2.4, from: 0, to: 0.3 }))
      for (let x = a + 0.6; x < b; x += 1.5) segs.push(seg(P(x, 0), P(x - 0.55, -0.7), { px: 1, colour: LOOK.line3, from: 0.2, to: 0.4 }))
      // projection lines, from the plan up to the elevation
      for (const q of [...makers].sort((p, r) => r.h - p.h).slice(0, 0)) for (const x of [q.l!, q.r!]) {
        const pts = [[x, 0.012, q.z! - 3]]
        for (let i = 0; i <= 8; i++) { const m = this.map(x, this.back - ((R * Math.PI) / 2) * (i / 8)); pts.push([m[0], Math.max(0.012, m[1]), m[2] + (i ? 0.05 : 0)]) }
        pts.push(P(x, 0)); segs.push(...run(pts, { px: 1, style: STYLE.hidden, colour: '#4b657d', from: 0, to: 0.7 }))
      }
      const t = [...files].sort((p, q) => q.f.tower.floors.length - p.f.tower.floors.length || q.h - p.h)[0], text = `${t.f.name} · ${t.f.tower.floors.length} FLOOR${t.f.tower.floors.length === 1 ? '' : 'S'}`, right = t.f.pos.x > 0
      const kx = right ? t.l - 2.4 : t.r + 2.4
      segs.push(...run([P(right ? t.l : t.r, t.h), P(kx, t.h + 2.4), P(kx + (right ? -0.8 : 0.8), t.h + 2.4)], { px: 1.2, from: 0.8, to: 1 }))
      this.letters.put('elev note', this.wall, text, { at: [kx + (right ? -1.2 : 1.2), foot + t.h + 2.4, z], size: 1.7, align: right ? 'right' : 'left', shift: [0, -0.35], order: [0.9, 1], weight: 1 })
      const sub = `PROJECTED FROM THE PLAN · HEIGHTS × ${TALLER}`, fit = Math.min(1, (b - a) / (this.letters.width('FRONT ELEVATION', 2) + 1 + this.letters.width(sub, 1.5)))
      this.letters.put('elev', this.wall, 'FRONT ELEVATION', { at: P(a, -3.1), size: 2 * fit, order: [0.3, 0.6], weight: 2 })
      this.letters.put('elev#', this.wall, sub, { at: P(a + (this.letters.width('FRONT ELEVATION', 2) + 1) * fit, -3.1), size: 1.5 * fit, colour: LOOK.line2, order: [0.5, 0.9], weight: 1 })
    } else for (const k of ['elev', 'elev#', 'elev note']) this.letters.drop(k)
    this.ink.set('elevation', this.wall, segs)
    this.shape = this.shapeOf(world)
  }
  shapeOf(world: World) { let s = 0; for (const f of world.files.values()) s += (f.tower?.top ?? 0) * 1.37 + f.pos.x * 0.01 + f.pos.z * 0.013; return s + world.files.size * 1000 }
  update(dt: number, world: World, eye: THREE.PerspectiveCamera, drawn: Brushed) {
    this.ink.state(this.front, { drawn: drawn.front }); this.ink.state(this.wall, { drawn: drawn.wall, alpha: eye.position.z > this.size.zw ? 1 : 0 }); this.uniforms.brushed.value = drawn.brushed
    if ((this.since += dt) > 1) { this.since = 0; if (drawn.wall >= 1 && this.shapeOf(world) !== this.shape) this.elevation(world) }
  }
}
