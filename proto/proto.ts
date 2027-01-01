// Three concepts, one idea: a line of code is a solid thing, so an edit moves the file. Pure function of t.
import * as THREE from 'three'
import { colourLine } from '../web/syntax.ts'
const DATA = window.DATA, KIND = window.KIND, COLS = 100
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x: number) => { x = clamp(x); return 1 - (1 - x) ** 3 }, io = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x) }, mix = (a: number, b: number, k: number) => a + (b - a) * k
interface Look {
  bg: number
  fog: [near: number, far: number]
  base: number
  plank: number
  ink: number
  add: number
  addBase: number
  addInk: number
  floor: number
  man: number
}
const T = ({
  model: { bg: 0xc3ccd1, fog: [16, 74], base: 0xc6cdd0, plank: 0xe6eaeb, ink: 0x10191f, add: 0x0f7d4b, addBase: 0x9fc4b1, addInk: 0xffffff, floor: 0xaeb8bd, man: 0x1d262c },
  night: { bg: 0x07090c, fog: [10, 48], base: 0x59616a, plank: 0x737c86, ink: 0x0d1115, add: 0xffd595, addBase: 0x7a6a50, addInk: 0x1a1208, floor: 0x3b4148, man: 0x4a525a },
  land: { bg: 0xc9d1d3, fog: [22, 120], base: 0x3d4c53, plank: 0x3d4c53, ink: 0xe9efee, add: 0xf4f7f4, addBase: 0xf4f7f4, addInk: 0x1b2529, floor: 0x2c373c, man: 0xf0643c },
} as Record<typeof KIND, Look>)[KIND]
await Promise.all(['600 20px "JetBrains Mono"', '800 20px "JetBrains Mono"', '700 20px "Familjen Grotesk"'].map((f) => document.fonts.load(f)))
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = KIND === 'night' ? 1.25 : 1.12
document.body.prepend(renderer.domElement)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(KIND === 'night' ? 58 : 46, 1, 0.05, 300)
scene.background = new THREE.Color(T.bg); scene.fog = new THREE.Fog(T.bg, ...T.fog)
const M = new THREE.Matrix4(), MONO = '"JetBrains Mono"'

/** One line of the file, as it stands now. */
interface Row {
  s: string
  add?: number // which line of the edit it is
  in: number // where its text starts
  end: number
  k: number // how much of its height it has
  slide: number
  a: number // how new it looks
  lv: number
  y?: number
  z: number
  rise?: number
}
function sheet(rows: Row[], px: number) { // text as coverage: comments lighter, keywords full
  const c = document.createElement('canvas'), cw = Math.round(px * 0.5); c.width = COLS * cw; c.height = rows.length * px
  const g = c.getContext('2d')!; let inb = false
  rows.forEach((r, y) => {
    const k = colourLine(r.s, inb, 'c'); inb = k.inBlock
    for (let i = 0; i < Math.min(COLS, r.s.length); i++) { if (r.s[i] === ' ') continue; const q = k.colours[i]; g.fillStyle = `rgba(255,255,255,${[0.92, 0.6, 0.82, 1, 0.92][q!]})`; g.font = `${q === 3 ? 800 : 600} ${px * 0.8}px ${MONO}`; g.fillText(r.s[i]!, i * cw, y * px + px * 0.76) }
  })
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t
}
function material(tex: THREE.Texture, n: number, flat: boolean) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tx: { value: tex }, ink: { value: new THREE.Color(T.ink) }, addInk: { value: new THREE.Color(T.addInk) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iText; varying vec3 vT; varying float vAdd; varying float vY;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vT = vec3(mix(iText.y, iText.z, position.x) / ${COLS}., 1. - (iText.x + ${flat ? 'position.z' : '1. - position.y'}) / ${n}., ${flat ? 'normal.y' : 'normal.z'}); vAdd = iText.w; vY = (instanceMatrix * vec4(position, 1.)).y;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tx; uniform vec3 ink, addInk; varying vec3 vT; varying float vAdd; varying float vY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vT.z > .5) diffuseColor.rgb = mix(diffuseColor.rgb, mix(ink, addInk, clamp(vAdd * 1.4, 0., 1.)), pow(texture2D(tx, vT.xy).a, 1. - .72 * vAdd));
      diffuseColor.rgb *= ${flat ? 'mix(.5, 1., smoothstep(-1.4, .3, vY))' : 'mix(.62, 1., smoothstep(0., 1.1, vY))'};`)

  }
  if (KIND === 'night') { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { (old as (s: THREE.WebGLProgramParametersWithUniforms) => void)(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vAdd * .5;') } }
  return m
}
const unit = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5), BASE = new THREE.Color(T.base), PLANK = new THREE.Color(T.plank), ADD = new THREE.Color(T.add), ADDB = new THREE.Color(T.addBase), C = new THREE.Color()
type Shape = { cell: number; lh: number; px?: number; thick?: number; out?: number; flat?: boolean; insert?: { at: number; add: string[] } | null }
type Label = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>
class File {
  name!: string
  rows!: Row[]
  cell!: number
  lh!: number
  thick!: number
  out!: number
  flat!: boolean
  w!: number
  h!: number
  o!: THREE.Group
  m: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>
  tx: THREE.InstancedBufferAttribute
  key?: number
  label?: Label
  top?: () => void
  constructor(name: string, lines: string[], { cell, lh, px = 32, thick = 0.14, out = 0.07, flat = false, insert = null }: Shape) {
    let rows = lines.map((s) => ({ s: s.replaceAll('\t', '  ') }) as Row)
    if (insert) rows.splice(insert.at, 0, ...insert.add.map((s, k) => ({ s, add: k }) as Row))
    rows.forEach((r) => { r.in = r.s.search(/\S/); r.end = Math.min(COLS, r.s.length); r.k = 1; r.slide = 0; r.a = 0 })
    rows.forEach((r, i) => { let j = i; while (j < rows.length && rows[j]!.in < 0) j++; r.lv = Math.floor((rows[j]?.in ?? 0) / 2) })
    Object.assign(this, { name, rows, cell, lh, thick, out, flat, w: Math.max(...rows.map((r) => r.end)) * cell + cell * 3, o: new THREE.Group() })
    const g = unit.clone(), n = rows.length * 2; g.setAttribute('iText', (this.tx = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)))
    this.m = new THREE.InstancedMesh(g, material(sheet(rows, px), rows.length, flat), n); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; this.o.add(this.m); scene.add(this.o)
    this.lay()
  }
  lay() { // walls stack from the ground up, so a new line lifts what is above it. land runs towards you.
    const key = this.rows.reduce((q, r) => q + r.k * 7 + r.slide * 3 + r.a, 0); if (key === this.key) return; this.key = key
    const { rows, cell, lh } = this, tot = rows.reduce((s, r) => s + r.k, 0); let y = this.flat ? 0 : tot * lh, i = 0
    for (const r of rows) {
      const h = lh * r.k, L = -cell * 1.5
      if (this.flat) { const top = 0.25 + r.lv * 0.11 - (1 - ease(r.k)) * 2.2 + (r.rise ?? 0); M.makeScale(this.w, top + 3, Math.max(1e-4, h - 0.012)); M.setPosition(L, -3, y); y += h }
      else { y -= h; M.makeScale(this.w, Math.max(1e-4, h), this.thick); M.setPosition(L, y, -this.thick); r.y = y }
      this.m.setMatrixAt(i, M); this.tx.setXYZW(i, r === rows[0] ? 0 : rows.indexOf(r), -1.5, this.w / cell - 1.5, r.a); this.m.setColorAt(i, C.copy(BASE).lerp(ADDB, r.a)); r.z = y - h
      if (this.flat || r.in < 0) M.makeScale(0, 0, 0)
      else { const pad = 0.6 * cell; M.makeScale((r.end - r.in) * cell + pad * 2, Math.max(1e-4, h * 0.93), this.out + 0.02); M.setPosition(r.in * cell - pad, y + h * 0.035, r.slide - 0.02) }
      this.m.setMatrixAt(i + 1, M); this.tx.setXYZW(i + 1, rows.indexOf(r), r.in - 0.6, r.end + 0.6, r.a); this.m.setColorAt(i + 1, C.copy(PLANK).lerp(ADD, r.a)); i += 2
    }
    this.h = tot * lh; this.m.instanceMatrix.needsUpdate = this.tx.needsUpdate = this.m.instanceColor!.needsUpdate = true
  }
}
function tag(fig: Figure, text: string) { const w = words(text, KIND === 'land' ? 0.55 : 0.2, KIND === 'night' ? 0xcfd6dc : 0x26323a); w.removeFromParent(); w.material = new THREE.MeshBasicMaterial({ map: w.material.map, color: w.material.color, transparent: true, depthWrite: false, fog: false }); w.geometry.computeBoundingBox(); w.geometry.translate(-w.geometry.boundingBox!.max.x / 2, 0, 0); w.position.y = 1.86; w.onBeforeRender = () => {}; fig.o.add(w); fig.tag = w }
function words(text: string, h: number, color: number, weight = 800): Label { // file names
  const c = document.createElement('canvas'), g = c.getContext('2d')!, f = `${weight} 150px "Familjen Grotesk"`; g.font = f; c.width = Math.ceil(g.measureText(text).width) + 20; c.height = 200; g.font = f; g.fillStyle = '#fff'; g.fillText(text, 10, 150)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * c.width / 200, h).translate(h * c.width / 400, h / 2, 0), new THREE.MeshStandardMaterial({ color, alphaMap: null, map: t, transparent: true, roughness: 1, depthWrite: false })); m.receiveShadow = true; scene.add(m); return m
}
// One plain figure. Same for every agent; you tell them apart by where they stand and the name over them.
class Figure {
  o: THREE.Group
  body: THREE.Group
  legs: [THREE.Group, THREE.Group]
  arms: [THREE.Group, THREE.Group]
  tag!: Label
  constructor(color = T.man, s = 1) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 }), o = (this.o = new THREE.Group()), cap = (r: number, l: number) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 20), mat); m.castShadow = m.receiveShadow = true; return m }
    this.body = new THREE.Group(); o.add(this.body)
    const coat = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.56], [0.235, 0.56], [0.245, 0.6], [0.215, 0.85], [0.2, 1.05], [0.215, 1.25], [0.2, 1.36], [0.13, 1.44], [0.075, 1.47], [0.065, 1.53], [0, 1.53]].map((p) => new THREE.Vector2(...(p as [number, number]))), 36), mat); coat.scale.set(1.12, 1, 0.78); coat.castShadow = coat.receiveShadow = true
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 28, 20), mat); head.scale.set(0.92, 1.14, 1); head.position.y = 1.63; head.castShadow = true; this.body.add(coat, head)
    const limb = (x: number, y: number, r: number, l: number) => { const g = new THREE.Group(); g.position.set(x, y, 0); const m = cap(r, l); m.position.y = -l / 2 - r * 0.3; g.add(m); this.body.add(g); return g }
    this.legs = [limb(-0.09, 0.76, 0.068, 0.6), limb(0.09, 0.76, 0.068, 0.6)]; this.arms = [limb(-0.225, 1.33, 0.052, 0.5), limb(0.225, 1.33, 0.052, 0.5)]
    for (const l of this.legs) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 6, 14).rotateX(Math.PI / 2), mat); f.position.set(0, -0.7, 0.05); f.castShadow = true; l.add(f) }
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); blob.position.y = 0.012; o.add(blob)
    o.scale.setScalar(s); scene.add(o)
  }
  pose(x: number, y: number, z: number, face: number, walk = 0, reach = 0) { // walk: metres walked, 0 = still
    const p = walk * 3.4, a = walk ? 0.55 : 0; this.o.position.set(x, y, z); this.o.rotation.y = face; this.body.position.y = walk ? Math.abs(Math.sin(p)) * 0.035 : 0
    this.legs[0].rotation.x = Math.sin(p) * a; this.legs[1].rotation.x = -Math.sin(p) * a
    this.arms[0].rotation.set(mix(-Math.sin(p) * a * 0.8, -1.25, reach), 0, mix(-0.1, -0.12, reach)); this.arms[1].rotation.set(mix(Math.sin(p) * a * 0.8, -1.25, reach), 0, mix(0.1, 0.12, reach)); this.body.rotation.x = reach * 0.07
  }
}
const D = DATA, E = D.edit, START = 1.4, STEP = 0.55, N = E.add.length, END = START + N * STEP, LOOP = END + 3.2
// how far line k of the edit has come, at time t
const come = (t: number, k: number) => clamp((t - START - k * STEP) / (STEP * 0.95))
const fade = (t: number, k: number) => { const c = come(t, k); return c > 0 ? 1 : 0 }
let update: (t: number) => void, home: (t: number) => void
const people: Figure[] = [], solid: [x: number, z: number, w: number, d: number][] = []
document.documentElement.style.setProperty('--fg', KIND === 'night' ? '#cfd6dc' : '#26323a')

if (KIND === 'model' || KIND === 'night') {
  const night = KIND === 'night', o = { cell: 0.052, lh: 0.104 }
  const hero = new File(E.name, E.lines, { ...o, px: 48, insert: E, thick: night ? 0.16 : 0.9, out: night ? 0.05 : 0.06 }), all = [hero]
  const place = (f: File, x: number, z: number, ry: number) => { f.o.position.set(x, 0, z); f.o.rotation.y = ry; const w = words(f.name, 0.42, night ? 0xd5dbe0 : 0x26323a); f.label = w; w.position.set(0, 0, 0.02); f.o.add(w); all.push(f); f.top = () => w.position.set(0, f.h + 0.02, 0); f.top(); if (!night) { const q = ry ? -1 : 1; solid.push([x + q * (f.w / 2 - 0.08), z - q * 0.45, f.w / 2 + 0.6, 1.1]) } return f }
  const slab = (s: (typeof DATA)['files'][number], n: number) => new File(s.name, s.lines.slice(0, n), { ...o, px: 24, thick: night ? 0.14 : 0.9 })
  if (!night) {
    place(hero, 0, 0, 0)
    // a street of files: folders are streets, long files are several slabs deep
    let i = 0; const S = D.files, spot: [x: number, z: number, ry: number, n: number][] = [[-7.4, 0, 0, 40], [6.6, 0, 0, 56], [-15, -0.5, 0, 48], [13.6, 0, 0, 62], [-6.5, 13.5, Math.PI, 40], [1.2, 13.5, Math.PI, 30], [9, 13.5, Math.PI, 52], [16.5, 13.5, Math.PI, 40], [-3.5, -9, 0, 70], [4.5, -9.5, 0, 52], [12, -9, 0, 74], [-12, -9.5, 0, 60], [20.8, 0, 0, 44], [20, -9.4, 0, 60], [0, -18, 0, 80], [9, -18.5, 0, 90], [-9, -18, 0, 74]]
    for (const [x, z, ry, n] of spot) { const f = S[i++ % S.length]; if (f) { const m = slab(f, n); place(m, x, z, ry) } }
    const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: T.floor, roughness: 1 })); g.receiveShadow = true; scene.add(g)
    scene.add(new THREE.HemisphereLight(0xdfe9ef, 0x8f9a9f, 1.7)); const sun = new THREE.DirectionalLight(0xffefdc, 2.9); sun.position.set(-15, 13, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 70 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5; scene.add(sun)
  } else {
    // a folder is a hall. nothing is lit but the lamp each agent carries.
    place(hero, -2.6, -3.1, 0); let i = 0; const S = D.files
    for (let k = -3; k <= 5; k++) { if (k) place(slab(S[i++ % S.length]!, 50), -2.6 + k * 5.7, -3.1, 0); place(slab(S[i++ % S.length]!, 50), 2.6 + k * 5.7, 3.1, Math.PI) }
    const std = (c: number, r: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), g = new THREE.Mesh(new THREE.PlaneGeometry(90, 6.6).rotateX(-Math.PI / 2), std(T.floor, 0.55)); g.receiveShadow = true; scene.add(g)
    for (let x = -26; x < 44; x += 5.7) for (const z of [-3.05, 3.05]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.34, 7.4, 0.5), std(0x4a5159, 0.95)); p.position.set(x - 0.2, 3.7, z); p.castShadow = p.receiveShadow = true; scene.add(p) }
    for (const z of [-3.25, 3.25]) { const b = new THREE.Mesh(new THREE.BoxGeometry(90, 7.4, 0.1), std(0x30363c, 1)); b.position.set(0, 3.7, z); b.receiveShadow = true; scene.add(b) }
    scene.add(new THREE.HemisphereLight(0x8fa6bd, 0x1a1d22, 0.32))
  }
  const lamp = (int: number, far: number) => { const l = new THREE.PointLight(0xffc98a, int, far, 1.7); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.003; l.shadow.radius = 5; scene.add(l); const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe6c0 })); l.add(b); return l }
  const L = night ? [lamp(26, 17), lamp(16, 13)] : [], A = new Figure(), B = new Figure(), hx = hero.o.position.x, hz = hero.o.position.z
  const added = hero.rows.filter((r) => r.add !== undefined)
  tag(A, 'Claude'); tag(B, 'Explore'); people.push(A, B)
  update = (t) => {
    for (const r of added) { const c = come(t, r.add!); r.k = c > 0 ? Math.max(1e-3, io(c / 0.55)) : 1e-4; r.slide = (1 - ease((c - 0.25) / 0.75)) * 0.55 * (c > 0 ? 1 : 0); r.a = c > 0 ? 1 : 0; if (c <= 0) r.slide = 0 }
    hero.lay(); hero.top!()
    const cur = clamp(Math.floor((t - START) / STEP), 0, N - 1), c = come(t, cur), busy = t > START && t < END
    const inx = -4.2 * (1 - io(t / 1.3)), x = hx + (night ? 4.05 : 4.5) + inx * (night ? -1 : -1), away = io((t - END - 0.3) / 1.4)
    A.pose(x + away * 0.5, 0, hz + 0.86 + away * 0.7, t < 1.3 ? mix(-Math.PI / 2, -Math.PI, io((t - 0.9) / 0.4)) : Math.PI, t < 1.25 ? t * 3 + 0.01 : away > 0 && away < 1 ? away * 1.2 : 0, busy ? 1 - 0.35 * ease((c - 0.2) / 0.6) : 0)
    if (night) { B.pose(12.5 + Math.sin(t * 0.35) * 0.4, 0, -1.9, Math.PI, 0, 0.3); L[0]!.position.set(x - 0.62, 1.62, hz + 1.12 + away * 0.6); L[1]!.position.set(11.9, 1.65, -1.7); L[0]!.intensity = 26 * (1 + 0.02 * Math.sin(t * 9)) } else B.pose(5.4 + t * 0.62, 0, 4.7, Math.PI / 2, t * 0.62 + 0.01)
  }
  home = night ? (t) => { const k = io(t / LOOP); cam.position.set(hx + mix(-0.9, 0.2, k), 1.66, mix(0.9, 0.35, k)); cam.lookAt(hx + mix(3.3, 2.9, k), mix(1.6, 1.8, k), hz + 0.1) } : (t) => { const k = io(t / LOOP); cam.position.set(mix(-1.3, -0.5, k), 1.7, mix(4.7, 4.1, k)); cam.lookAt(mix(2.9, 2.7, k), mix(1.7, 1.95, k), 0) }
  window.shots = night ? { wide: [[-9.5, 2.1, 1.6], [6, 1.9, -1.6]], close: [[hx + 0.7, 1.55, hz + 1.9], [hx + 2.1, 1.45, hz]] } : { wide: [[-10.5, 5.6, 8.6], [4.5, 1.4, -3]], close: [[1.0, 1.5, 2.2], [1.75, 1.35, 0]] }
} else {
  const o = { cell: 0.3, lh: 0.6, flat: true }, hero = new File(E.name, E.lines, { ...o, px: 48, insert: E }), ins = hero.rows.findIndex((r) => r.add === 0)
  const S = D.files, spots: [x: number, z: number, n: number][] = [[-34, -10, 62], [32, -14, 70], [-31, 32, 40], [33, 34, 50], [0, -50, 78], [-36, -62, 70], [34, -66, 80]]
  const put = (f: File, x: number, z: number) => { f.o.position.set(x, 0, z); const w = words(f.name, 3, 0x37444a); w.rotation.x = -Math.PI / 2; w.position.set(0, 0.3, -0.5); f.o.add(w); return f }
  put(hero, 0, 0); spots.forEach(([x, z, n], i) => put(new File(S[i]!.name, S[i]!.lines.slice(0, n), { ...o, px: 20 }), x, z))
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: T.bg, transparent: true, opacity: 0.93 })); mist.position.y = -1.3; scene.add(mist)
  scene.add(new THREE.HemisphereLight(0xeef4f5, 0x59666b, 1.9)); const sun = new THREE.DirectionalLight(0xffe9cf, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, far: 100 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4; scene.add(sun, sun.target)
  const A = new Figure(), B = new Figure(), added = hero.rows.slice(ins, ins + N), z0 = ins * o.lh; sun.position.set(-22, 17, z0 - 12); sun.target.position.set(6, 0, z0)
  tag(A, 'Claude'); tag(B, 'Explore'); people.push(A, B)
  update = (t) => {
    for (const r of added) { const c = come(t, r.add!); r.k = c > 0 ? io(c / 0.8) : 1e-4; r.a = c > 0 ? 1 : 0 }
    hero.lay()
    const cur = clamp(Math.floor((t - START) / STEP), 0, N - 1), r = added[cur]!, after = t > END, lead = added[0]!.z, z = after ? added[N - 1]!.z : r.z
    // walks along the edge above the gap, then stands on what it built
    const c = come(t, cur), away = io((t - END) / 1.6), x = 3.2 + (t < START ? -2 + t * 1.4 : 0) + Math.sin(t * 0.5) * 0.6, standZ = mix(Math.max(z, lead) + 0.3, lead + 1.5, away)
    const lvl = 0.25 + r.lv * 0.11 - (1 - ease(r.k)) * 0.2
    A.pose(x + 15.6, mix(after ? 0.25 : lvl, 0.36, away), standZ, t < START ? Math.PI / 2 : mix(-0.5, -0.9, away), t < START ? t * 1.6 + 0.01 : 0, t > START && !after ? 0.35 : 0)
    B.pose(-20 + t * 0.7, 1.1, -7 + 15 * 0.6, Math.PI / 2, t * 0.7 + 0.01)
  }
  home = (t) => { const k = io(t / LOOP); cam.position.set(mix(10.8, 11.2, k), mix(10, 11, k), z0 + mix(14.6, 16.4, k)); cam.lookAt(mix(11, 11, k), 0, z0 + mix(1.6, 3.4, k)) }
  window.shots = { wide: [[-13, 13, z0 + 27], [8, 0, z0 - 10]], close: [[5.4, 2.6, z0 + 6.4], [6.6, 0.4, z0 + 1]] }
}
let tick = 0
const tags = people, render = (all?: boolean) => { if (all || tick++ % 2 === 0) renderer.shadowMap.needsUpdate = true; cam.updateMatrixWorld(); for (const f of tags) f.tag.quaternion.copy(f.o.quaternion).invert().multiply(cam.quaternion); renderer.render(scene, cam) }
// walk it yourself
const keys = new Set<string>(); let free: { yaw: number; pitch: number; p: THREE.Vector3 } | null = null, last = 0, clock = 0, manual = new URLSearchParams(location.search).has('manual')
const grab = () => { if (!free) { const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); free = { yaw: e.y, pitch: e.x, p: cam.position.clone() } } }
addEventListener('keydown', (e) => { if (/^(Key[WASDQE]|Arrow.*)$/.test(e.code)) { e.preventDefault(); grab(); keys.add(e.code) } if (e.code === 'KeyR') { free = null; clock = 0 } }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear())
renderer.domElement.addEventListener('pointermove', (e) => { if (e.buttons) { grab(); free!.yaw += e.movementX * 0.0035; free!.pitch = clamp(free!.pitch + e.movementY * 0.0035, -1.4, 1.4) } })
const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(w, h); cam.aspect = w / h; cam.fov = (KIND === 'night' ? 58 : 46) * (w < h ? 1.45 : 1); cam.updateProjectionMatrix() }
addEventListener('resize', size); size()
const draw = (dt: number) => {
  update(clock % LOOP)
  if (free) { const f = +(keys.has('KeyW') || keys.has('ArrowUp')) - +(keys.has('KeyS') || keys.has('ArrowDown')), s = +(keys.has('KeyD') || keys.has('ArrowRight')) - +(keys.has('KeyA') || keys.has('ArrowLeft')), v = (KIND === 'land' ? 9 : 3.6) * dt; free.p.x += (-Math.sin(free.yaw) * f + Math.cos(free.yaw) * s) * v; free.p.z += (-Math.cos(free.yaw) * f - Math.sin(free.yaw) * s) * v; free.p.y = Math.max(KIND === 'land' ? 2.2 : 0.4, free.p.y + (+keys.has('KeyE') - +keys.has('KeyQ')) * v); if (KIND === 'night') free.p.z = clamp(free.p.z, -2.5, 2.5); if (KIND === 'model') for (const f of solid) { const [x, z, w, d] = f, dx = free.p.x - x, dz = free.p.z - z; if (Math.abs(dx) < w && Math.abs(dz) < d && free.p.y < 9) { if (w - Math.abs(dx) < d - Math.abs(dz)) free.p.x = x + Math.sign(dx) * w; else free.p.z = z + Math.sign(dz) * d } } cam.position.copy(free.p); cam.rotation.set(free.pitch, free.yaw, 0, 'YXZ') } else home(clock % LOOP)
  render()
}
await document.fonts.ready
window.at = (t, shot) => { clock = t; free = null; update(t % LOOP); if (shot) { cam.position.set(...shots[shot]![0]); cam.lookAt(...shots[shot]![1]); render(true) } else { tick = 0; draw(0) } }
window.LOOP = LOOP; window.info = renderer.info as unknown as typeof info // the town's pages have a function by this name
if (!manual) requestAnimationFrame(function f(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt; draw(dt); requestAnimationFrame(f) })
document.body.classList.add('ready')
