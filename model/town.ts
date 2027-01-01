// Buildings made of their own code. A line is a board; a top level block is a storey; an insert lifts everything above it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Atlas } from '../web/text.ts'
import { colourLine, langOf } from '../web/syntax.ts'
import { BACK, CELL, COLS, CORNICE, LH, PLINTH, RISE, ROAD, frame, hash, memo, plan, recall, storeys, wide, wingsOf } from './plan.ts'
import { HUES, uni, white } from './light.ts'
import { INKS, UNPACK, coat } from './colour.ts'
import { links, spans } from './links.ts'
import { FH, groundFloor, roof, storey, walls, windows } from './facade.ts'
import { ACCENT, GLASS, ROOF, TRIM, WALL, far, geometry, material } from './kit.ts'
import { kindOf } from './colour.ts'
import { NATURE, clearPark, streets } from './props.ts'
import type { TownMessage } from '../types/protocol.ts'
import type { Folder, Ground, House, Link, Paint, Park, PutBox, PutPiece, Row, Span, Spot, TownPlan, Tree, WrittenRow } from './types.ts'
const ACROSS = 37, UNIT = () => new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)
const crate = () => { const g = UNIT(), i = [...g.index!.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30), ...i.slice(18, 24), ...i.slice(30)]); return g } // underside and back last, so they can be left out
const board = () => { const g = UNIT(), i = [...g.index!.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30)]); return g } // no back, no underside
export const tidy = (s: string) => s.replace(/\t/g, '  ').replace(/\s+$/, '')
/** The pieces of one neighbourhood: also where it is, and how it looks from far away. */
type NearPool = Pool & Required<Pick<Pool, 'lod' | 'box' | 'ball'>>
const CHUNK = 88
const mkRow = (s: string): Row => ({ s, k: 1, w: 1, pop: 0, born: -1, slot: -1 })

// Many copies of one shape. Runs of neighbours can be claimed, so an edit uploads only its own building.
const facet = (g: THREE.BufferGeometry) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g }
const blob = (n = 1) => { const g = new THREE.IcosahedronGeometry(0.5, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash('b' + p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2)) - 0.5) * 0.16; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } return facet(g).translate(0.5, 0.5, 0.5) }
const pine = () => { const o: THREE.BufferGeometry[] = []; for (const [y, r, h] of [[0, 0.5, 0.5], [0.27, 0.39, 0.42], [0.52, 0.27, 0.48]]) o.push(facet(new THREE.ConeGeometry(r, h, 7)).translate(0.5, y + h / 2, 0.5)); return mergeGeometries(o) }
const LEAF = ['#86a874', '#9dbb7c', '#74987a', '#b3c481', '#8fb08c'], WARM = ['#e2b06a', '#dd9a78', '#e7bcae', '#d9c27a']
class Pool {
  cap: number
  free: number[]
  used: number
  x: Record<string, THREE.InstancedBufferAttribute>
  m: THREE.InstancedMesh
  a: THREE.TypedArray
  lod?: [near: THREE.BufferGeometry, far: THREE.BufferGeometry | null]
  lo?: number
  hi?: number
  box?: THREE.Box3
  ball?: THREE.Sphere
  hide?: number
  wider?: boolean
  far?: boolean
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, extra: Record<string, number> = {}) {
    this.cap = cap; this.used = 0; this.free = []; const g = geo; this.x = {}
    for (const k in extra) g.setAttribute(k, (this.x[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * extra[k]), extra[k])))
    this.m = new THREE.InstancedMesh(g, mat, cap); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; this.m.count = 0; this.a = this.m.instanceMatrix.array
  }
  take(n = 1) { if (n === 1 && this.free.length) return this.free.pop()!; const i = this.used; if (i + n > this.cap) return -1; this.used += n; this.m.count = this.used; return i }
  drop(i: number) { if (i < 0) return; this.a.fill(0, i * 16, i * 16 + 16); this.touch(i, 1); this.free.push(i) }
  // full: the same pool again, twice the size, in the old one's place
  grow() {
    const old = this.m, m = new THREE.InstancedMesh(old.geometry, old.material, this.cap * 2)
    Object.assign(m, { castShadow: old.castShadow, receiveShadow: old.receiveShadow, frustumCulled: old.frustumCulled, visible: old.visible, boundingSphere: old.boundingSphere })
    m.instanceMatrix.array.set(this.a); m.count = old.count
    for (const k in this.x) { const a = this.x[k]; if (old.geometry.getAttribute(k) !== a) continue; const b = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2 * a.itemSize), a.itemSize); b.array.set(a.array); this.x[k] = b; for (const g of this.lod ?? [old.geometry]) g?.setAttribute(k, b) }
    if (old.instanceColor) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 6).fill(1), 3); m.instanceColor.array.set(old.instanceColor.array); this.x.c = m.instanceColor }
    m.userData = old.userData; m.layers.mask = old.layers.mask; old.parent!.add(m); old.removeFromParent(); old.dispose(); this.m = m; this.a = m.instanceMatrix.array; this.cap *= 2
  }
  // many small writes, one upload
  mark(i: number) { this.lo = Math.min(this.lo ?? i, i); this.hi = Math.max(this.hi ?? i, i) }
  send() { if (this.lo === undefined) return; this.touch(this.lo, this.hi! - this.lo + 1); this.lo = this.hi = undefined }
  tinted() { this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); this.x.c = this.m.instanceColor }
  tint(i: number, c: THREE.Color) { if (i >= 0) c.toArray(this.m.instanceColor!.array, i * 3) }
  put(i: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) { if (i < 0) return; const a = this.a, o = i * 16, c = Math.cos(yaw), s = Math.sin(yaw); a[o] = c * w; a[o + 1] = 0; a[o + 2] = -s * w; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = h; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * d; a[o + 9] = 0; a[o + 10] = c * d; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1 }
  touch(i: number, n: number) { if (i < 0) return; for (const t of [this.m.instanceMatrix, ...Object.values(this.x)]) { t.addUpdateRange(i * t.itemSize, n * t.itemSize); t.needsUpdate = true } }
}
// which of a model's own colours a building paints over
const PAINTS = (name: string): Paint => name.includes('roof-flat-border') ? { '15,3': TRIM, '13,3': ROOF } : name.includes('awning') && name.startsWith('mod/roof') ? { '13,3': TRIM, '1,2': ACCENT, '9,3': TRIM } : name.startsWith('kit/') ? { all: TRIM } : name.startsWith('mod/') && !name.includes('detail') ? { '15,3': WALL, '11,2': GLASS, '1,2': ACCENT, '13,3': TRIM, '9,3': TRIM, '1,3': ROOF } : {}
// trees: round ones turn autumn here and there, pines stay dark
const ROUND = ['round-a', 'round-b', 'round-c', 'round-a'], PINES = ['pine-a', 'pine-b']
const GREENS = [0x6fae52, 0x88bb58, 0x5a9a5e, 0xa3bf55, 0x74b06a], AUTUMN = [0xeba23c, 0xdd7a45, 0xe8b64a, 0xd96a55], DARK = [0x4d8a58, 0x3f7c62, 0x5b8f4e]
const BARK = 0x8d6246
const LEAVES = 'vec3 k = abs(vNw); k *= k; k /= k.x + k.y + k.z; float a = texture2D(nz, vP.yz * .75).b * k.x + texture2D(nz, vP.xz * .75).b * k.y + texture2D(nz, vP.xy * .75).b * k.z, c = texture2D(nz, vP.yz * 2.1).g * k.x + texture2D(nz, vP.xz * 2.1).g * k.y + texture2D(nz, vP.xy * 2.1).g * k.z, near = 1. - smoothstep(.04, .2, fwidth(vP.x)); rough = .95; if (vM < 1.5) { diffuseColor.rgb *= 1. + ((a - .5) * .9 + (c - .5) * .7) * near; relief = (a * .06 + c * .03) * near; } else { relief = c * .02 * near; diffuseColor.rgb *= .85 + .3 * c; }'
const SWAY = 'float sw = sin(now * 1.25 + iw[3].x * .31 + iw[3].z * .17) + .5 * sin(now * 2.3 + iw[3].x); if (mk > .5) { transformed.x += sw * .02 * position.y; transformed.z += sw * .012 * position.y; } transformed *= step(clear, distance(iw[3].xyz, cameraPosition));'
// Openings are drawn, not built: a dark back plane shifted by the view angle, so they read as deep.
const HOLES = `
varying vec3 vK; varying vec3 vC, vD;
float rect(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
float hole(vec2 p, vec2 b, float arch){ float d = rect(p, b); if (arch > .5) { vec2 q = p - vec2(0., b.y - b.x); d = max(d, q.y > 0. ? length(q) - b.x : -1.); } return d; }
vec3 ground(float k){ int h = int(floor(k / 10.)); float l = floor(k - float(h) * 10.); vec3 c = h == 0 ? hues[0] : h == 1 ? hues[1] : h == 2 ? hues[2] : h == 3 ? hues[3] : h == 4 ? hues[4] : h == 5 ? hues[5] : h == 6 ? hues[6] : h == 7 ? hues[7] : h == 8 ? hues[8] : h == 9 ? hues[9] : hues[10];
  float fine = texture2D(nz, vP.xz * .085).g; vec3 r;
  if (l > 8.5) { vec2 s = vP.xz / .42; s.x += step(1., mod(s.y, 2.)) * .5; vec2 e = min(fract(s), 1. - fract(s)) * .42; float joint = (1. - smoothstep(.012, .012 + fwidth(vP.x), min(e.x, e.y))) * (1. - smoothstep(.04, .14, fwidth(vP.x))); float stone = fract(sin(dot(floor(s), vec2(41.3, 289.1))) * 43758.5); r = mix(c, vec3(.84, .75, .62), .80) * (.84 + .2 * stone + .08 * fine) * (1. - .3 * joint); relief = smoothstep(0., .04, min(e.x, e.y)) * .02 * (1. - smoothstep(.04, .14, fwidth(vP.x))) + fine * .008; }
  else if (l > 7.5) { glow += c * c * .8; r = mix(c * c * .72, vec3(.96, .93, .87), .12); } // the edge line
  else { r = mix(c, vec3(.90, .86, .76), .14 + l * .09); glow += c * c * mix(.10, .05, l / 6.); if (abs(vNl.y) < .5) r *= mix(vec3(1.), c, .7) * .92;
    else { float open = 1. - smoothstep(.1, 2.4, hmap(2, vP.xz) - vP.y), m = texture2D(nz, vP.xz * .012).r; float grass = open * smoothstep(.14, .36, m * .7 + fine * .3), speck = texture2D(nz, vP.xz * .41).b, far = smoothstep(.05, .3, fwidth(vP.x));
      vec3 turf = mix(vec3(.25, .43, .13), vec3(.42, .56, .19), smoothstep(.3, .7, fine)) * (1. + (speck - .5) * .5 * (1. - far));
      vec2 tile = abs(fract(vP.xz / .9) - .5); // the yards in front of houses are paved in squares
      float seam = smoothstep(.5 - .02 - fwidth(vP.x), .5 - .02, max(tile.x, tile.y)) * (1. - smoothstep(.04, .12, fwidth(vP.x)));
      r = mix(r * (.95 + .1 * fine) * (1. - .12 * seam), turf, grass * .85); relief = (1. - grass) * (1. - seam) * .012 + grass * speck * .09 * (1. - far); rough = mix(.82, 1., grass); } } // meadow where nothing stands
  return r;
}
vec3 road(){ // asphalt with a dashed middle line and a kerb
  float fine = texture2D(nz, vP.xz * .3).b, aa = fwidth(vP.z) * .6;
  vec3 c = vec3(.105, .13, .165) + (fine - .5) * .035;
  if (vNl.y < .5) return c;
  float grit = texture2D(nz, vP.xz * 1.7).g; relief = grit * .012 * (1. - smoothstep(.02, .1, aa)); rough = .62 + .3 * texture2D(nz, vP.xz * .06).r; c *= .82 + .36 * grit;
  float mid = 1. - smoothstep(.035, .035 + aa, abs(vL.z - .5) * vS.z), dash = step(.45, fract(vP.x * .8)), edge = smoothstep(.0, aa, .09 - min(vL.z, 1. - vL.z) * vS.z);
  return mix(c, vec3(.82, .78, .62), max(mid * dash, edge * .55) * (1. - smoothstep(.06, .2, aa)));
}
void cladding(inout vec3 col){
  if (abs(vNl.y) > .5) return;
  { float big = texture2D(nz, vec2(vP.x + vP.z, vP.y * 2.6) * .028).g, run = texture2D(nz, vec2((vP.x + vP.z) * .5, vP.y * .045)).b; col *= .9 + .18 * big - .07 * smoothstep(.55, .85, run); } // no wall is one flat colour: patches, and streaks where rain runs
  if (vK.y < .1 || vK.y > 1.5) return;
  float wide = abs(vNl.z) > .5 ? vS.x : vS.z; vec2 p = vec2((abs(vNl.z) > .5 ? vL.x : vL.z) * wide, vL.y * vS.y);
  float aa = max(fwidth(p.x), fwidth(p.y)), near = 1. - smoothstep(.025, .09, aa);
  if (vK.y < .5) { // a board of code: a pale edge round it and a soft shadow under the top one
    float edge = min(min(p.x, wide - p.x), min(p.y, vS.y - p.y));
    col = mix(col, col * 1.09 + .03, (1. - smoothstep(.03, .03 + aa, edge)) * near); relief = smoothstep(0., .035, edge) * .012 * near; return; }
  float kind = fract(vK.x * 5.3);
  if (kind < .4) { vec2 s = vec2(p.x / .34, p.y / .13); s.x += step(1., mod(s.y, 2.)) * .5; vec2 e = min(fract(s), 1. - fract(s)) * vec2(.34, .13);
    float joint = 1. - smoothstep(.009, .009 + aa, min(e.x, e.y)), one = fract(sin(dot(floor(s), vec2(12.9, 78.2))) * 43758.5);
    col *= 1. + near * ((one - .5) * .34 - joint * .28); relief = (smoothstep(0., .022, min(e.x, e.y)) * .016 + one * .004) * near; rough = .82 + one * .15; }
  else if (kind < .72) { col *= 1. - near * (.24 * (1. - smoothstep(0., .035 + aa, mod(p.y, .17))) - .06 * fract(p.y / .17)); relief = -fract(p.y / .17) * .022 * near; rough = .7; }
  else { float a1 = texture2D(nz, p * .21).b, a2 = texture2D(nz, p * .83).g; col *= .9 + .14 * a1 + .07 * a2; relief = (a1 * .006 + a2 * .006) * near; }
}
void holes(inout vec3 col){
  vec3 n = vNl; if (abs(n.y) > .5 || vK.y < .5 || n.z > .5) return;
  float wide = abs(n.z) > .5 ? vS.x : vS.z; vec2 p = vec2((abs(n.z) > .5 ? vL.x : vL.z) * wide, vL.y * vS.y);
  bool arch = vK.y > 1.5; vec2 cell = arch ? vec2(2.1, vS.y) : vec2(1.15, 1.62);
  float nx = max(1., floor((wide - .5) / cell.x)); float pad = (wide - nx * cell.x) * .5; p.x -= pad;
  if (p.x < 0. || p.x > nx * cell.x) return; if (arch && vS.y < .9) return;
  if (!arch && (p.y > vS.y - .5 || p.y < .3)) return; if (!arch) p.y -= .3;
  vec2 id = floor(p / cell), f = (fract(p / cell) - .5) * cell; float rnd = fract(sin(dot(id + vK.x * 91., vec2(12.99, 78.23))) * 43758.5);
  if (!arch && (rnd > .82 || p.y - f.y + .5 * cell.y > vS.y - .75)) return; if (arch && rnd > .8) return;
  vec2 b = arch ? vec2(.62, vS.y * .5 - .16) : vec2(.24, .46); float ar = arch ? 1. : step(.5, fract(vK.x * 7.3)); if (arch) f.y += .16;
  float d = hole(f, b, ar), aa = fwidth(p.x) * 1.2, soft = smoothstep(.5, .16, aa);
  if (d > aa) { if (vK.z < .5) return; vec3 trim = vec3(.88, .82, .70);
    if (!arch && ar < .5 && fract(rnd * 13.7) < .55) { float s = rect(vec2(abs(f.x) - .36, f.y), vec2(.09, .47)); col = mix(col, vD * mix(.8, 1.05, step(.3, fract(f.y * 9.))), (1. - smoothstep(-aa, aa, s)) * soft); }
    col = mix(col, trim, (1. - smoothstep(-aa, aa, hole(f, b + vec2(.055), ar))) * soft); if (!arch) col = mix(col, trim, (1. - smoothstep(-aa, aa, rect(f + vec2(0., b.y + .08), vec2(b.x + .11, .045)))) * soft); return; }
  vec3 v = normalize(vP - cameraPosition), t = abs(n.z) > .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.); float into = max(.12, abs(dot(v, n))), deep = arch ? .55 : .17;
  vec2 g = f + vec2(dot(v, t), v.y) / into * deep; float e = hole(g, b, ar);
  rough = mix(rough, .07, step(e, 0.) * soft); metal = .25 * step(e, 0.) * soft; relief = -.03 * step(e, 0.) * soft;
  vec3 inside = e < 0. ? (arch ? vec3(.17, .20, .26) : vec3(.20, .29, .37)) * mix(.8, 1.15, smoothstep(b.y, -b.y, g.y)) : vec3(.62);
  if (!arch && fract(rnd * 57.3) < .5) glow += vec3(1., .62, .27) * mix(.75, 1.25, fract(rnd * 31.)) * (1. - smoothstep(-aa, aa, d));
  col = mix(vK.z > .5 ? inside * (e < 0. ? 1. : .9) : col * inside, col, smoothstep(-aa, aa, d));
}`
const TEXT = `
precision highp usampler2D; varying vec3 vC;
${INKS}
uniform usampler2D cells; uniform sampler2D atlas; varying vec4 vA; varying vec4 vB;
void text(inout vec3 col){
  float age = now - vB.x; bool fresh = vB.x >= 0.; float g = fresh ? 1. - .62 * smoothstep(14., 40., age) : 0.;
  vec3 green = vec3(.035, .30, .165); col = mix(col, green, g);
  if (vNl.z < .5) return;
  vec2 p = vec2(mix(vA.z, vA.w, vL.x), 1. - vL.y); float size = fwidth(p.x); vec3 dark = mix(vec3(.022, .030, .045), vec3(.93, 1., .96), step(.42, g));
  if (p.x < 0. || p.x >= ${COLS}. ) return; float far = smoothstep(.45, 1.3, size);
  float c = floor(p.x); uvec4 t = texelFetch(cells, ivec2(vA.xy) + ivec2(int(c), 0), 0); float ink = 0.; float tone = 1.;
  if (t.r > 0u && far < 1.) {
    float s = float(t.r); vec2 q = vec2(mod(s, 16.), floor(s / 16.)), f = vec2(p.x - c, p.y), i = vec2(.5 / 64., .5 / 128.);
    ink = textureGrad(atlas, (q + clamp(f, i, 1. - i)) / 16., vec2(clamp(dFdx(p.x), -.125, .125), 0.) / 16., vec2(0., clamp(dFdy(p.y), -.125, .125)) / 16.).a;
    tone = t.g == 1u ? .8 : 1.; if (g < .42) { dark = mix(inkOf(t.g), dark, far); if (night > .7) dark = mix(dark / max(dark.r, max(dark.g, dark.b)), vec3(1., .95, .86), .5); } // letters light up at night
  }
  if (vB.z > .5) { vec3 h = hues[int(vB.z - .5)]; col = h * h * h * .16; dark = vec3(.98); glow += h * h * .10 + ink * vec3(.9); } else glow += col * .13 + (night > .7 && g < .42 ? dark * ink * tone * .55 * (1. - far) : vec3(0.));
  col = mix(col, dark, mix(min(1., ink * 1.15) * tone, vB.y, far));
}`
const prism = () => { const g = new THREE.BufferGeometry(), v: Spot[] = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0.5], [1, 1, 0.5]], t = [3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 0, 3, 4, 2, 1, 5]; g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap((i) => v[i]), 3)); g.computeVertexNormals(); return g }

export class Town {
  scene: THREE.Scene
  fresh!: number[]
  r: THREE.WebGLRenderer
  atlas: Atlas
  root: THREE.Group | null
  houses!: Map<string, House>
  busy!: Set<House>
  parks!: Park[]
  sent!: Set<string>
  slots!: number
  down!: number
  data!: Uint8Array
  tex?: THREE.DataTexture
  textMat!: THREE.MeshStandardMaterial
  box?: Pool
  pools!: Map<string, Pool>
  plainMat!: THREE.MeshStandardMaterial
  trim!: Map<string, Record<'deco' | 'fine' | 'glass', Pool>>
  glass!: THREE.MeshStandardMaterial
  lines!: Map<string, Pool>
  plan!: TownPlan
  links!: Link[]
  over!: Map<string, Span>
  name?: string
  lampAt!: Spot[]
  small!: THREE.InstancedMesh[]
  gardens?: Ground[]
  sink?: House[]
  traffic!: (now: number) => void
  lit!: boolean
  bits!: Record<string, [THREE.InstancedMesh, number][]>
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.r = renderer; this.scene = scene; this.atlas = new Atlas('"JetBrains Mono", Consolas, monospace'); uni.atlas.value = this.atlas.texture; this.root = null
  }
  build(msg: TownMessage, saved: string | null = null) {
    this.root?.removeFromParent(); this.root = new THREE.Group(); this.scene.add(this.root); this.houses = new Map(); this.busy = new Set(); this.parks = []; this.sent = new Set()
    const files = msg.files.filter((f) => f.lines.length), all = files.reduce((s, f) => s + f.lines.length, 0)
    this.slots = 0; this.down = Math.ceil((all * 1.15 + 3000) / ACROSS); this.data = new Uint8Array(ACROSS * COLS * this.down * 4); this.fresh = []
    this.tex?.dispose(); this.tex = new THREE.DataTexture(this.data, ACROSS * COLS, this.down, THREE.RGBAIntegerFormat, THREE.UnsignedByteType); this.tex.internalFormat = 'RGBA8UI'; uni.cells.value = this.tex
    const vA = UNPACK + 'varying vec3 vC; attribute vec4 iA; attribute vec4 iB; varying vec4 vA; varying vec4 vB;'
    this.textMat = white({ color: 0xffffff, common: TEXT, vert: vA, begin: 'vA = iA; vB = iB; vC = iB.w > 0. ? unpack(iB.w) : vec3(.94);', front: 'diffuseColor.rgb = vC * (vB.z > .5 ? 1. : 1. - mix(.74, .22, smoothstep(30., 80., distance(vP, cameraPosition))) * smoothstep(.55, .95, night)); text(diffuseColor.rgb);' })
    const boxMat = white({ color: 0xffffff, common: HOLES, vert: UNPACK + 'attribute vec4 iK; varying vec3 vK, vC, vD;', begin: 'vK = iK.xyw; vK.z = step(.5, iK.z); vC = unpack(iK.z); vD = unpack(iK.w);', front: 'diffuseColor.rgb *= vK.x > 9. ? ground(vK.x - 9.99) : vK.x < -2.5 ? road() : vK.x < -1.5 ? vec3(.035, .36, .19) : vK.z > .5 ? (vK.y < -.5 ? mix(vC, vec3(.93, .89, .80), step(.5, fract(vP.z * 1.9)) * step(.5, abs(vNl.y) + abs(vNl.x))) : vC) : vK.x < 0. ? vec3(.80, .84, .88) : mix(vec3(.93, .935, .94), vec3(.985, .985, .98), fract(vK.x * 3.7)); if (vK.y > .1 && vK.y < .5) diffuseColor.rgb *= 1. - mix(.74, .22, smoothstep(30., 80., distance(vP, cameraPosition))) * smoothstep(.55, .95, night); if (vK.z > .5) glow += diffuseColor.rgb * .13; if (vK.x > -1.5 && vK.x < 9.) cladding(diffuseColor.rgb); holes(diffuseColor.rgb);' })
    this.box = new Pool(crate(), boxMat, files.length * 54 + 14000, { iK: 4 })
    this.pools = new Map(); this.plainMat = white({}); this.trim = new Map(); this.root.add(this.box.m)
    this.glass = white({ front: 'rough = .05; metal = .45; float gk = clamp(vL.y * .8 + vL.x * .45 - .15, 0., 1.), streak = smoothstep(.06, .0, abs(fract((vL.x - vL.y) * .7 + .15) - .5) - .07); diffuseColor.rgb = mix(vec3(.035, .075, .13), vec3(.22, .42, .60), gk) + streak * .10; if (night > 0.) { float on = step(.45, fract(sin(dot(floor(vP.xy * 1.7), vec2(12.99, 78.23))) * 43758.5)); glow += vec3(1.3, .78, .32) * on * mix(1., .7, vL.y); }' })
    this.lines = new Map() // one set of boards per folder, so what is off screen is not drawn
    for (const f of files) this.houses.set(f.path, this.make(f.path, f.lines))
    const list = [...this.houses.values()].map((b) => ({ path: b.path, b })); this.plan = ((saved && recall(saved, list)) ?? plan(list)) as TownPlan; this.paint()
    const count = new Map<string, number>(), dirOf = (b: House) => b.lot.pool
    for (const b of this.houses.values()) { b.lot = this.plan.lots.get(b.path)!; count.set(dirOf(b), (count.get(dirOf(b)) ?? 0) + this.room(b)) }
    for (const d of new Set([...count.keys(), ...this.plan.nodes.map((p) => p.pool), ''])) { const p = new Pool(board(), this.textMat, (count.get(d) ?? 0) + 900, { iA: 4, iB: 4 }); p.m.layers.set(2); this.lines.set(d, p); this.root.add(p.m) }
    this.links = links(this.houses); this.over = spans(this.plan, this.links); this.ground(); for (const b of this.houses.values()) this.seat(b)
    for (const [d, p] of this.lines) { const bs = [...this.houses.values()].filter((b) => b.lot.pool === d), bb = new THREE.Box3(); for (const b of bs) bb.expandByPoint(V.set(b.lot.x - 2, b.lot.y - 2, b.lot.z - b.d - 2)).expandByPoint(V.set(b.lot.x + b.w + 2, b.lot.y + b.tall + 14, b.lot.z + 9)); for (const k of this.plan.parks) if (k.pool === d) bb.expandByPoint(V.set(k.x - 3, k.y, k.z - 6)).expandByPoint(V.set(k.x + 9, k.y + 14, k.z + 8)); for (const t of this.plan.terraces) if (t.n.pool === d) bb.expandByPoint(V.set(t.x, t.y - 3, t.z1 + 4)).expandByPoint(V.set(t.x + t.w, t.y + 5, t.z1)); p.m.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); p.m.frustumCulled = true }
  }
  make(path: string, lines: string[], total = lines.length) { const rows = lines.map((l) => mkRow(tidy(l))), b = { path, kind: kindOf(path), name: path.split('/').pop(), rows, wings: wingsOf(rows, path), seed: hash(path), lang: langOf(path), parts: {}, boxes: [], grown: 1, small: total < 45, changed: false } as unknown as House; frame(b); return b } // frame() and seat() fill in the rest
  room(b: House) { return b.rows.length + Math.max(40, Math.ceil(b.rows.length * 0.25)) + 2 }
  seat(b: House) { b.hue = this.plan.all.get(b.lot.dir)?.hue ?? 10; const p = (b.pool = this.lines.get(b.lot.pool)!); b.size = this.room(b); b.start = p!.take(b.size); this.dress(b); this.colour(b); for (const r of b.rows) this.write(r); b.sign = this.sign(b.name); b.ext = this.tag(b); this.shape(b) }
  dress(b: House) { b.coat = coat(b.path, b.hue, b.seed) }
  colour(b: House) { let inb = false; for (const r of b.rows) { const c = colourLine(r.s, inb, b.lang, true); r.c = c.colours; inb = c.inBlock } }
  write(r: Row) { // text of one line into the cell texture
    if (r.slot < 0) { if (this.slots >= ACROSS * this.down) return; r.slot = this.slots++ }
    const o0 = (Math.floor(r.slot / ACROSS) * ACROSS * COLS + (r.slot % ACROSS) * COLS) * 4, d = this.data; let o = o0, sum = 0, i = 0, n = 0
    for (const ch of r.s) { if (n === COLS) break; const g = this.atlas.slot(ch); d[o] = g; d[o + 1] = r.c?.[i] ?? 0; d[o + 3] = this.atlas.cover[g]; sum += this.atlas.cover[g]; o += 4; n++; i += ch.length }
    r.in = Math.max(0, r.s.search(/\S/)); r.end = Math.min(COLS, n); r.ink = (sum / 255 / Math.max(1, r.end - r.in)) * 1.05; this.fresh.push(r.slot)
  }
  flush() {
    const pr = this.r.properties.get(this.tex) as { __webglTexture?: WebGLTexture; __version?: number }, tex = pr.__webglTexture; if (!this.fresh.length) return
    if (!tex || pr.__version !== this.tex!.version || this.fresh.length > 600) { this.tex!.needsUpdate = true; this.fresh.length = 0; return }
    const gl = this.r.getContext() as WebGL2RenderingContext, st = this.r.state; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, tex); st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const s of this.fresh) { const x = (s % ACROSS) * COLS, y = Math.floor(s / ACROSS), o = (y * ACROSS * COLS + x) * 4; gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, COLS, 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, this.data.subarray(o, o + COLS * 4)) } this.fresh.length = 0
  }
  sign(text: string) { const r = mkRow(text.slice(0, 60)); r.c = null; this.write(r); return r as WrittenRow }
  trimOf(district: string) { // the detail of one district's buildings, so what is out of sight is not drawn
    let t = this.trim.get(district)
    if (t) return t
    this.trim.set(district, (t = { deco: new Pool(board(), this.plainMat, 1024), fine: new Pool(board(), this.plainMat, 1024), glass: new Pool(board(), this.glass, 512) }))
    t.deco.tinted(); t.fine.tinted(); t.fine.m.castShadow = t.glass.m.castShadow = false
    for (const p of Object.values(t)) { p.m.frustumCulled = false; p.m.layers.set(2); this.root!.add(p.m) } // layer 2: left out of the soft light map
    return t
  }
  tag(b: House) { const e = b.name.slice(b.name.lastIndexOf('.') + 1); return this.sign(b.name.includes('.') && e.length < 7 ? e.toUpperCase() : b.name.slice(0, 6)) } // what the shop sign says
  // the copies of one model: unit ones are stretched to a size, the others keep their own shape
  pool(name: string, unit = true, paint: Paint = PAINTS(name), mat: THREE.Material = material({ painted: true }), key: string = name) {
    let p = this.pools.get(key)
    if (p) return p
    const tris = geometry(name, paint, unit)
    this.pools.set(key, (p = new Pool(tris, mat, key === name ? 256 : 64, { iP: 4 }))); p.m.userData.name = name; if (name.startsWith('mod/building')) p.m.castShadow = false
    this.root!.add(p.m)
    return p
  }
  // The pieces of buildings are kept by neighbourhood, so what is out of sight is skipped and what is far off is drawn simply.
  near(name: string, b: House): [key: string, pool: NearPool] {
    const key = name + '@' + Math.floor(b.lot.x / CHUNK) + ',' + Math.floor(b.lot.z / CHUNK)
    let p = this.pools.get(key) as NearPool | undefined
    if (p) return [key, p]
    p = this.pool(name, true, PAINTS(name), material({ painted: true }), key) as NearPool // the rest of it is set here
    const glass = far(p.m.geometry); if (glass) glass.setAttribute('iP', p.x.iP)
    p.lod = [p.m.geometry, glass]; p.box = new THREE.Box3(); p.ball = new THREE.Sphere(); p.m.frustumCulled = true; p.m.boundingSphere = p.ball
    p.hide = glass ? 0 : /roof|chimney/.test(name) ? 4.5 : 7.5 // without glass: gone once a storey is this small
    return [key, p]
  }
  take(p: Pool) { if (!p.free.length && p.used >= p.cap) p.grow(); return p.take() }
  // the next piece of this building. Pieces are reused in order, so a building that is redrawn moves what it has.
  piece(b: House, name: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    const [key, p] = this.near(name, b)
    let at: [pool: string, at: number] | null | undefined = b.pieces[b.pi]
    if (at && at[0] !== key) { this.pools.get(at[0])!.drop(at[1]); at = null }
    if (!at) b.pieces[b.pi] = at = [key, this.take(p)]
    b.pi++
    const up = b.rise ?? 1; x += b.lot.x; y = y * up + b.lot.y; z += b.lot.z; h *= up; if (!up) w = d = 0
    p.put(at[1], x, y, z, w, h, d, yaw); const c = b.coat, a = p.x.iP.array, o = at[1] * 4; a[o] = c.wall; a[o + 1] = c.trim; a[o + 2] = c.accent; a[o + 3] = c.roof; p.mark(at[1])
    const r = Math.max(w, d), box = p.box
    box.expandByPoint(V.set(x - r, y, z - r)); box.expandByPoint(V.set(x + r, y + h, z + r)); p.wider = true
  }
  send() { for (const p of this.pools.values()) { p.send(); if (p.wider) { p.box!.getBoundingSphere(p.ball!); p.wider = false } } }
  drop(b: House) { for (const [name, i] of b.pieces ?? []) this.pools.get(name)!.drop(i); b.pieces = [] }
  // a road tile, or anything flat laid on the ground once
  tile(name: string, x: number, y: number, z: number, w: number, d: number) { const p = this.pool(name, true, {}), i = this.take(p); p.put(i, x, y, z, w, 0.07, d); p.mark(i); p.m.castShadow = false }
  board(p: Pool, i: number, r: WrittenRow, x: number, y: number, z: number, cell: number, h: number, d: number, w = 1) { // one line as a board
    const a = p.x.iA.array, b = p.x.iB.array, c1 = r.in + (r.end - r.in + 1.2) * w; p.put(i, x + (r.in - 0.6) * cell, y, z, Math.max(0, (c1 - r.in + 0.6) * cell), h, d)
    a[i * 4] = (r.slot % ACROSS) * COLS; a[i * 4 + 1] = Math.floor(r.slot / ACROSS); a[i * 4 + 2] = r.in - 0.6; a[i * 4 + 3] = c1; b[i * 4] = r.born; b[i * 4 + 1] = r.ink; b[i * 4 + 2] = r.hue ?? 0; b[i * 4 + 3] = r.wall ?? 0
  }
  bx(b: House, x: number, y: number, z: number, w: number, h: number, d: number, tone: number, holes = 0, col = 0) { // next box of this building
    let i = b.boxes[b.bi]; if (i === undefined) b.boxes.push((i = this.box!.take())); b.bi++; if (i < 0) return
    const up = b.rise ?? 1; this.box!.put(i, b.lot.x + x, b.lot.y + y * up, b.lot.z + z, up && w, h * up, up && d); this.box!.x.iK.array.set([tone, holes, col, b.coat.accent], i * 4); this.box!.touch(i, 1)
  }
  shape(b: House) {
    const p = b.pool, L = b.lot, h = b.seed, g = b.grown; let li = b.start, y = PLINTH * g; b.bi = 0; b.pi = 0; b.pieces ??= []
    const put: PutPiece = (...a) => this.piece(b, ...a), up = b.rise ?? 1 // rise: how far the whole building is out of the ground (the growth film)
    const lay = (i: number, row: WrittenRow, x: number, y: number, z: number, cell: number, h: number, d: number, w?: number) => (up ? this.board(p, i, row, L.x + x, L.y + y * up, L.z + z, cell, h * up, d, w) : p.put(i, 0, 0, 0, 0, 0, 0))
    const T = b.tiers.length, W = b.w, D = b.d, K = b.coat
    this.bx(b, -0.35, -0.05, -D - 0.2, W + 0.7, 0.21 * g, D + 1.0, h, 0, K.base); this.bx(b, 0, 0.16 * g, -D, W, y - 0.16 * g, D - 0.12, h, 0, K.shade)
    groundFloor(put, b, W, g)
    for (let t = 0; t < T; t++) {
      const wings = b.tiers[t], zt = -t * BACK; let tall = 0; const hs = wings.map((w) => w.rows.reduce((s, r) => s + r.k, 0) * LH); tall = Math.max(...hs, b.rows.length < 8 ? 1.5 * g : 0.3 * g) + 0.12
      const w0 = wings.reduce((s, _, i) => s + b.cw[i], 0); this.bx(b, 0, y, -D, w0, tall + 0.02, D + zt - 0.12, h, 0, K.wall)
      walls(put, b, { w: w0, y, high: tall, z0: -D, z1: zt - 0.12 })
      let x = 0
      wings.forEach((w, wi) => {
        let yy = y + hs[wi]; w.x = x + 0.2; w.z = zt
        for (const [a, z] of storeys(w.rows)) {
          const rs = w.rows.slice(a, z), sh = rs.reduce((s, r) => s + r.k, 0) * LH, k = hash(rs[0].s + b.path), out = 0.08 + (rs.length > 5 ? k * 0.3 : k * 0.15), sw = Math.min(b.cw[wi] - 0.06, wide(rs) + 0.12)
          if (sh > 0.001) this.bx(b, x + 0.05, yy - sh, zt - 0.3, sw, sh - 0.035, out + 0.3, k, 0, K.paper[k * 3 | 0])
          const top = yy
          for (const r of rs) { r.wall = K.paper[k * 3 | 0]; yy -= r.k * LH; r.y = yy; r.x = x + 0.2; r.z = zt + out; if (li < b.start + b.size - 2) { if (r.end! > r.in! && r.k > 0.01) lay(li, r as WrittenRow, r.x, yy + 0.006, r.z - 0.02 + r.pop, CELL, LH * r.k * 0.92, 0.055, r.w); else p.put(li, 0, 0, 0, 0, 0, 0); li++ } }
          if (sh > 0.3 * g) storey(put, b, { x, column: b.cw[wi], panel: sw, front: zt + out, wall: zt - 0.12, bottom: top - sh, top, rows: rs as WrittenRow[] })
        }
        if (tall - hs[wi] > 0.6) windows(put, b, x + 0.2, x + b.cw[wi] - 0.04, y + hs[wi] + 0.05, y + tall - 0.05, zt - 0.12) // the wall above a shorter column
        x += b.cw[wi]
      })
      y += tall; this.bx(b, -0.14, y, -D - 0.1, w0 + 0.28, 0.14 * g, D + zt + 0.22, h, 0, K.trim); y += 0.14 * g
    }
    const zt = -(T - 1) * BACK, tw = b.tiers[T - 1].reduce((s, _, i) => s + b.cw[i], 0), td = D + zt
    b.high = y
    this.bx(b, 0.06, y - 0.02, -D + 0.06, tw - 0.12, 0.07, td - 0.12, h, 0, h < 0.5 ? 0x7f879b : K.roof)
    if (!b.work) roof(put, b, { w: tw, y, z0: -D, z1: zt, g, pitched: (h * 97) % 1 < (b.small ? 0.65 : 0.12) && td < 6 && tw < 9 }) // no roof while it is a building site
    if (b.changed) { const x = tw - 0.7, f = T > 2 ? 1.5 : 1; this.bx(b, x, y, zt - 0.8, 0.09, 3 * f, 0.09, h); this.bx(b, x + 0.09, y + 2.1 * f, zt - 0.785, 1.35 * f, 0.8 * f, 0.06, -2) } // changed in this session
    // file name stands on the front edge of the roof
    b.sign.wall = K.trim; const c = Math.min(0.17, (tw * 0.94) / Math.max(4, b.sign.end)); lay(b.start + b.size - 1, b.sign, 0.15, y + 0.02, zt + 0.14, c, c * 2.1 * g, 0.09)
    for (; li < b.start + b.size - 2; li++) p.put(li, 0, 0, 0, 0, 0, 0)
    if (b.ext.end && g > 0.9) { b.ext.wall = K.trim; const cell = 0.085, ew = (b.ext.end + 1.2) * cell, door = h * 10 % 1 < 0.5, n = Math.max(1, Math.round(W / 1.5)), x = door ? W / n + 0.02 : W - W / n - ew - 0.02
      if (W > 2.4) lay(b.start + b.size - 2, b.ext, x + 0.04, PLINTH - 0.13, 0.42, cell, 0.21, 0.04); else p.put(b.start + b.size - 2, 0, 0, 0, 0, 0, 0) }
    else p.put(b.start + b.size - 2, 0, 0, 0, 0, 0, 0)
    while (b.boxes.length > b.bi) this.box!.drop(b.boxes.pop()!)
    while (b.pieces.length > b.pi) { const [name, i] = b.pieces.pop()!; this.pools.get(name)!.drop(i) }
    this.send()
    p.touch(b.start, b.size)
  }
  ground() {
    const P = this.plan, put: PutBox = (x: number, y: number, z: number, w: number, h: number, d: number, tone: number, holes = 0) => { const i = this.box!.take(); this.box!.put(i, x, y, z, w, h, d); this.box!.x.iK.array.set([tone, holes, 0, 0], i * 4) }
    const slab = (w: number, d: number, r: number, top: number, bottom: number, mat: THREE.Material) => { const s = new THREE.Shape(), x = w / 2, y = d / 2; s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: top - bottom, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2), mat); m.position.set(0, bottom, 0); m.receiveShadow = m.castShadow = true; this.root!.add(m); return m }
    const R = P.root, quay = white({ color: 0xe9eaea })
    for (const n of P.nodes) if (n.depth < 2) { const m = slab(n.w + 5, n.d + 5, 4, -0.28, -3, quay); m.position.x = n.x + n.w / 2; m.position.z = n.z - n.d / 2 }
    for (const [x, l] of [[0.1, 15], [0.55, 11]] as const) { const z = R.z + 2; put(R.x + R.w * x, -0.9, z, 2.6, 0.32, l, 0.6); for (let i = 2; i < l; i += 4) for (const e of [-0.1, 2.4]) put(R.x + R.w * x + e, -2, z + i, 0.3, 1.9, 0.3, 0.2) }
    for (const t of P.terraces) { const { hue, depth } = t.n, tone = (l: number) => 10 + hue * 10 + l, l = Math.min(5, Math.max(0, depth - 1)), z = depth ? 0.42 : 0.3
      put(t.x, t.bottom, t.z0, t.w, t.y - t.bottom, t.z1 - t.z0, tone(l), 0)
      for (const [x, zz, w, d] of [[t.x - 0.1, t.z1 - z + 0.1, t.w + 0.2, z], [t.x - 0.1, t.z0 - 0.1, t.w + 0.2, z], [t.x - 0.1, t.z0, z, t.z1 - t.z0], [t.x + t.w - z + 0.1, t.z0, z, t.z1 - t.z0]] as const) put(x, t.y - 0.3, zz, w, 0.46, d, tone(8)) } // the edge line
    for (const b of P.bridges) b.d ? put(b.x, RISE - 0.4, b.z - 0.3, b.w, 0.35, b.d + 0.6, 0.6) : put(b.x - 0.3, RISE - 0.4, b.z - 1.2, b.w + 0.6, 0.35, 2.4, 0.6)
    for (const s of P.stairs) { const n = Math.round(s.h / 0.19); for (let i = 0; i < n; i++) put(s.x, s.y - s.h, s.z + i * 0.2 - 0.02, 2.1, s.h - ((i + 1) * s.h) / (n + 1), 0.22, 0.5) }
    const root = this.lines.get('')
    { const r = this.sign(this.name ?? ''), c = Math.min(1.1, (R.w * 0.7) / Math.max(3, r.end)); if (r.end) this.board(root!, root!.take(), r, R.x + 1.4, -0.28, R.z + 1.2, c, c * 2.05, 0.35) }
    for (const s of P.signs) { // folder names stand on the front wall, bigger for bigger folders
      const n = s.n, r = this.sign(s.text), p = this.lines.get(s.pool) ?? root, i = p!.take(), c = Math.min(n.depth === 1 ? 2.6 : n.depth === 2 ? 1.7 : 0.95, Math.max(3, n.depth === 1 ? n.w * 0.9 : s.w) / (r.end + 1.2)); if (!r.end) continue
      r.hue = n.hue + 1; n.sign = { x: s.x + 0.6 * c, y: n.y - (n.depth === 1 ? 2.2 : RISE - 0.05), h: c * 2.05 }; this.board(p!, i, r, n.sign.x, n.sign.y, s.z + (n.depth === 1 ? 1.3 : 0.12), c, c * 2.05, 0.22) }
    for (const k of P.parks) { const trees: Tree[] = []; for (let i = 0; i < 4; i++) trees.push(this.tree(k.x + 0.7 + i * 1.4 + hash(k.x + 'a' + i) * 0.6, k.y, k.z - 0.6 - hash(k.z + 'b' + i) * 2.6, 0.8 + hash(k.x + 'c' + i) * 0.7)); this.parks.push({ ...k, trees }) }
    this.lampAt = []; this.small = []
    streets(this, put)
    this.send()
    // groves on every open square, so empty ground reads as a park
    const lots = [...P.lots.entries()].map(([p, l]): Ground => [l.x - 2.4, l.x + this.houses.get(p)!.w + 2.4, l.z - this.houses.get(p)!.d - 2.4, l.z + 2.4]), roads = P.roads, free = (x: number, z: number) => !(this.gardens ?? []).some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !lots.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !roads.some((r) => x > r.x0 - 1 && x < r.x1 + 1 && Math.abs(z - r.z) < r.l * 0.5 - 0.3) && !P.terraces.some((t) => (Math.abs(z - t.z1) < 1.8 && x > t.x - 2 && x < t.x + t.w + 2) || ((Math.abs(x - t.x) < 1 || Math.abs(x - t.x - t.w) < 1) && z < t.z1 + 1 && z > t.z0 - 1)) && !P.parks.some((k) => x > k.x - 1 && x < k.x + k.w + 1 && z < k.z + 1 && z > k.z - k.d - 1)
    const G = P.w * P.d > 2.4e5 ? 3.6 : 2.5, cells: [x: number, z: number, q: number, big: number][] = []; for (let x = -P.w / 2 + 2; x < P.w / 2 - 2; x += G) for (let z = -P.d / 2 + 2; z < P.d / 2 - 2; z += G) { const q = hash('g' + x + z), big = Math.sin(x * 0.11 + 1) * Math.sin(z * 0.13 + 2) + 0.6 * Math.sin(x * 0.05 - z * 0.07); if (hash('h' + z + x) < 0.34 + big * 0.42) cells.push([x + q * G * 0.8, z + ((q * 13) % 1) * G * 0.8, q, big]) }
    const keep = Math.min(1, 2100 / Math.max(1, cells.length * 0.45)); for (const [x, z, q, big] of cells) { if ((q * 77) % 1 > keep) continue; const n = this.folderAt(x, z); if (n && free(x, z)) this.tree(x, n.y, z, 0.7 + ((q * 7) % 1) * 0.85, big) }
    for (const n of P.nodes) if (n.depth < 2) for (let i = 0; i < (n.w + n.d) / 5; i++) { const q = hash(n.dir + 'q' + i), side = q < 0.5, u = hash(n.dir + 'u' + i), x = side ? n.x + (q < 0.25 ? -1.4 : n.w + 1.4) : n.x + u * n.w, z = side ? n.z - u * n.d : n.z - n.d - 1.4; this.bush(x, -0.28, z, 0.5 + q * 0.6) }
  }
  tree(x: number, y: number, z: number, s: number, big = 0): Tree { // round, or a pine, in the colours of early autumn
    const q = hash('t' + x.toFixed(2) + z.toFixed(2)), pine = q < 0.2 + big * 0.12, warm = !pine && (q * 31) % 1 < 0.16, name = 'tree/' + (pine ? PINES[(q * 400 | 0) % 2] : ROUND[(q * 300 | 0) % 4])
    const leaf = pine ? DARK[(q * 90 | 0) % 3] : warm ? AUTUMN[(q * 400 | 0) % 4] : GREENS[(q * 300 | 0) % 5]
    const p = this.pool(name, false, { leafsGreen: WALL, all: TRIM }, material({ painted: true, begin: SWAY, front: LEAVES })), i = this.take(p)
    p.x.iP.array.set([leaf, BARK, 0, 0], i * 4); const o = { x, y, z, s, p, i, k: 1 }; this.plant(o); return o
  }
  plant({ x, y, z, s, k, p, i }: Tree) { const size = s * k * 1.55; p.put(i, x, y, z, size, size, size, (x * 7 + z * 3) % 6); p.touch(i, 1) }
  bush(x: number, y: number, z: number, s: number) { const p = this.pool('nat/plant_bush', false, NATURE), i = this.take(p); p.x.iP.array.set([0, 0, 0, 0], i * 4); p.put(i, x, y, z, s * 2.6, s * 2.2, s * 2.6, x); p.mark(i) }
  add(path: string, total: number) { // a new file takes the nearest park in its folder
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', near = (k: Park) => { let d = dir; while (d && !this.plan.all.has(d)) d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''; return k.dir === dir ? 0 : k.dir === this.plan.all.get(d)?.dir ? 1 : dir.startsWith(k.dir) ? 2 : 3 }
    const k = this.parks.sort((a, b) => near(a) - near(b)).shift(); if (!k) return null
    clearPark(this, k)
    const b = this.make(path, [], total); b.slim = true; b.lot = { ...k, trees: undefined, slim: true }; if (k.dir === dir) this.plan.lots.set(path, b.lot); b.trees = k.trees; b.grown = 0.02; b.size = 421; b.pool = this.lines.get(k.pool)!; b.start = b.pool.take(b.size); if (b.start < 0) { b.size = 0 } b.hue = this.plan.all.get(b.lot.dir)?.hue ?? 10; this.dress(b); b.sign = this.sign(b.name); b.ext = this.tag(b); this.houses.set(path, b); this.shape(b); return b
  }
  remove(path: string) { const b = this.houses.get(path); if (!b) return; this.houses.delete(path); this.plan.lots.delete(path); this.parks.push({ ...b.lot, slim: undefined, trees: b.trees ?? null }); b.rows.length = 0; b.wings = [{ rows: [] }]; frame(b); b.gone = 1; this.sink = [...(this.sink ?? []), b] }
  // splice lines in or out, keeping wings
  splice(b: House, at: number, del: number, lines: string[], now: number) {
    let n = 0, w = b.wings[0]; for (const q of b.wings) { w = q; if (at <= n + q.rows.length && (at < n + q.rows.length || q === b.wings.at(-1) || del === 0)) break; n += q.rows.length }
    const add = lines.map((l) => { const r = mkRow(tidy(l)); r.born = now; return r }); let i = at - n
    for (let k = 0; k < del; k++) { while (i >= w.rows.length && w !== b.wings.at(-1)) { w = b.wings[b.wings.indexOf(w) + 1]; i = 0 } w.rows.splice(i, 1) }
    w.rows.splice(i, 0, ...add); b.rows = b.wings.flatMap((q) => q.rows); const was = b.cw; this.colour(b); for (const r of add) this.write(r); frame(b); b.cw = b.cw.map((x, k) => (was[k] ? Math.max(was[k], b.lot && k ? 0 : x) : x)); b.w = b.cw.reduce((s, x) => s + x, 0); return add
  }
  // From far away a board is a sliver and a tree a few pixels: draw only the front of the one and a rougher copy of the other.
  detail(cam: THREE.Camera, px: number) { // px: screen pixels per metre at one metre
    for (const p of this.pools.values()) {
      if (!p.box) continue
      const tiny = (FH * px) / Math.max(0.1, p.box.distanceToPoint(cam.position)) // a storey, in pixels
      if (p.hide) p.m.visible = tiny > p.hide
      else if (p.lod![1]) p.m.geometry = p.lod![tiny > 17 ? 0 : 1]!
    }
    let near = 1e9; for (const p of this.lines.values()) { const s = p.m.boundingSphere; if (!s) continue; const d = Math.max(0.1, cam.position.distanceTo(s.center) - s.radius), far = (LH * px) / d < 2.4; if (s.radius > 0) near = Math.min(near, d); if (p.far !== far) { p.far = far; far ? p.m.geometry.setDrawRange(18, 6) : p.m.geometry.setDrawRange(0, Infinity) } }
    this.box!.m.geometry.setDrawRange(0, near > 60 && cam.position.z > this.plan.d / 2 ? 24 : 36)
    for (const m of this.small) m.visible = cam.position.distanceTo(m.boundingSphere!.center) - m.boundingSphere!.radius < m.userData.reach
  }
  groundAt(x: number, z: number) { let y = -0.6; for (const t of this.plan.terraces) if (x > t.x && x < t.x + t.w && z < t.z1 && z > t.z0 && t.y > y) y = t.y; return y }
  roofAt(x: number, z: number, m = 0.8) { let y = this.groundAt(x, z); for (const b of this.houses.values()) { const L = b.lot; if (x > L.x - m && x < L.x + b.w + m && z < L.z + 1.2 + m && z > L.z - b.d - m) y = Math.max(y, L.y + b.high + 2) } return y }
  // the folder under a point, or under a ray from the camera
  folderAt(x: number, z: number) { let n: Folder | null = null; for (const t of this.plan.nodes) if (x > t.x && x < t.x + t.w && z < t.z && z > t.z - t.d && (!n || t.depth > n.depth)) n = t; return n }
  folderOn(o: THREE.Vector3, d: THREE.Vector3) { let n: Folder | null = null, far = 1e9; for (const t of this.plan.nodes) { const k = (t.y - o.y) / d.y; if (k <= 0 || k > far) continue; const x = o.x + d.x * k, z = o.z + d.z * k; if (x > t.x && x < t.x + t.w && z < t.z && z > t.z - t.d) { n = t; far = k } } return n && { n, far } }
  folderOf(path: string) { return this.plan.all.get(path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '') }
  save() { for (const [p] of this.plan.lots) if (!this.houses.has(p)) this.plan.lots.delete(p); return memo({ ...this.plan, parks: this.parks.map(({ trees, ...k }) => k) }) }
  paint() { // the hue of the ground as a small blurred picture, for light that bounces off it
    const P = this.plan, s = Math.max(P.w + 20, P.d + 20) * 0.5 + 16, c = document.createElement('canvas'), k = 256 / (2 * s); c.width = c.height = 256; const g = c.getContext('2d'); g!.fillStyle = '#000'; g!.fillRect(0, 0, 256, 256); g!.filter = 'blur(2px)'
    for (const n of P.nodes) if (n.depth < 2) { g!.fillStyle = HUES[n.hue]; g!.fillRect((n.x + s) * k, (n.z - n.d + s) * k, n.w * k, n.d * k) } uni.tint.value?.dispose(); uni.tint.value = new THREE.CanvasTexture(c); uni.tint.value.colorSpace = THREE.SRGBColorSpace; uni.tint.value.flipY = false
  }
  hit(o: THREE.Vector3, d: THREE.Vector3) { let best = 1e9, h: House | null = null; for (const b of this.houses.values()) { BB.min.set(b.lot.x, b.lot.y, b.lot.z - b.d); BB.max.set(b.lot.x + b.w, b.lot.y + b.high, b.lot.z + 0.7); const p = RAY.set(o, d).intersectBox(BB, V); if (p && p.distanceTo(o) < best) { best = p.distanceTo(o); h = b } } return h && { b: h, p: o.clone().addScaledVector(d, best) } }
}
export type { Pool }
const SHADES = new Map<number, THREE.Color>(), shade = (c: number) => SHADES.get(c) ?? SHADES.set(c, new THREE.Color(c)).get(c)
const V = new THREE.Vector3(), C1 = new THREE.Color(), C2 = new THREE.Color(), BB = new THREE.Box3(), RAY = new THREE.Ray()

