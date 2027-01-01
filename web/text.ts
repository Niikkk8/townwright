// All source text in town is one draw call: one instanced quad per page of 45 lines, one shared cell texture
// (1 texel = 1 character: glyph, colour, paint stroke, average ink) and one glyph atlas. Typing writes a few bytes.
import * as THREE from 'three'
import { colourLine } from './syntax.ts'

import { COLS, ROWS } from './metrics.ts'
import type { Lang } from './syntax.ts'
import type { PageRow } from './types.ts'
const GRID = 16, CW = 64, CH = 128, SLOTS = 256, FIRST = 32, ASCII = 95, CUT = 95, UNKNOWN = 96
const ACROSS = 37, TEXW = ACROSS * COLS // under 4096
export const hex = (h: number): [r: number, g: number, b: number] => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]

export class Atlas {
  font: string
  map: Map<string, number>
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D | null
  cover: Uint8Array
  next: number
  texture: THREE.CanvasTexture
  constructor(font: string) {
    const c = (this.canvas = document.createElement('canvas'))
    c.width = GRID * CW; c.height = GRID * CH
    this.ctx = c.getContext('2d', { willReadFrequently: true })
    this.font = font; this.cover = new Uint8Array(SLOTS); this.map = new Map(); this.next = 97
    for (let i = 0; i < ASCII; i++) this.draw(i, String.fromCharCode(FIRST + i))
    this.draw(CUT, '…'); this.draw(UNKNOWN, '□')
    this.texture = new THREE.CanvasTexture(c)
    this.texture.flipY = false
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.texture.anisotropy = 8
  }
  draw(slot: number, ch: string) {
    const x = (slot % GRID) * CW, y = Math.floor(slot / GRID) * CH, g = this.ctx
    g!.save(); g!.beginPath(); g!.rect(x, y, CW, CH); g!.clip()
    g!.fillStyle = '#fff'; g!.font = `600 100px ${this.font}`
    const w = g!.measureText(ch).width || CW
    g!.translate(x + CW / 2, y + 96); g!.scale(Math.min(1.05, (CW - 2) / w), 1); g!.fillText(ch, -w / 2, 0); g!.restore()
    const px = g!.getImageData(x, y, CW, CH).data
    let sum = 0
    for (let i = 3; i < px.length; i += 4) sum += px[i]
    this.cover[slot] = Math.round(sum / (CW * CH))
  }
  slot(ch: string) {
    const c = ch.codePointAt(0)
    if (c! >= FIRST && c! < FIRST + ASCII) return c! - FIRST
    let s = this.map.get(ch)
    if (s === undefined) {
      if (this.next >= SLOTS) return UNKNOWN
      this.map.set(ch, (s = this.next++)); this.draw(s, ch); this.texture.needsUpdate = true
    }
    return s
  }
}

const VERT = `
in vec2 iAt; in float iRows; in vec3 iWall; in float iLit;
out vec2 vP; out vec2 vWorld; out float vDist; flat out vec2 vAt; flat out float vRows; flat out vec3 vWall; flat out float vLit;
void main(){
  vP = vec2(uv.x * ${COLS + 4}. - 2.6, (1.-uv.y) * (iRows + 1.2) - .6); vAt = iAt; vRows = iRows; vWall = iWall; vLit = iLit;
  vec4 w = instanceMatrix * vec4(position, 1.); vWorld = vec2(w.x + w.z * .37, w.y);
  vec4 m = viewMatrix * w; vDist = -m.z; gl_Position = projectionMatrix * m;
}`
const FRAG = `
precision highp float; precision highp usampler2D;
uniform usampler2D cells; uniform sampler2D atlas; uniform vec4 strokes[256]; uniform float now; uniform vec3 inks[5]; uniform vec3 fog; uniform vec2 fogAt;
in vec2 vP; in vec2 vWorld; in float vDist; flat in vec2 vAt; flat in float vRows; flat in vec3 vWall; flat in float vLit; out vec4 o;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
// how wet: solid paint for 9 s, dry by 14, then a stain that stays all session
float wetness(float born){ float a = now - born; return mix(.2, 1., 1. - smoothstep(9., 14., a)); }
void main(){
  vec2 p = vP, dx = dFdx(p), dy = dFdy(p); float size = max(length(dx), length(dy));
  ivec2 c = ivec2(clamp(floor(p), vec2(0.), vec2(${COLS - 1}., vRows - 1.))); vec2 f = p - vec2(c);
  float n = ns(vWorld * vec2(1.3, 2.2)) * .6 + ns(vWorld * vec2(9., 2.)) * .4;
  vec3 wall = vWall * (.9 + .22 * n);
  // hand painted edge
  vec2 e = min((p + vec2(2.6, .6)) * vec2(.5, 1.), (vec2(${COLS + 1}.4, vRows + .6) - p) * vec2(.5, 1.));
  float edge = min(e.x, e.y) - ns(vWorld * vec2(9., 5.)) * .24;
  if (edge < 0. && size < .6) discard;
  vec3 col = wall;
  ivec2 at = ivec2(vAt);
  bool on = p.x >= 0. && p.x < ${COLS}. && p.y >= 0. && p.y < vRows;
  uvec4 t = on ? texelFetch(cells, at + c, 0) : uvec4(0u);
  float band = 0.;
  if (t.b > 0u) {
    vec4 s = strokes[t.b]; float w = wetness(s.w), age = now - s.w;
    // roller strip: ragged top and bottom, fine streaks along it, a sheen that runs off as it dries
    float y = f.y + (ns(vec2(p.x * .35, float(c.y) * 3.1)) - .5) * .16;
    float strip = smoothstep(.0, .06, y - .015) * (1. - smoothstep(.94, 1., y));
    band = w * mix(strip, 1., smoothstep(.12, .4, size));
    vec3 paint = s.rgb * (.93 + .1 * ns(vec2(p.x * .5, f.y * 14. + float(c.y) * 7.)));
    paint += .16 * smoothstep(.16, .0, abs(f.y - .2)) * w * (1. - smoothstep(0., 8., age));
    col = mix(col, paint, band);
  }
  // drips from the line above, only onto bare wall
  if (on && c.y > 0 && size < .3) {
    uvec4 u = texelFetch(cells, at + c - ivec2(0, 1), 0);
    if (u.b > 0u && t.b == 0u) {
      vec4 s = strokes[u.b]; float r = h1(vec2(float(c.x), float(u.b))), age = now - s.w;
      if (r > .88) {
        float len = fract(r * 91.) * .75 * (1. - exp(-age * .7)), x = abs(f.x - .5);
        float d = (1. - smoothstep(.1, .2, x)) * (1. - smoothstep(len - .08, len, f.y));
        col = mix(col, s.rgb * .96, d * wetness(s.w));
      }
    }
  }
  if (size > .9) { // far away a pixel covers many letters: average some instead of picking one
    vec3 sum = vec3(0.); vec2 span = vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y)));
    for (int i = 0; i < 8; i++) {
      vec2 q = p + (vec2(float(i % 4) * .333, float(i / 4) + .25 * float(i % 2)) - vec2(.5, .6)) * span;
      if (q.x < 0. || q.x >= ${COLS}. || q.y < 0. || q.y >= vRows) { sum += wall; continue; }
      uvec4 u = texelFetch(cells, at + ivec2(q), 0); vec3 b = wall;
      if (u.b > 0u) b = mix(b, strokes[u.b].rgb, wetness(strokes[u.b].w));
      sum += mix(b, u.g == 1u ? mix(wall, inks[0], .56) : inks[u.g], u.r > 0u ? min(1., float(u.a) / 255. * 1.3) * (u.b > 0u ? .5 : 1.) : 0.);
    }
    col = sum / 8.;
  } else if (t.r > 0u) {
    float g = float(t.r); vec2 q = vec2(mod(g, ${GRID}.), floor(g / ${GRID}.)), i = vec2(.5/${CW}., .5/${CH}.);
    vec2 gx = clamp(dx, -.125, .125) / ${GRID}., gy = clamp(dy, -.125, .125) / ${GRID}.;
    float ink = mix(textureGrad(atlas, (q + clamp(f, i, 1.-i)) / ${GRID}., gx, gy).a, float(t.a) / 255. * 1.25, smoothstep(.25, .8, size));
    vec3 k = t.g == 1u ? mix(wall, inks[0], .56) : inks[t.g];
    k = mix(k, vec3(.10,.075,.06), smoothstep(.42, .58, band));
    col = mix(col, k, min(ink, 1.));
  }
  col *= vLit;
  o = vec4(mix(col, fog, smoothstep(fogAt.x, fogAt.y, vDist) * .8), 1.);
}`

/** One GPU upload of cells: three keeps the handle and the version it last sent on its own record of the texture. */
type Sent = { __webglTexture?: WebGLTexture; __version?: number }
type TextUniforms = {
  cells: { value: THREE.DataTexture | null }
  atlas: { value: THREE.Texture }
  now: { value: number }
  strokes: { value: THREE.Vector4[] } // a colour, and when the stroke began
  inks: { value: THREE.Vector3[] }
  fog: { value: THREE.Vector3 }
  fogAt: { value: THREE.Vector2 }
}
export class Pages {
  renderer: THREE.WebGLRenderer
  free!: number[]
  atlas: Atlas
  uniforms: TextUniforms
  material: THREE.ShaderMaterial
  object: THREE.Group
  dirty: Set<number>
  strip: Uint8Array
  used!: number
  data!: Uint8Array | null
  cap!: number
  texture?: THREE.DataTexture
  mesh!: THREE.InstancedMesh
  constructor(renderer: THREE.WebGLRenderer, count: number) {
    this.renderer = renderer
    this.atlas = new Atlas('"JetBrains Mono", Consolas, Menlo, monospace')
    this.uniforms = {
      cells: { value: null }, atlas: { value: this.atlas.texture }, now: { value: 0 },
      strokes: { value: Array.from({ length: 256 }, () => new THREE.Vector4(1, 1, 1, -1e6)) },
      inks: { value: [0xfbf1dc, 0, 0xffd977, 0xffa58c, 0x9ce8cf].map((h) => new THREE.Vector3(...hex(h))) },
      fog: { value: new THREE.Vector3() }, fogAt: { value: new THREE.Vector2(200, 900) },
    }
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms })
    this.object = new THREE.Group()
    this.dirty = new Set()
    this.strip = new Uint8Array(COLS * ROWS * 4)
    this.reset(count)
  }
  reset(count: number) { this.free = []; this.used = 0; this.data = null; this.grow(count) }
  grow(min: number) {
    const max = this.renderer.capabilities.maxTextureSize, down = Math.min(Math.floor(max / ROWS), Math.ceil((min * 1.2 + 60) / ACROSS))
    const cap = down * ACROSS
    if (this.data && cap <= this.cap) return false
    const data = new Uint8Array(TEXW * down * ROWS * 4)
    if (this.data) data.set(this.data)
    this.data = data; this.cap = cap
    this.texture?.dispose()
    this.texture = new THREE.DataTexture(data, TEXW, down * ROWS, THREE.RGBAIntegerFormat, THREE.UnsignedByteType)
    this.texture.internalFormat = 'RGBA8UI'; this.texture.needsUpdate = true
    this.uniforms.cells.value = this.texture
    const old = this.mesh, g = new THREE.PlaneGeometry(1, 1), attr = (n: string, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); if (old && this.used) a.array.set(old.geometry.attributes[n].array); g.setAttribute(n, a) }
    attr('iAt', 2); attr('iRows', 1); attr('iWall', 3); attr('iLit', 1)
    this.mesh = new THREE.InstancedMesh(g, this.material, cap)
    if (old) { if (this.used) this.mesh.instanceMatrix.array.set(old.instanceMatrix.array); this.object.remove(old); old.geometry.dispose(); old.dispose() }
    this.mesh.frustumCulled = false; this.mesh.count = this.used
    this.object.add(this.mesh)
    return true
  }
  take() {
    if (this.free.length) return this.free.pop()
    if (this.used >= this.cap && !this.grow(this.used + 40)) return -1 // texture is full: that page stays blank
    this.mesh.count = this.used + 1
    return this.used++
  }
  give(s: number) { if (s < 0) return; this.mesh.setMatrixAt(s, ZERO); this.mesh.instanceMatrix.needsUpdate = true; this.free.push(s) }
  place(s: number, m: THREE.Matrix4, rows: number, wall: number, lit: number) {
    if (s < 0) return
    const a = this.mesh.geometry.attributes
    this.mesh.setMatrixAt(s, m); this.mesh.instanceMatrix.needsUpdate = true
    a.iAt.setXY(s, (s % ACROSS) * COLS, Math.floor(s / ACROSS) * ROWS); a.iRows.setX(s, rows); a.iWall.setXYZ(s, ...hex(wall)); a.iLit.setX(s, lit)
    for (const k in a) if (k[0] === 'i' && k !== 'index') a[k].needsUpdate = true
  }
  // rows: [{ s, st, shown, wipe }]; writes lines from..from+ROWS into the slot
  write(slot: number, rows: PageRow[], from: number) {
    if (slot < 0) return
    const x0 = (slot % ACROSS) * COLS, y0 = Math.floor(slot / ACROSS) * ROWS, d = this.data, cover = this.atlas.cover
    for (let r = 0; r < ROWS; r++) {
      let o = ((y0 + r) * TEXW + x0) * 4
      d!.fill(0, o, o + COLS * 4)
      const row = rows[from + r]
      if (!row) continue
      const shown = row.shown ?? 1e9, line = row.s, cols = row.col, st = row.st! | 0
      let col = 0, i = 0, ink = false
      for (const ch of line) {
        if (col >= shown) break
        if (col === COLS) { d![o - 4] = CUT; d![o - 1] = cover[CUT]; break }
        const g = this.atlas.slot(ch)
        if (g) ink = true
        d![o] = g; d![o + 1] = cols![i]; d![o + 3] = cover[g]
        if (st && ink) d![o + 2] = st
        o += 4; col++; i += ch.length
      }
      // the roller runs two cells ahead of the brush, and an empty new line still gets a dab
      if (st) for (let k = 0; k < 2 && col < COLS; k++, col++, o += 4) if (ink || !line.trim()) d![o + 2] = st
      if (row.wipe) for (let k = 0, q = ((y0 + r) * TEXW + x0) * 4; k < Math.min(COLS, row.wipe); k++, q += 4) { d![q] = 0; d![q + 2] = row.wipeSt! }
    }
    this.dirty.add(slot)
  }
  flush() {
    const tex = (this.renderer.properties.get(this.texture) as Sent).__webglTexture
    if (!this.dirty.size || !tex || this.texture!.version !== (this.renderer.properties.get(this.texture) as Sent).__version) return // first upload takes everything
    if (this.dirty.size > 300) { this.texture!.needsUpdate = true; this.dirty.clear(); return }
    const gl = this.renderer.getContext() as WebGL2RenderingContext, st = this.renderer.state
    st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, tex)
    st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const s of this.dirty) {
      const x = (s % ACROSS) * COLS, y = Math.floor(s / ACROSS) * ROWS
      for (let r = 0; r < ROWS; r++) { const o = ((y + r) * TEXW + x) * 4; this.strip.set(this.data!.subarray(o, o + COLS * 4), r * COLS * 4) }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, COLS, ROWS, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, this.strip)
    }
    this.dirty.clear()
  }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
export const colourRow = (row: PageRow, inBlock: boolean, lang: Lang) => {
  if (row.col && row.inb === inBlock) return row.outb
  const { colours, inBlock: b } = colourLine(row.s, inBlock, lang)
  row.col = colours; row.inb = inBlock
  return (row.outb = b)
}
