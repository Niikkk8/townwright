// Buildings made of their own code. A line is a board; a top level block is a storey; an insert lifts everything above it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Atlas } from '../web/text.ts'
import { colourLine, langOf } from '../web/syntax.ts'
import { BACK, CELL, COLS, CORNICE, LH, PLINTH, RISE, ROAD, frame, hash, memo, plan, recall, storeys, wide, wingsOf } from './plan.ts'
import { HUES, uni, white } from './light.ts'
import { INKS, UNPACK, coat } from './colour.ts'
import { links, spans } from './links.ts'
const ACROSS = 37, UNIT = () => new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)
const crate = () => { const g = UNIT(), i = [...g.index.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30), ...i.slice(18, 24), ...i.slice(30)]); return g } // underside and back last, so they can be left out
const board = () => { const g = UNIT(), i = [...g.index.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30)]); return g } // no back, no underside
export const tidy = (s) => s.replace(/\t/g, '  ').replace(/\s+$/, '')
const mkRow = (s) => ({ s, k: 1, w: 1, pop: 0, born: -1, slot: -1 })

// Many copies of one shape. Runs of neighbours can be claimed, so an edit uploads only its own building.
const facet = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g }
const blob = (n = 1) => { const g = new THREE.IcosahedronGeometry(0.5, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash('b' + p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2)) - 0.5) * 0.16; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } return facet(g).translate(0.5, 0.5, 0.5) }
const pine = () => { const o = []; for (const [y, r, h] of [[0, 0.5, 0.5], [0.27, 0.39, 0.42], [0.52, 0.27, 0.48]]) o.push(facet(new THREE.ConeGeometry(r, h, 7)).translate(0.5, y + h / 2, 0.5)); return mergeGeometries(o) }
const LEAF = ['#86a874', '#9dbb7c', '#74987a', '#b3c481', '#8fb08c'], WARM = ['#e2b06a', '#dd9a78', '#e7bcae', '#d9c27a']
class Pool {
  constructor(geo, mat, cap, extra = {}) {
    this.cap = cap; this.used = 0; this.free = []; const g = geo; this.x = {}
    for (const k in extra) g.setAttribute(k, (this.x[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * extra[k]), extra[k])))
    this.m = new THREE.InstancedMesh(g, mat, cap); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; this.m.count = 0; this.a = this.m.instanceMatrix.array
  }
  take(n = 1) { if (n === 1 && this.free.length) return this.free.pop(); const i = this.used; if (i + n > this.cap) return -1; this.used += n; this.m.count = this.used; return i }
  drop(i) { if (i < 0) return; this.a.fill(0, i * 16, i * 16 + 16); this.touch(i, 1); this.free.push(i) }
  tinted() { this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); this.x.c = this.m.instanceColor }
  tint(i, c) { if (i >= 0) c.toArray(this.m.instanceColor.array, i * 3) }
  put(i, x, y, z, w, h, d, yaw = 0) { if (i < 0) return; const a = this.a, o = i * 16, c = Math.cos(yaw), s = Math.sin(yaw); a[o] = c * w; a[o + 1] = 0; a[o + 2] = -s * w; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = h; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * d; a[o + 9] = 0; a[o + 10] = c * d; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1 }
  touch(i, n) { if (i < 0) return; for (const t of [this.m.instanceMatrix, ...Object.values(this.x)]) { t.addUpdateRange(i * t.itemSize, n * t.itemSize); t.needsUpdate = true } }
}
// Openings are drawn, not built: a dark back plane shifted by the view angle, so they read as deep.
const HOLES = `
varying vec3 vK; varying vec3 vC, vD;
float rect(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
float hole(vec2 p, vec2 b, float arch){ float d = rect(p, b); if (arch > .5) { vec2 q = p - vec2(0., b.y - b.x); d = max(d, q.y > 0. ? length(q) - b.x : -1.); } return d; }
vec3 ground(float k){ int h = int(floor(k / 10.)); float l = floor(k - float(h) * 10.); vec3 c = h == 0 ? hues[0] : h == 1 ? hues[1] : h == 2 ? hues[2] : h == 3 ? hues[3] : h == 4 ? hues[4] : h == 5 ? hues[5] : h == 6 ? hues[6] : h == 7 ? hues[7] : h == 8 ? hues[8] : h == 9 ? hues[9] : hues[10];
  float fine = texture2D(nz, vP.xz * .085).g; vec3 r;
  if (l > 8.5) r = mix(c, vec3(.90, .86, .78), .72) * (.95 + .08 * fine);
  else if (l > 7.5) { glow += c * c * .8; r = mix(c * c * .72, vec3(.96, .93, .87), .12); } // the edge line
  else { r = mix(c, vec3(.95, .94, .90), .16 + l * .16); glow += c * c * mix(.10, .05, l / 6.); if (abs(vNl.y) < .5) r *= mix(vec3(1.), c, .7) * .92;
    else { float open = 1. - smoothstep(.1, 2.4, hmap(2, vP.xz) - vP.y), m = texture2D(nz, vP.xz * .012).r; r = mix(r, r * vec3(.80, .93, .70), open * smoothstep(.34, .6, m * .7 + fine * .3) * .8) * (.95 + .1 * fine); } } // meadow where nothing stands
  return r;
}
void holes(inout vec3 col){
  vec3 n = vNl; if (abs(n.y) > .5 || vK.y < .5) return;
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
const prism = () => { const g = new THREE.BufferGeometry(), v = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0.5], [1, 1, 0.5]], t = [3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 0, 3, 4, 2, 1, 5]; g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap((i) => v[i]), 3)); g.computeVertexNormals(); return g }

export class Town {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.atlas = new Atlas('"JetBrains Mono", Consolas, monospace'); uni.atlas.value = this.atlas.texture; this.root = null
  }
  build(msg, saved = null) {
    this.root?.removeFromParent(); this.root = new THREE.Group(); this.scene.add(this.root); this.houses = new Map(); this.busy = new Set(); this.parks = []; this.sent = new Set()
    const files = msg.files.filter((f) => f.lines.length), all = files.reduce((s, f) => s + f.lines.length, 0)
    this.slots = 0; this.down = Math.ceil((all * 1.15 + 3000) / ACROSS); this.data = new Uint8Array(ACROSS * COLS * this.down * 4); this.fresh = []
    this.tex?.dispose(); this.tex = new THREE.DataTexture(this.data, ACROSS * COLS, this.down, THREE.RGBAIntegerFormat, THREE.UnsignedByteType); this.tex.internalFormat = 'RGBA8UI'; uni.cells.value = this.tex
    const vA = UNPACK + 'varying vec3 vC; attribute vec4 iA; attribute vec4 iB; varying vec4 vA; varying vec4 vB;'
    this.textMat = white({ color: 0xffffff, common: TEXT, vert: vA, begin: 'vA = iA; vB = iB; vC = iB.w > 0. ? unpack(iB.w) : vec3(.94);', front: 'diffuseColor.rgb = vC * (vB.z > .5 ? 1. : 1. - mix(.74, .22, smoothstep(30., 80., distance(vP, cameraPosition))) * smoothstep(.55, .95, night)); text(diffuseColor.rgb);' })
    const boxMat = white({ color: 0xffffff, common: HOLES, vert: UNPACK + 'attribute vec4 iK; varying vec3 vK, vC, vD;', begin: 'vK = iK.xyw; vK.z = step(.5, iK.z); vC = unpack(iK.z); vD = unpack(iK.w);', front: 'diffuseColor.rgb *= vK.x > 9. ? ground(vK.x - 9.99) : vK.x < -1.5 ? vec3(.035, .36, .19) : vK.z > .5 ? (vK.y < -.5 ? mix(vC, vec3(.93, .89, .80), step(.5, fract(vP.z * 1.9)) * step(.5, abs(vNl.y) + abs(vNl.x))) : vC) : vK.x < 0. ? vec3(.80, .84, .88) : mix(vec3(.93, .935, .94), vec3(.985, .985, .98), fract(vK.x * 3.7)); if (vK.y > .1 && vK.y < .5) diffuseColor.rgb *= 1. - mix(.74, .22, smoothstep(30., 80., distance(vP, cameraPosition))) * smoothstep(.55, .95, night); if (vK.z > .5) glow += diffuseColor.rgb * .13; holes(diffuseColor.rgb);' })
    this.box = new Pool(crate(), boxMat, files.length * 54 + 14000, { iK: 4 })
    const plain = white({ color: 0xffffff }), roofs = white({ color: 0xffffff }), leaf = white({ color: 0xffffff, begin: 'float sw = sin(now * 1.25 + iw[3].x * .31 + iw[3].z * .17) + .5 * sin(now * 2.3 + iw[3].x); transformed.x += sw * .035 * position.y; transformed.z += sw * .02 * position.y; transformed *= step(clear, distance(iw[3].xyz, cameraPosition));' }), trunk = white({ color: 0xa9a7a2, begin: 'transformed *= step(clear, distance(iw[3].xyz, cameraPosition));' })
    this.kit = { prism: new Pool(prism(), roofs, 420 + files.length), dome: new Pool(new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.5, 0, 0.5).scale(1, 2, 1), roofs, 260 + files.length), cone: new Pool(new THREE.ConeGeometry(0.5, 1, 20).translate(0.5, 0.5, 0.5), roofs, 260 + files.length), pyr: new Pool(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0.5, 0.5, 0.5).toNonIndexed(), roofs, 260 + files.length), cyl: new Pool(new THREE.CylinderGeometry(0.5, 0.5, 1, 28).translate(0.5, 0.5, 0.5), plain, 420 + files.length), ball: new Pool(blob(), leaf, 7600 + files.length), pine: new Pool(pine(), leaf, 900), stem: new Pool(new THREE.CylinderGeometry(0.5, 0.6, 1, 5, 1, true).translate(0.5, 0.5, 0.5), trunk, 3600 + files.length) }
    this.kit.pyr.m.geometry.computeVertexNormals(); for (const k of ['cyl', 'prism', 'dome', 'cone', 'pyr', 'ball', 'pine']) this.kit[k].tinted(); for (const p of [this.box, ...Object.values(this.kit)]) this.root.add(p.m)
    this.lines = new Map() // one set of boards per folder, so what is off screen is not drawn
    for (const f of files) this.houses.set(f.path, this.make(f.path, f.lines))
    const list = [...this.houses.values()].map((b) => ({ path: b.path, b })); this.plan = (saved && recall(saved, list)) ?? plan(list); this.paint()
    const count = new Map(), dirOf = (b) => b.lot.pool
    for (const b of this.houses.values()) { b.lot = this.plan.lots.get(b.path); count.set(dirOf(b), (count.get(dirOf(b)) ?? 0) + this.room(b)) }
    for (const d of new Set([...count.keys(), ...this.plan.nodes.map((p) => p.pool), ''])) { const p = new Pool(board(), this.textMat, (count.get(d) ?? 0) + 900, { iA: 4, iB: 4 }); p.m.layers.set(2); this.lines.set(d, p); this.root.add(p.m) }
    this.links = links(this.houses); this.over = spans(this.plan, this.links); this.ground(); for (const b of this.houses.values()) this.seat(b)
    for (const [d, p] of this.lines) { const bs = [...this.houses.values()].filter((b) => b.lot.pool === d), bb = new THREE.Box3(); for (const b of bs) bb.expandByPoint(V.set(b.lot.x - 2, b.lot.y - 2, b.lot.z - b.d - 2)).expandByPoint(V.set(b.lot.x + b.w + 2, b.lot.y + b.tall + 14, b.lot.z + 9)); for (const k of this.plan.parks) if (k.pool === d) bb.expandByPoint(V.set(k.x - 3, k.y, k.z - 6)).expandByPoint(V.set(k.x + 9, k.y + 14, k.z + 8)); for (const t of this.plan.terraces) if (t.n.pool === d) bb.expandByPoint(V.set(t.x, t.y - 3, t.z1 + 4)).expandByPoint(V.set(t.x + t.w, t.y + 5, t.z1)); p.m.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); p.m.frustumCulled = true }
  }
  make(path, lines, total = lines.length) { const rows = lines.map((l) => mkRow(tidy(l))), b = { path, name: path.split('/').pop(), rows, wings: wingsOf(rows, path), seed: hash(path), lang: langOf(path), parts: {}, boxes: [], grown: 1, small: total < 45, changed: false }; frame(b); return b }
  room(b) { return b.rows.length + Math.max(40, Math.ceil(b.rows.length * 0.25)) + 1 }
  seat(b) { b.hue = this.plan.all.get(b.lot.dir)?.hue ?? 10; const p = (b.pool = this.lines.get(b.lot.pool)); b.size = this.room(b); b.start = p.take(b.size); this.dress(b); this.colour(b); for (const r of b.rows) this.write(r); b.sign = this.sign(b.name); this.shape(b) }
  dress(b) { b.coat = coat(b.path, b.hue, b.seed) }
  colour(b) { let inb = false; for (const r of b.rows) { const c = colourLine(r.s, inb, b.lang, true); r.c = c.colours; inb = c.inBlock } }
  write(r) { // text of one line into the cell texture
    if (r.slot < 0) { if (this.slots >= ACROSS * this.down) return; r.slot = this.slots++ }
    const o0 = (Math.floor(r.slot / ACROSS) * ACROSS * COLS + (r.slot % ACROSS) * COLS) * 4, d = this.data; let o = o0, sum = 0, i = 0, n = 0
    for (const ch of r.s) { if (n === COLS) break; const g = this.atlas.slot(ch); d[o] = g; d[o + 1] = r.c?.[i] ?? 0; d[o + 3] = this.atlas.cover[g]; sum += this.atlas.cover[g]; o += 4; n++; i += ch.length }
    r.in = Math.max(0, r.s.search(/\S/)); r.end = Math.min(COLS, n); r.ink = (sum / 255 / Math.max(1, r.end - r.in)) * 1.05; this.fresh.push(r.slot)
  }
  flush() {
    const pr = this.r.properties.get(this.tex), tex = pr.__webglTexture; if (!this.fresh.length) return
    if (!tex || pr.__version !== this.tex.version || this.fresh.length > 600) { this.tex.needsUpdate = true; this.fresh.length = 0; return }
    const gl = this.r.getContext(), st = this.r.state; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, tex); st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const s of this.fresh) { const x = (s % ACROSS) * COLS, y = Math.floor(s / ACROSS), o = (y * ACROSS * COLS + x) * 4; gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, COLS, 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, this.data.subarray(o, o + COLS * 4)) } this.fresh.length = 0
  }
  sign(text) { const r = mkRow(text.slice(0, 60)); r.c = null; this.write(r); return r }
  board(p, i, r, x, y, z, cell, h, d, w = 1) { // one line as a board
    const a = p.x.iA.array, b = p.x.iB.array, c1 = r.in + (r.end - r.in + 1.2) * w; p.put(i, x + (r.in - 0.6) * cell, y, z, Math.max(0, (c1 - r.in + 0.6) * cell), h, d)
    a[i * 4] = (r.slot % ACROSS) * COLS; a[i * 4 + 1] = Math.floor(r.slot / ACROSS); a[i * 4 + 2] = r.in - 0.6; a[i * 4 + 3] = c1; b[i * 4] = r.born; b[i * 4 + 1] = r.ink; b[i * 4 + 2] = r.hue ?? 0; b[i * 4 + 3] = r.wall ?? 0
  }
  bx(b, x, y, z, w, h, d, tone, holes = 0, col = 0) { // next box of this building
    let i = b.boxes[b.bi]; if (i === undefined) b.boxes.push((i = this.box.take())); b.bi++; if (i < 0) return
    this.box.put(i, b.lot.x + x, b.lot.y + y, b.lot.z + z, w, h, d); this.box.x.iK.array.set([tone, holes, col, b.coat.accent], i * 4); this.box.touch(i, 1)
  }
  part(b, key, shape, x, y, z, w, h, d) { const tone = C2.setHex(shape === 'cyl' ? b.coat.trim : b.coat.roof, THREE.SRGBColorSpace); const q = b.parts[key]; if (q && q[0] !== shape) { this.kit[q[0]].drop(q[1]); delete b.parts[key] } const [s, i] = (b.parts[key] ??= [shape, this.kit[shape].take()]); if (this.kit[s].x.c) this.kit[s].tint(i, s === 'ball' ? C1.set(LEAF[(b.seed * 50 | 0) % 5]) : tone); this.kit[s].put(i, b.lot.x + x, b.lot.y + y, b.lot.z + z, w, h, d); this.kit[s].touch(i, 1); b.kept.add(key) }
  shape(b) {
    const p = b.pool, L = b.lot, h = b.seed, g = b.grown; let li = b.start, y = PLINTH * g; b.bi = 0; b.kept = new Set()
    const T = b.tiers.length, W = b.w, D = b.d, K = b.coat
    { const z = -D * 0.5 - 0.5, n = D > 4.2 ? 2 : 1; for (let i = 0; i < n; i++) { const q = z + (n > 1 ? (i ? 1 : -1) * 0.95 : 0) // doors under striped awnings on the side street
      this.bx(b, W - 0.02, 0.1 * g, q - 0.07, 0.09, 1.72 * g, 1.04, h, 0, K.trim); this.bx(b, W, 0.1 * g, q, 0.13, 1.62 * g, 0.9, h, 0, K.accent); this.bx(b, W - 0.02, 1.95 * g, q - 0.22, 0.8, 0.09 * g, 1.34, h, -1, K.accent); this.bx(b, W + 0.72, 1.74 * g, q - 0.22, 0.07, 0.24 * g, 1.34, h, -1, K.accent) } }
    this.bx(b, -0.35, -0.05, -D - 0.2, W + 0.7, y + 0.05, D + 1.25, h, 0, K.base); this.bx(b, -0.05, -0.05, 1.0, W * 0.55 + 0.1, 0.28 * g, 0.42, h, 0, K.trim)
    for (let t = 0; t < T; t++) {
      const wings = b.tiers[t], zt = -t * BACK; let tall = 0; const hs = wings.map((w) => w.rows.reduce((s, r) => s + r.k, 0) * LH); tall = Math.max(...hs, b.rows.length < 8 ? 1.5 * g : 0.3 * g) + 0.12
      const w0 = wings.reduce((s, _, i) => s + b.cw[i], 0); this.bx(b, 0, y, -D, w0, tall + 0.02, D + zt - 0.12, h, 1, t % 2 ? K.light : K.wall)
      let x = 0
      wings.forEach((w, wi) => {
        let yy = y + hs[wi]; w.x = x + 0.2; w.z = zt
        for (const [a, z] of storeys(w.rows)) {
          const rs = w.rows.slice(a, z), sh = rs.reduce((s, r) => s + r.k, 0) * LH, k = hash(rs[0].s + b.path), out = 0.08 + (rs.length > 5 ? k * 0.62 : k * 0.25), sw = Math.min(b.cw[wi] - 0.06, wide(rs) + 0.12)
          if (sh > 0.001) this.bx(b, x + 0.05, yy - sh, zt - 0.3, sw, sh - 0.035, out + 0.3, k, 0.25, K.paper[k * 3 | 0])
          for (const r of rs) { r.wall = K.paper[k * 3 | 0]; yy -= r.k * LH; r.y = yy; r.x = x + 0.2; r.z = zt + out; if (li < b.start + b.size - 1) { if (r.end > r.in && r.k > 0.01) this.board(p, li, r, L.x + r.x, L.y + yy + 0.006, L.z + r.z - 0.02 + r.pop, CELL, LH * r.k * 0.92, 0.055, r.w); else p.put(li, 0, 0, 0, 0, 0, 0); li++ } }
        }
        x += b.cw[wi]
      })
      y += tall; this.bx(b, -0.16, y, -D - 0.12, w0 + 0.32, 0.17 * g, D + zt + 0.34, h, 0, K.trim); y += 0.17 * g
      if (t < T - 1 && h * 10 % 1 > 0.35) { const q = 0.5 + ((h * (37 + t * 13)) % 1) * (w0 - 1.2); this.part(b, 'tr' + t, 'ball', q, y + 0.1, zt - 0.62, 0.62, 0.62, 0.62) }
    }
    const zt = -(T - 1) * BACK, tw = b.tiers[T - 1].reduce((s, _, i) => s + b.cw[i], 0), td = D + zt, style = (h * 97) % 1, small = b.small
    b.high = y
    this.bx(b, 0.12, y - 0.02, -D + 0.1, tw - 0.24, 0.07, td - 0.2, h, 0, K.roof)
    if (style < (small ? 0.55 : 0.2)) this.part(b, 'roof', 'prism', -0.2, y, -D - 0.15, tw + 0.4, (1.1 + (h * 7 % 1) * 0.6) * g, td + 0.3)
    else if (style < 0.36) { const r = Math.min(td * 0.8, tw * 0.8, 3); this.part(b, 'drum', 'cyl', tw / 2 - r / 2, y, zt - td / 2 - r / 2, r, 0.5 * g, r); this.part(b, 'roof', 'dome', tw / 2 - r / 2, y + 0.5 * g, zt - td / 2 - r / 2, r, r * 0.52 * g, r); this.part(b, 'tip', 'cone', tw / 2 - 0.09, y + (0.45 + r * 0.5) * g, zt - td / 2 - 0.09, 0.18, 0.8 * g, 0.18) }
    else if (style < 0.5) { const r = Math.min(1.9, tw * 0.5); this.bx(b, tw * 0.16, y, zt - td * 0.5 - r / 2, r, 1.7 * g, r, h, 1, K.light); this.part(b, 'roof', 'pyr', tw * 0.16 - 0.12, y + 1.7 * g, zt - td * 0.5 - r / 2 - 0.12, r + 0.24, 1.5 * g, r + 0.24) }
    else if (style < 0.64) { const r = 1.15; this.part(b, 'drum', 'cyl', tw * 0.66 - r / 2, y + 0.55 * g, zt - td * 0.55 - r / 2, r, 1.15 * g, r); this.part(b, 'roof', 'cone', tw * 0.66 - r / 2 - 0.08, y + 1.7 * g, zt - td * 0.55 - r / 2 - 0.08, r + 0.16, 0.55 * g, r + 0.16); for (const [i, s] of [[0, -1], [1, 1]]) this.bx(b, tw * 0.66 + s * 0.38 - 0.05, y, zt - td * 0.55 - 0.05, 0.1, 0.6 * g, 0.1, h, 0, K.trim) }
    else if (style < 0.8) { this.bx(b, tw * 0.12, y, -D + 0.3, tw * 0.42, 1.25 * g, td * 0.55, h, 1, K.light); this.bx(b, tw * 0.12 - 0.1, y + 1.25 * g, -D + 0.2, tw * 0.42 + 0.2, 0.12 * g, td * 0.55 + 0.2, h, 0, K.trim) }
    else { for (let i = 0; i < 2; i++) { const s = 0.9 - i * 0.2; this.part(b, 'g' + i, 'ball', tw * (0.2 + i * 0.32), y + 0.05, zt - td * 0.5, s, s * g, s) } this.bx(b, tw * 0.62, y, -D + 0.4, tw * 0.28, 0.9 * g, td * 0.4, h, 1, K.light) }
    if (b.changed) { const x = tw - 0.7, f = T > 2 ? 1.5 : 1; this.bx(b, x, y, zt - 0.8, 0.09, 3 * f, 0.09, h); this.bx(b, x + 0.09, y + 2.1 * f, zt - 0.785, 1.35 * f, 0.8 * f, 0.06, -2) } // changed in this session
    // file name stands on the front edge of the roof
    b.sign.wall = K.trim; const c = Math.min(0.17, (tw * 0.94) / Math.max(4, b.sign.end)); this.board(p, b.start + b.size - 1, b.sign, L.x + 0.15, L.y + y, L.z + zt + 0.02, c, c * 2.1 * g, 0.09)
    for (; li < b.start + b.size - 1; li++) p.put(li, 0, 0, 0, 0, 0, 0)
    while (b.boxes.length > b.bi) this.box.drop(b.boxes.pop())
    for (const key of Object.keys(b.parts)) if (!b.kept.has(key)) { const [s, i] = b.parts[key]; this.kit[s].drop(i); delete b.parts[key] }
    p.touch(b.start, b.size)
  }
  ground() {
    const P = this.plan, put = (x, y, z, w, h, d, tone, holes = 0) => { const i = this.box.take(); this.box.put(i, x, y, z, w, h, d); this.box.x.iK.array.set([tone, holes, 0, 0], i * 4) }
    const slab = (w, d, r, top, bottom, mat) => { const s = new THREE.Shape(), x = w / 2, y = d / 2; s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: top - bottom, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2), mat); m.position.set(0, bottom, 0); m.receiveShadow = m.castShadow = true; this.root.add(m); return m }
    const R = P.root, quay = white({ color: 0xe9eaea })
    for (const n of P.nodes) if (n.depth < 2) { const m = slab(n.w + 5, n.d + 5, 4, -0.28, -3, quay); m.position.x = n.x + n.w / 2; m.position.z = n.z - n.d / 2 }
    for (const [x, l] of [[0.1, 15], [0.55, 11]]) { const z = R.z + 2; put(R.x + R.w * x, -0.9, z, 2.6, 0.32, l, 0.6); for (let i = 2; i < l; i += 4) for (const e of [-0.1, 2.4]) put(R.x + R.w * x + e, -2, z + i, 0.3, 1.9, 0.3, 0.2) }
    { const x = R.x + R.w + 3.5, z = R.z - 1, c = this.kit, a = (k, ...v) => c[k].put(c[k].take(), ...v); a('cyl', x - 2.4, -2, z - 2.4, 4.8, 2.6, 4.8); a('cyl', x - 1.1, 0.6, z - 1.1, 2.2, 8, 2.2); a('cyl', x - 1.5, 8.6, z - 1.5, 3, 0.25, 3); a('cyl', x - 0.7, 8.85, z - 0.7, 1.4, 1.4, 1.4); a('cone', x - 1.05, 10.2, z - 1.05, 2.1, 1.3, 2.1) }
    for (const t of P.terraces) { const { hue, depth } = t.n, tone = (l) => 10 + hue * 10 + l, l = Math.min(5, Math.max(0, depth - 1)), z = depth ? 0.42 : 0.3
      put(t.x, t.bottom, t.z0, t.w, t.y - t.bottom, t.z1 - t.z0, tone(l), 0)
      for (const [x, zz, w, d] of [[t.x - 0.1, t.z1 - z + 0.1, t.w + 0.2, z], [t.x - 0.1, t.z0 - 0.1, t.w + 0.2, z], [t.x - 0.1, t.z0, z, t.z1 - t.z0], [t.x + t.w - z + 0.1, t.z0, z, t.z1 - t.z0]]) put(x, t.y - 0.3, zz, w, 0.46, d, tone(8)) } // the edge line
    for (const b of P.bridges) b.d ? put(b.x, RISE - 0.4, b.z - 0.3, b.w, 0.35, b.d + 0.6, 0.6) : put(b.x - 0.3, RISE - 0.4, b.z - 1.2, b.w + 0.6, 0.35, 2.4, 0.6)
    for (const s of P.stairs) { const n = Math.round(s.h / 0.19); for (let i = 0; i < n; i++) put(s.x, s.y - s.h, s.z + i * 0.2 - 0.02, 2.1, s.h - ((i + 1) * s.h) / (n + 1), 0.22, 0.5) }
    const root = this.lines.get('')
    { const r = this.sign(this.name ?? ''), c = Math.min(1.1, (R.w * 0.7) / Math.max(3, r.end)); if (r.end) this.board(root, root.take(), r, R.x + 1.4, -0.28, R.z + 1.2, c, c * 2.05, 0.35) }
    for (const s of P.signs) { // folder names stand on the front wall, bigger for bigger folders
      const n = s.n, r = this.sign(s.text), p = this.lines.get(s.pool) ?? root, i = p.take(), c = Math.min(n.depth === 1 ? 2.6 : n.depth === 2 ? 1.7 : 0.95, Math.max(3, n.depth === 1 ? n.w * 0.9 : s.w) / (r.end + 1.2)); if (!r.end) continue
      r.hue = n.hue + 1; n.sign = { x: s.x + 0.6 * c, y: n.y - (n.depth === 1 ? 2.2 : RISE - 0.05), h: c * 2.05 }; this.board(p, i, r, n.sign.x, n.sign.y, s.z + (n.depth === 1 ? 1.3 : 0.12), c, c * 2.05, 0.22) }
    for (const k of P.parks) { const trees = []; for (let i = 0; i < 4; i++) trees.push(this.tree(k.x + 0.7 + i * 1.4 + hash(k.x + 'a' + i) * 0.6, k.y, k.z - 0.6 - hash(k.z + 'b' + i) * 2.6, 0.8 + hash(k.x + 'c' + i) * 0.7)); this.parks.push({ ...k, trees }) }
    // streets: a pale path in every lane, trees and lamps along it
    this.lampAt = []; const box = (x, y, z, w, h, d, hue) => put(x, y, z, w, h, d, 19 + hue * 10)
    for (const r of P.roads) { const n = P.all.get(r.dir) ?? P.root, w = Math.min(2.2, r.l * 0.5); box(r.x0 + 0.2, r.y - 0.05, r.z - w / 2, r.x1 - r.x0 - 0.4, 0.09, w, n.hue); for (let x = r.x0 + 1; x < r.x1 - 1; x += 7) { const q = hash(r.dir + r.z + x); if (r.l > 5 && q > 0.4) this.tree(x + q * 3, r.y, r.z + r.l * 0.5 - 0.75, 0.55 + q * 0.4); else if (q < 0.3 && this.lampAt.length < 260) this.lampAt.push([x + 2, r.y, r.z + w / 2 + 0.35]) } }
    for (const n of P.nodes) if (n.kids.length && n.depth) box(n.x + 0.45, n.y - 0.05, n.z - n.d + 2, 0.9, 0.08, n.d - 3, n.hue)
    for (const { p, q, n } of this.over.values()) { const x0 = p.x + p.w, w = q.x - x0, z = p.z - 1.1, wide = Math.min(2.6, 1.3 + n * 0.08); for (let i = 0; i < 7; i++) { const u = i / 7, h = Math.sin(((i + 0.5) / 7) * Math.PI) * 0.42; put(x0 - 0.4 + u * (w + 0.8), p.y - 0.18 + h, z - wide / 2, (w + 0.8) / 7 + 0.02, 0.26, wide, 0.7); for (const e of [-wide / 2, wide / 2 - 0.12]) put(x0 - 0.4 + u * (w + 0.8), p.y + 0.08 + h, z + e, (w + 0.8) / 7 + 0.02, 0.5, 0.12, 0.9) } }
    // groves on every open square, so empty ground reads as a park
    const lots = [...P.lots.entries()].map(([p, l]) => [l.x - 2.4, l.x + this.houses.get(p).w + 2.4, l.z - this.houses.get(p).d - 2.4, l.z + 2.4]), roads = P.roads, free = (x, z) => !lots.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !roads.some((r) => x > r.x0 - 1 && x < r.x1 + 1 && Math.abs(z - r.z) < r.l * 0.5 - 0.3) && !P.terraces.some((t) => (Math.abs(z - t.z1) < 1.8 && x > t.x - 2 && x < t.x + t.w + 2) || ((Math.abs(x - t.x) < 1 || Math.abs(x - t.x - t.w) < 1) && z < t.z1 + 1 && z > t.z0 - 1)) && !P.parks.some((k) => x > k.x - 1 && x < k.x + k.w + 1 && z < k.z + 1 && z > k.z - k.d - 1)
    const G = P.w * P.d > 2.4e5 ? 3.6 : 2.5, cells = []; for (let x = -P.w / 2 + 2; x < P.w / 2 - 2; x += G) for (let z = -P.d / 2 + 2; z < P.d / 2 - 2; z += G) { const q = hash('g' + x + z), big = Math.sin(x * 0.11 + 1) * Math.sin(z * 0.13 + 2) + 0.6 * Math.sin(x * 0.05 - z * 0.07); if (hash('h' + z + x) < 0.34 + big * 0.42) cells.push([x + q * G * 0.8, z + ((q * 13) % 1) * G * 0.8, q, big]) }
    const keep = Math.min(1, 2100 / Math.max(1, cells.length * 0.45)); for (const [x, z, q, big] of cells) { if ((q * 77) % 1 > keep) continue; const n = this.folderAt(x, z); if (n && free(x, z)) this.tree(x, n.y, z, 0.7 + ((q * 7) % 1) * 0.85, big) }
    for (const n of P.nodes) if (n.depth < 2) for (let i = 0; i < (n.w + n.d) / 5; i++) { const q = hash(n.dir + 'q' + i), side = q < 0.5, u = hash(n.dir + 'u' + i), x = side ? n.x + (q < 0.25 ? -1.4 : n.w + 1.4) : n.x + u * n.w, z = side ? n.z - u * n.d : n.z - n.d - 1.4; this.bush(x, -0.28, z, 0.5 + q * 0.6) }
  }
  tree(x, y, z, s, big = 0) { // round, or a pine, in the colours of early autumn
    const q = hash('t' + x.toFixed(2) + z.toFixed(2)), kind = q < 0.24 + big * 0.12 ? 'pine' : 'ball', a = this.kit.stem.take(), b = this.kit[kind].take(), c = kind === 'ball' ? this.kit.ball.take() : -1, warm = (q * 31) % 1 < 0.13, col = C1.set(warm ? WARM[(q * 400 | 0) % 4] : LEAF[(q * 300 | 0) % 5]); if (kind === 'pine') col.multiplyScalar(0.8); this.kit[kind].tint(b, col); if (c >= 0) this.kit.ball.tint(c, col.multiplyScalar(1.08)); const o = { x, y, z, s, kind, ids: [a, b, c], k: 1 }; this.plant(o); return o }
  bush(x, y, z, s) { const i = this.kit.ball.take(), q = hash('u' + x + z); this.kit.ball.tint(i, C1.set(LEAF[(q * 50 | 0) % 5])); this.kit.ball.put(i, x - s, y - 0.1, z - s, 2 * s, 1.3 * s, 2 * s) }
  plant({ x, y, z, s, k, kind, ids: [a, b, c] }) { s *= k; const { stem, ball, pine } = this.kit; stem.put(a, x - 0.07 * s, y, z - 0.07 * s, 0.14 * s, 1.1 * s, 0.14 * s); if (kind === 'pine') { pine.put(b, x - 0.85 * s, y + 0.45 * s, z - 0.85 * s, 1.7 * s, 3.4 * s, 1.7 * s); pine.touch(b, 1) } else { ball.put(b, x - 0.78 * s, y + 0.75 * s, z - 0.78 * s, 1.56 * s, 1.45 * s, 1.56 * s); ball.put(c, x - 0.3 * s, y + 1.45 * s, z - 0.55 * s, 1.05 * s, 0.98 * s, 1.05 * s); ball.touch(b, 1); ball.touch(c, 1) } stem.touch(a, 1) }
  add(path, total) { // a new file takes the nearest park in its folder
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', near = (k) => { let d = dir; while (d && !this.plan.all.has(d)) d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''; return k.dir === dir ? 0 : k.dir === this.plan.all.get(d)?.dir ? 1 : dir.startsWith(k.dir) ? 2 : 3 }
    const k = this.parks.sort((a, b) => near(a) - near(b)).shift(); if (!k) return null
    const b = this.make(path, [], total); b.slim = true; b.lot = { ...k, trees: undefined, slim: true }; if (k.dir === dir) this.plan.lots.set(path, b.lot); b.trees = k.trees; b.grown = 0.02; b.size = 420; b.pool = this.lines.get(k.pool); b.start = b.pool.take(b.size); if (b.start < 0) { b.size = 0 } b.hue = this.plan.all.get(b.lot.dir)?.hue ?? 10; this.dress(b); b.sign = this.sign(b.name); this.houses.set(path, b); this.shape(b); return b
  }
  remove(path) { const b = this.houses.get(path); if (!b) return; this.houses.delete(path); this.plan.lots.delete(path); this.parks.push({ ...b.lot, slim: undefined, trees: b.trees ?? null }); b.rows.length = 0; b.wings = [{ rows: [] }]; frame(b); b.gone = 1; this.sink = [...(this.sink ?? []), b] }
  // splice lines in or out, keeping wings
  splice(b, at, del, lines, now) {
    let n = 0, w = b.wings[0]; for (const q of b.wings) { w = q; if (at <= n + q.rows.length && (at < n + q.rows.length || q === b.wings.at(-1) || del === 0)) break; n += q.rows.length }
    const add = lines.map((l) => { const r = mkRow(tidy(l)); r.born = now; return r }); let i = at - n
    for (let k = 0; k < del; k++) { while (i >= w.rows.length && w !== b.wings.at(-1)) { w = b.wings[b.wings.indexOf(w) + 1]; i = 0 } w.rows.splice(i, 1) }
    w.rows.splice(i, 0, ...add); b.rows = b.wings.flatMap((q) => q.rows); const was = b.cw; this.colour(b); for (const r of add) this.write(r); frame(b); b.cw = b.cw.map((x, k) => (was[k] ? Math.max(was[k], b.lot && k ? 0 : x) : x)); b.w = b.cw.reduce((s, x) => s + x, 0); return add
  }
  // From far away a board is a sliver and a tree a few pixels: draw only the front of the one and a rougher copy of the other.
  detail(cam, px) { // px: screen pixels per metre at one metre
    let near = 1e9; for (const p of this.lines.values()) { const s = p.m.boundingSphere; if (!s) continue; const d = Math.max(0.1, cam.position.distanceTo(s.center) - s.radius), far = (LH * px) / d < 2.4; if (s.radius > 0) near = Math.min(near, d); if (p.far !== far) { p.far = far; far ? p.m.geometry.setDrawRange(18, 6) : p.m.geometry.setDrawRange(0, Infinity) } }
    this.box.m.geometry.setDrawRange(0, near > 60 && cam.position.z > this.plan.d / 2 ? 24 : 36)
    const b = this.kit.ball, far = (1.5 * px) / near < 20; if (b.far !== far) { b.far = far; b.fine ??= b.m.geometry; b.rough ??= blob(0); b.m.geometry = far ? b.rough : b.fine }
  }
  groundAt(x, z) { let y = -0.6; for (const t of this.plan.terraces) if (x > t.x && x < t.x + t.w && z < t.z1 && z > t.z0 && t.y > y) y = t.y; return y }
  roofAt(x, z, m = 0.8) { let y = this.groundAt(x, z); for (const b of this.houses.values()) { const L = b.lot; if (x > L.x - m && x < L.x + b.w + m && z < L.z + 1.2 + m && z > L.z - b.d - m) y = Math.max(y, L.y + b.high + 2) } return y }
  // the folder under a point, or under a ray from the camera
  folderAt(x, z) { let n = null; for (const t of this.plan.nodes) if (x > t.x && x < t.x + t.w && z < t.z && z > t.z - t.d && (!n || t.depth > n.depth)) n = t; return n }
  folderOn(o, d) { let n = null, far = 1e9; for (const t of this.plan.nodes) { const k = (t.y - o.y) / d.y; if (k <= 0 || k > far) continue; const x = o.x + d.x * k, z = o.z + d.z * k; if (x > t.x && x < t.x + t.w && z < t.z && z > t.z - t.d) { n = t; far = k } } return n && { n, far } }
  folderOf(path) { return this.plan.all.get(path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '') }
  save() { for (const [p] of this.plan.lots) if (!this.houses.has(p)) this.plan.lots.delete(p); return memo({ ...this.plan, parks: this.parks.map(({ trees, ...k }) => k) }) }
  paint() { // the hue of the ground as a small blurred picture, for light that bounces off it
    const P = this.plan, s = Math.max(P.w + 20, P.d + 20) * 0.5 + 16, c = document.createElement('canvas'), k = 256 / (2 * s); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.filter = 'blur(2px)'
    for (const n of P.nodes) if (n.depth < 2) { g.fillStyle = HUES[n.hue]; g.fillRect((n.x + s) * k, (n.z - n.d + s) * k, n.w * k, n.d * k) } uni.tint.value?.dispose(); uni.tint.value = new THREE.CanvasTexture(c); uni.tint.value.colorSpace = THREE.SRGBColorSpace; uni.tint.value.flipY = false
  }
  hit(o, d) { let best = 1e9, h = null; for (const b of this.houses.values()) { BB.min.set(b.lot.x, b.lot.y, b.lot.z - b.d); BB.max.set(b.lot.x + b.w, b.lot.y + b.high, b.lot.z + 0.7); const p = RAY.set(o, d).intersectBox(BB, V); if (p && p.distanceTo(o) < best) { best = p.distanceTo(o); h = b } } return h && { b: h, p: o.clone().addScaledVector(d, best) } }
}
const V = new THREE.Vector3(), C1 = new THREE.Color(), C2 = new THREE.Color(), BB = new THREE.Box3(), RAY = new THREE.Ray()

