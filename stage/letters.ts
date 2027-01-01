// All lettering on the sheet, in one draw call. Letters are kept as distances to their edge, so they stay sharp at any size.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { PLACE, Rows, batch, rgb } from './ink.ts'
import type { Ink } from './ink.ts'
import type { Key, Lettering } from './types.ts'
import type { Part } from '../web/types.ts'

export const MODE: Record<string, number> = { front: 0, ground: 1, 'face-eye': 2, roof: 3, side: 4 } // side: flat on the ground, reading away from you
const WIDE = 22, SIDE = 1024, CELL = 64, FONT = 40, PAD = 12, FAR = 1e20

interface Glyph { u: number; v: number; across: number }

// distance to the nearest ink, one row or column at a time (Felzenszwalb and Huttenlocher)
function sweep(grid: Float64Array, start: number, step: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0; z[0] = -FAR; z[1] = FAR; f[0] = grid[start]
  for (let q = 1, k = 0; q < n; q++) {
    f[q] = grid[start + q * step]
    let s: number
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2 } while (s <= z[k] && --k > -1)
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; grid[start + q * step] = f[r] + (q - r) ** 2 }
}
const nearest = (grid: Float64Array) => { const f = new Float64Array(CELL), z = new Float64Array(CELL + 1), v = new Uint16Array(CELL); for (let x = 0; x < CELL; x++) sweep(grid, x, CELL, CELL, f, v, z); for (let y = 0; y < CELL; y++) sweep(grid, y * CELL, 1, CELL, f, v, z) }

export class Letters {
  pitch: number
  pen: CanvasRenderingContext2D | null
  pixels: Uint8Array
  glyphs: Map<string, Glyph>
  map: THREE.DataTexture
  rows: Rows
  texts: Map<Key, { at: number; n: number; shown: number; width: number; height: number }>
  uniforms: Record<string, THREE.IUniform>
  passes: ReturnType<typeof batch>[]
  now?: number
  constructor(scene: THREE.Scene, ink: Ink, { max = 16384 } = {}) {
    this.pen = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL }).getContext('2d', { willReadFrequently: true })
    this.pen!.font = `400 ${FONT}px "${LOOK.face}", "JetBrains Mono", system-ui`; this.pen!.textBaseline = 'alphabetic'; this.pen!.fillStyle = '#fff'
    this.pixels = new Uint8Array(SIDE * SIDE); this.glyphs = new Map()
    this.map = new THREE.DataTexture(this.pixels, SIDE, SIDE, THREE.RedFormat); this.map.minFilter = THREE.LinearMipmapLinearFilter; this.map.magFilter = THREE.LinearFilter; this.map.generateMipmaps = true; this.map.anisotropy = 8
    for (let i = 32; i < 127; i++) this.glyph(String.fromCharCode(i))
    for (const c of '·→–×…') this.glyph(c)
    this.rows = new Rows(WIDE, max, 4); this.texts = new Map(); this.pitch = 0
    const quad = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 2, 1, 3])
    const parts: Part[] = [['at', 3], ['quad', 4], ['cell', 4], ['hue', 3], ['how', 4], ['when', 4]], uniforms = { ...ink.shared, map: { value: this.map }, tilt: { value: 0 }, halo: { value: rgb(LOOK.blueDeep) } }
    // a first pass for the halos, a second for the letters, so that no letter is dimmed by its neighbour's halo
    const pass = (under: number, order: number) => batch(scene, quad, this.rows, parts, new THREE.ShaderMaterial({ uniforms: { ...uniforms, under: { value: under } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: PLACE + `
uniform float t, tilt, ratio, under; uniform vec2 view; uniform vec3 blue;
attribute vec3 at, hue; attribute vec4 quad, how, when; attribute vec4 cell;
varying vec2 uv_; flat varying vec3 c; flat varying vec4 pen;
void main(){ // how: slot, mode, em, least height in pixels (negative: gone when smaller). when: order, shown, since, weight
  slot(how.x);
  gl_Position = vec4(2., 2., 2., 1.);
  float since = t - when.z, on = clamp((since < 0. ? 9. : since) / .22, 0., 1.); if (when.y < .5) on = 1. - on;
  if (under > .5 && (mod(when.w, 4.) < .6 || mod(when.w, 4.) > 2.9)) return;
  if (s1.y < when.x || s1.w <= 0. || on <= 0. || how.z <= 0.) return;
  vec3 A = place(at); vec4 v = viewMatrix * vec4(A, 1.);
  if (-v.z < .12) return;
  float px = projectionMatrix[1][1] * view.y * .5 / -v.z * how.z * .7 / ratio, k = 1., a = 1.; // height of a capital on the screen
  if (how.w > 0.) k = max(1., how.w / px); else if (how.w < 0.) { a = smoothstep(-how.w, -how.w * 1.35, px); if (a <= 0.) return; }
  if (how.y > 1.5 && how.y < 3.5) k = min(k, (how.y > 2.5 ? 21. : 14.) / px); // and what faces the eye does not grow past this
  vec2 p = (quad.xy + position.xy * quad.zw) * how.z * k;
  float m = how.y;
  if (m > 2.5 && m < 3.5) { A.z -= smoothstep(.3, .5, tilt) * 1.1; v = viewMatrix * vec4(A, 1.); p.y -= smoothstep(.3, .5, tilt) * cell.w * k * how.z; } // over the middle of the roof from above, on its front edge from the street
  if (m > 1.5 && m < 3.5) v.xy += p;
  else {
    vec3 r = vec3(1., 0., 0.), u = vec3(0., 1., 0.);
    if (m > 3.5) { r = vec3(0., 0., -1.); u = vec3(-1., 0., 0.); }
    else if (m > .5) u = vec3(0., 0., -1.);
    v = viewMatrix * vec4(A + turn(r * p.x + u * p.y), 1.);
  }
  v.xyz *= m > 2.5 && m < 3.5 ? 1. - smoothstep(.2, .45, tilt) * min(.4, 2.2 / -v.z) - .004 : .996; // names come forward, clear of their own roof
  gl_Position = projectionMatrix * v;
  uv_ = cell.xy + vec2(position.x, 1. - position.y) * cell.z;
  c = mix(hue, s2.rgb, s2.a * step(3.5, when.w)); pen = vec4(mod(when.w, 4.), a * on * s1.w, 0., 0.);
}`, fragmentShader: `
uniform sampler2D map; uniform vec3 halo; uniform float under; varying vec2 uv_; flat varying vec3 c; flat varying vec4 pen;
void main(){ // the edge is at .5. A heavier pen moves it out; an open letter (3 and over) keeps only its outline
  float d = texture2D(map, uv_).r, w = clamp(fwidth(d) * .75, .008, .3), edge = .5 - .07 * min(pen.x, 2.);
  float ink = smoothstep(edge - w, edge + w, d);
  if (pen.x > 2.9) { edge = .36; ink = smoothstep(edge - w, edge + w, d) - smoothstep(edge + .1 - w, edge + .1 + w, d); }
  float a = under > .5 ? (pen.x > .5 && pen.x < 2.9 ? smoothstep(edge - .36, edge - .14, d) * .86 : 0.) : ink;
  a *= pen.y;
  if (a < .01) discard;
  gl_FragColor = vec4(under > .5 ? halo : c, a);
}` }), order)
    this.uniforms = uniforms; this.passes = [pass(1, 6), pass(0, 7)]
  }
  glyph(ch: string) {
    let g = this.glyphs.get(ch)
    if (g) return g
    const n = this.glyphs.size
    if (n >= (SIDE / CELL) ** 2) return this.glyphs.get('?')!
    const p = this.pen, across = p!.measureText(ch).width
    p!.clearRect(0, 0, CELL, CELL); p!.fillText(ch, PAD, CELL - PAD - 8)
    const px = p!.getImageData(0, 0, CELL, CELL).data, out = new Float64Array(CELL * CELL), inn = new Float64Array(CELL * CELL), cx = (n % (SIDE / CELL)) * CELL, cy = Math.floor(n / (SIDE / CELL)) * CELL
    for (let i = 0; i < CELL * CELL; i++) { const a = px[i * 4 + 3] / 255, d = 0.5 - a; out[i] = a === 1 ? 0 : a === 0 ? FAR : Math.max(0, d) ** 2; inn[i] = a === 1 ? FAR : a === 0 ? 0 : Math.max(0, -d) ** 2 }
    nearest(out); nearest(inn)
    for (let i = 0; i < CELL * CELL; i++) this.pixels[(cy + Math.floor(i / CELL)) * SIDE + cx + (i % CELL)] = Math.max(0, Math.min(255, 127.5 - (Math.sqrt(out[i]) - Math.sqrt(inn[i])) * 13))
    this.map.needsUpdate = true
    g = { u: cx / SIDE, v: cy / SIDE, across: across / FONT }
    this.glyphs.set(ch, g)
    return g
  }
  width(text: string, size = 1) { let w = 0; for (const c of text) w += this.glyph(c).across; return w * size }
  // at: where the anchor is, in the slot. size: the em. align: left, center, right; \n starts a new line, below.
  // order: [first letter, last letter] on the scale of the slot's drawn. minPx: never smaller than this; vanish: gone when smaller
  // colours: a colour for each letter, or one. weight: 0 a fine pen, 1 with a halo, 2 heavy, 3 open; dye takes the slot's tint
  put(key: Key, slot: number, text: string, { at, size = 0.3, colour = LOOK.line, colours = null, mode = 'front', align = 'left', order = [0, 0], minPx = 0, vanish = 0, weight = 0, dye = false, leading = 1.12, middle = false, shift = [0, 0], drop = 0 }: Lettering) {
    const lines = text.split('\n'), list: [x: number, y: number, g: Glyph, n: number][] = []
    let n = 0
    lines.forEach((line, r) => {
      const w = this.width(line)
      let x = align === 'center' ? -w / 2 : align === 'right' ? -w : 0
      const y = -r * leading + (middle ? ((lines.length - 1) * leading) / 2 - 0.35 : 0)
      for (const c of line) { const g = this.glyph(c); if (c !== ' ') list.push([x, y, g, n]); x += g.across; n++ }
      n++
    })
    const i0 = this.rows.take(key, list.length)
    const was = this.texts.get(key), shown = was ? was.shown : 1
    this.texts.set(key, { at: i0, n: list.length, shown, width: Math.max(...lines.map((l) => this.width(l))) * size, height: lines.length * leading * size })
    if (i0 < 0) return
    const o = this.rows.array, cell = CELL / FONT, plain = rgb(colour), last = Math.max(1, n - 1)
    let i = i0 * WIDE
    for (const [x, y, g, k] of list) {
      const c = colours?.[k] ? rgb(colours[k]) : plain
      o[i++] = at[0]; o[i++] = at[1]; o[i++] = at[2]
      o[i++] = x - PAD / FONT + shift[0]; o[i++] = y - (PAD + 8) / FONT + shift[1]; o[i++] = cell; o[i++] = cell
      o[i++] = g.u; o[i++] = g.v; o[i++] = CELL / SIDE; o[i++] = drop
      o[i++] = c[0]; o[i++] = c[1]; o[i++] = c[2]
      o[i++] = slot; o[i++] = MODE[mode]!; o[i++] = size; o[i++] = vanish ? -vanish : minPx
      o[i++] = order[0] + ((order[1] - order[0]) * k) / last; o[i++] = shown; o[i++] = -99; o[i++] = weight + (dye ? 4 : 0)
    }
    this.rows.sent(i0, list.length)
  }
  show(key: Key, on: boolean) { // fade one text in or out
    const q = this.texts.get(key)
    if (!q || q.shown === +on) return
    q.shown = +on
    if (q.at < 0) return
    for (let r = 0; r < q.n; r++) { const i = (q.at + r) * WIDE; this.rows.array[i + 19] = +on; this.rows.array[i + 20] = this.now ?? 0 }
    this.rows.sent(q.at, q.n)
  }
  drop(key: Key) { this.rows.drop(key); this.texts.delete(key) }
  clear() { for (const k of [...this.rows.keys.keys()]) this.drop(k) }
  // pitch: how far down the camera looks, for names that lie on roofs from above and stand up from the street
  update(dt: number, pitch: number, ink: Ink) { this.now = ink.shared.t.value; this.pitch = pitch; this.uniforms.tilt.value = pitch; const grown = this.rows.grown; for (const p of this.passes) { this.rows.grown = grown; p.ready() } }
}
