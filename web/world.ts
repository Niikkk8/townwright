// The place: island, sea, sky, streets, houses. No agents in here.
import * as THREE from 'three'
import { Kit, houseMaterial, SHAPES } from './kit.ts'
import { Letters } from './letters.ts'
import { Pages, colourRow, hex } from './text.ts'
import { langOf } from './syntax.ts'
import * as P from './plan.ts'
import { LAND, LEAVES, LETTER, PAINT, SKY, STREETS } from './palette.ts'
import type { TownMessage } from '../types/protocol.ts'
import type { Job } from './job.ts'
import type { Lang } from './syntax.ts'
import type { Hit, PageRow, Part, Plant, Street, StreetLot } from './types.ts'

const { hash, ROWS, PW, PH, LH, SIDE, DEPTH, STREET, BLVD, PITCH } = P
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex()
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
const T4 = new THREE.Matrix4(), O = new THREE.Object3D()

export class House {
  path: string
  cols: number
  x: number
  z: number
  dir: number
  w: World
  lot: StreetLot
  lang: Lang
  rows: PageRow[]
  slots: number[]
  jobs: Job[]
  parts: Record<string, Part>
  names: Record<number, number[]>
  h: number
  wall: number
  body: number
  roof: number
  grown: number
  y0: number
  n!: number
  flags?: Set<number>
  gone!: boolean
  constructor(world: World, path: string, lines: string[], lot: StreetLot) {
    this.w = world; this.path = path; this.lot = lot; this.cols = lot.cols; this.lang = langOf(path)
    this.rows = lines.map((s) => ({ s: tidy(s) })); this.slots = []; this.jobs = []; this.parts = {}; this.names = {}
    const [wall, body, roof] = STREETS[lot.street.tint % STREETS.length], h = (this.h = hash(path))
    this.wall = wall; this.body = mix(body, h > 0.5 ? 0xffffff : roof, 0.05 + 0.16 * hash(path + 'b')); this.roof = roof
    this.x = lot.x; this.z = lot.z; this.dir = lot.dir
    this.grown = P.height(this.rows.length, this.cols); this.y0 = 0
    this.refresh(0)
  }
  get H() { return P.height(this.rows.length, this.cols) }
  get name() { return this.path.split('/').pop()! }
  // world position of a character cell, `out` metres in front of the wall
  cell(row: number, col: number, out = 0) {
    const p = P.page(this.rows.length, this.cols, Math.floor(row / ROWS)), lx = p.x - PW / 2 + (col + 0.5) * P.CELLW, y = p.top - ((row % ROWS) + 0.5) * LH
    return V(this.x + lx * this.dir, y, this.z + this.dir * (0.09 + out))
  }
  // re-draws every page from the one holding line `from`
  refresh(from: number) {
    let b = false
    for (let i = 0; i < this.rows.length; i++) b = colourRow(this.rows[i], b, this.lang)!
    const pages = Math.max(1, Math.ceil(this.rows.length / ROWS))
    while (this.slots.length > pages) this.w.pages.give(this.slots.pop()!)
    while (this.slots.length < pages) this.slots.push(this.w.pages.take()!)
    for (let p = Math.floor(from / ROWS); p < pages; p++) this.w.pages.write(this.slots[p], this.rows, p * ROWS)
    if (this.n !== this.rows.length) { this.n = this.rows.length; this.place() }
  }
  // same line count: only the touched pages
  refreshRow(row: number, low = row) {
    let b = low ? this.rows[low - 1]?.outb ?? false : false
    for (let i = low; i < this.rows.length; i++) { const was = this.rows[i].outb, had = this.rows[i].col; b = colourRow(this.rows[i], b, this.lang)!; if (i > row && had && was === b) break }
    for (let p = Math.floor(low / ROWS); p <= Math.floor(row / ROWS); p++) this.w.pages.write(this.slots[p], this.rows, p * ROWS)
  }
  redraw(row: number) { this.w.pages.write(this.slots[Math.floor(row / ROWS)], this.rows, Math.floor(row / ROWS) * ROWS) }
  place() {
    const { w } = this, k = w.kit, q = this.parts, g = this.grown, n = this.rows.length
    const lit = this.dir > 0 ? 1.04 : 0.9, ry = this.dir > 0 ? 0 : Math.PI, back = this.z - this.dir * DEPTH / 2
    this.slots.forEach((s, i) => {
      const p = P.page(n, this.cols, i), h = p.rows * LH
      O.position.set(this.x + p.x * this.dir, p.top - h / 2 + this.y0, this.z + this.dir * 0.09); O.rotation.set(0, ry, 0); O.scale.set(PW + 4 * P.CELLW, h + 1.2 * LH, 1); O.translateX(-0.6 * P.CELLW); O.updateMatrix()
      w.pages.place(s, p.top > g + 0.6 ? T4.makeScale(0, 0, 0) : O.matrix, p.rows, this.wall, lit)
    })
    const W = this.lot.w, at = (kk: string, shape: string, dx: number, y: number, dz: number, sx: number, sy: number, sz: number, c: number, r = 0) => (q[kk] = k.put(shape, this.x + dx * this.dir, y + this.y0, back + dz * this.dir, sx, sy, sz, c, ry + r, q[kk]))
    q.body = w.houses.put('box', this.x, this.y0, back, W, g, DEPTH, this.body, ry, q.body)
    at('plinth', 'box', 0, 0, 0, W + 0.24, 0.5, DEPTH + 0.24, mix(this.wall, 0xffffff, 0.12))
    const first = P.page(n, this.cols, 0), floors = P.page(n, this.cols, this.slots.length - 1).floor
    // name over the door
    O.position.set(this.x, first.top + 0.56 + this.y0, this.z + this.dir * 0.17); O.rotation.set(0, ry, 0); O.scale.setScalar(1); O.updateMatrix()
    at('board', 'slab', 0, first.top + 0.16, DEPTH / 2 + 0.05, W - 0.5, 0.8, 0.1, this.roof)
    for (let c = 0; c < this.cols; c++) { O.position.x = this.x + (c - (this.cols - 1) / 2) * (PW + SIDE) * this.dir; O.updateMatrix(); this.names[c] = w.letters.write(this.name, O.matrix, 0.56, 0xfff6df, PW, this.names[c]) }
    // ledges between floors, so height reads as storeys
    for (let f = 1; f < 14; f++) {
      const kk = 'ledge' + f, y = P.BASE + PH + P.BAND + 0.02 + (f - 1) * P.FLOOR
      if (f <= floors && y < g) at(kk, 'box', 0, y - 0.16, 0.06, W + 0.22, 0.2, DEPTH + 0.2, mix(this.body, 0xffffff, 0.35))
      else if (q[kk]) { k.drop(q[kk]); delete q[kk] }
    }
    const style = floors ? 'flat' : this.h < 0.42 ? 'gable' : this.h < 0.68 ? 'hip' : 'flat'
    const shape = { gable: 'prism', hip: 'pyr', flat: 'slab' }[style], lose = (...l: string[]) => { for (const kk of l) if (q[kk]) { k.drop(q[kk]); delete q[kk] } }
    if (q.roof && q.roof[0] !== shape) lose('roof')
    if (style === 'flat') lose('chim'); else lose('hut', 'hutTop')
    if (floors < 2) lose('tank', 'tankTop', 'tankLeg')
    if (style === 'gable') at('roof', 'prism', 0, g, 0, DEPTH + 0.7, 1.7 + this.h, W + 0.5, this.roof, Math.PI / 2)
    else if (style === 'hip') at('roof', 'pyr', 0, g, 0, W + 0.6, 1.9, DEPTH + 0.7, this.roof)
    else {
      at('roof', 'slab', 0, g, 0, W + 0.3, 0.22, DEPTH + 0.3, mix(this.roof, 0xffffff, 0.1))
      at('hut', 'box', (this.h - 0.5) * W * 0.5, g + 0.2, -0.8, 1.7, 1.3, 1.6, this.body)
      at('hutTop', 'pyr', (this.h - 0.5) * W * 0.5, g + 1.5, -0.8, 2.1, 0.8, 2, this.roof)
      if (floors > 1) { at('tank', 'cyl', (this.h < 0.5 ? 0.28 : -0.28) * W, g + 0.9, -0.6, 1.8, 1.7, 1.8, LAND.trunk); at('tankTop', 'cone', (this.h < 0.5 ? 0.28 : -0.28) * W, g + 2.6, -0.6, 2.2, 0.8, 2.2, this.roof); at('tankLeg', 'box', (this.h < 0.5 ? 0.28 : -0.28) * W, g, -0.6, 1.1, 0.9, 1.1, mix(LAND.trunk, 0, 0.3)) }
    }
    // a flag for everyone who changed this file, so the map shows what the session touched
    ;[...(this.flags ??= new Set())].forEach((t, i) => {
      const top = g + (style === 'gable' ? 1.5 + this.h : style === 'hip' ? 1.7 : 0.2), x = W * (0.5 - (i + 1) / (this.flags!.size + 1)) * 0.8
      at('pole' + t, 'cyl', x, top, 0, 0.3, 14, 0.3, 0xfdf6e3); at('flag' + t, 'box', x + 4, top + 9, 0, 7.8, 4.8, 0.2, PAINT[t])
    })
    if (style !== 'flat') at('chim', 'box', W * 0.28, g + 0.5, -1, 0.6, 1.7, 0.6, mix(this.body, this.roof, 0.35))
    w.sunDirty = true
  }
  // houses climb to their new height instead of jumping
  update(dt: number) {
    const H = this.H, sinking = this.gone
    if (sinking) { this.y0 -= dt * (2 + this.grown * 0.5); this.place(); if (this.y0 < -this.grown - 4) this.remove(); return }
    if (Math.abs(H - this.grown) < 0.004) return
    this.grown += (H - this.grown) * (1 - Math.exp(-dt * 5)); if (Math.abs(H - this.grown) < 0.01) this.grown = H
    this.place()
  }
  remove() {
    for (const s of this.slots) this.w.pages.give(s)
    for (const [k, p] of Object.entries(this.parts)) (k === 'body' ? this.w.houses : this.w.kit).drop(p)
    for (const n of Object.values(this.names)) this.w.letters.erase(n)
    if (this.w.town.get(this.path) === this) this.w.town.delete(this.path)
    this.w.leaving.delete(this)
  }
}
export const tidy = (s: string) => s.replace(/\t/g, '  ').replace(/[\u200b\ufeff\r]/g, '')

export class World {
  renderer: THREE.WebGLRenderer
  fog: { fog: { value: THREE.Vector3 }; fogAt: { value: THREE.Vector2 } }
  scene: THREE.Scene
  stone: THREE.MeshLambertMaterial
  pages: Pages
  letters: Letters
  kit: Kit
  houses: Kit
  town: Map<string, House>
  leaving: Set<House>
  sun!: THREE.DirectionalLight
  cloud!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  name!: string
  plan!: ReturnType<typeof P.plan>
  trees!: Plant[]
  far!: number
  centre!: THREE.Vector3
  radius!: number
  stone_w!: number
  land?: THREE.Group
  foam!: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>[]
  hull!: number[]
  sunDirty!: boolean
  sunWait?: number
  cam!: THREE.PerspectiveCamera
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog(SKY.low, 200, 900)
    this.stone = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.pages = new Pages(renderer, 40)
    this.fog = { fog: this.pages.uniforms.fog, fogAt: this.pages.uniforms.fogAt }
    this.fog.fog.value.set(...hex(SKY.low))
    this.letters = new Letters(this.fog)
    this.kit = new Kit(this.stone)
    this.houses = new Kit(houseMaterial(), { box: 2400 })
    this.scene.add(this.pages.object, this.letters.mesh, this.kit.object, this.houses.object)
    this.town = new Map(); this.leaving = new Set()
    this.light(); this.sky(); this.clouds()
  }
  light() {
    this.scene.add(new THREE.HemisphereLight(0xd8eeff, 0xf0d3b0, 2.3))
    const s = (this.sun = new THREE.DirectionalLight(0xffe3b5, 2.5))
    s.castShadow = true; s.shadow.mapSize.set(4096, 4096); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.12; s.shadow.radius = 2.5
    this.scene.add(s, s.target)
    this.renderer.shadowMap.autoUpdate = false
  }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: V(...hex(SKY.top)) }, b: { value: V(...hex(SKY.mid)) }, c: { value: V(...hex(SKY.low)) }, sun: { value: V(-0.55, 0.5, 0.62).normalize() } },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: 'uniform vec3 a, b, c, sun; varying vec3 d; void main(){ vec3 n = normalize(d); float h = n.y; vec3 k = mix(c, b, smoothstep(.0, .22, h)); k = mix(k, a, smoothstep(.15, .75, h)); float s = dot(n, sun); k = mix(k, vec3(1., .96, .84), smoothstep(.985, .989, s)); k += vec3(.16,.09,.02) * smoothstep(.7, 1., s); gl_FragColor = vec4(k, 1.); }' })
    const s = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m); s.frustumCulled = false; s.renderOrder = -1; this.scene.add(s)
  }
  clouds() {
    const g = SHAPES.blob(), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xfffaf0, fog: false }), 80); let i = 0
    for (let c = 0; c < 13; c++) {
      const a = (c / 13) * Math.PI * 2 + hash('c' + c), r = 420 + 200 * hash('r' + c), y = 95 + 90 * hash('y' + c)
      for (let k = 0; k < 6; k++) { const s = 34 * (0.5 + hash(c + 's' + k)); O.position.set(Math.cos(a) * r + (k - 2.5) * 20, y + s * 0.12, Math.sin(a) * r + 14 * hash(k + 'z' + c)); O.rotation.set(0, k, 0); O.scale.set(s * 1.3, s * 0.42, s * 0.9); O.updateMatrix(); m.setMatrixAt(i++, O.matrix) }
    }
    m.count = i; m.frustumCulled = false; this.scene.add((this.cloud = m))
  }

  build(snapshot: TownMessage) {
    for (const h of this.town.values()) h.jobs = []
    this.town.clear(); this.leaving.clear(); this.kit.reset(); this.houses.reset(); this.letters.reset()
    this.name = snapshot.name
    const files = snapshot.files.map((f) => ({ path: f.path, n: f.lines.length }))
    this.plan = P.plan(files)
    const pages = files.reduce((s, f) => s + Math.max(1, Math.ceil(f.n / ROWS)), 0)
    if (this.pages.used) this.pages.mesh.count = 0
    this.pages.reset(pages)
    for (const f of snapshot.files) this.town.set(f.path, new House(this, f.path, f.lines, this.plan.lots.get(f.path)!))
    this.trees = []
    this.dress()
    this.ground()
    this.woods()
  }
  // a new file takes the next free lot; a new folder joins the nearest street it belongs to
  add(path: string) {
    let dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const find = (d: string) => this.plan.streets.filter((s) => s.dir === d).sort((a, b) => P.streetLen(a) - P.streetLen(b))[0]
    let s = find(dir)
    while (!s && dir) { dir = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : ''; s = find(dir) }
    s ??= this.plan.streets[0]
    const before = P.streetLen(s), h = new House(this, path, [], P.lot(s, path, 1))
    h.grown = 0.3; h.place(); this.town.set(path, h)
    this.trees = this.trees.filter((t) => { if (Math.abs(t.x - h.x) > h.lot.w / 2 + 3 || Math.abs(t.z - (h.z - h.dir * 2.5)) > 6) return true; t.parts.forEach((p) => this.kit.drop(p)); return false })
    if (P.streetLen(s) > before) { this.road(s); this.ground() }
    return h
  }
  road(s: Street) {
    const len = P.streetLen(s) + 1, x0 = BLVD / 2, cx = (x0 + len) / 2 * s.side
    s.road = this.kit.put('slab', cx, 0.0, s.z, len - x0, 0.1, STREET - 4, LAND.road, 0, s.road)
    s.walk = this.kit.put('slab', cx, 0.0, s.z, len - x0 - 1, 0.22, STREET + DEPTH * 2 + 1.2, LAND.walk, 0, s.walk)
    // the road is cut out of the paving with a darker top strip
    s.top = this.kit.put('slab', cx, 0.2, s.z, len - x0, 0.05, STREET - 4.4, LAND.road, 0, s.top)
  }
  dress() {
    const k = this.kit, L = this.letters, ss = this.plan.streets, far = Math.min(...ss.map((s) => s.z)) - PITCH / 2
    this.far = far
    k.put('slab', 0, 0, (14 + far) / 2, BLVD + 1, 0.22, 14 - far, LAND.walk)
    k.put('slab', 0, 0.2, (10 + far) / 2, BLVD - 5, 0.05, 10 - far, LAND.road)
    k.put('cyl', 0, 0, 24, 40, 0.24, 40, LAND.walk)
    const tree = (x: number, z: number, s: number) => { const at = this.trees.push({ x, z, parts: [] }) - 1, put = (...a: Parameters<Kit['put']>) => this.trees[at].parts.push(k.put(...a)); const c = LEAVES[Math.floor(hash(x + 't' + z) * LEAVES.length)]; put('cyl', x, 0.2, z, 0.32 * s, 1.9 * s, 0.32 * s, LAND.trunk); if (hash(z + 'k' + x) > 0.35) { put('blob', x, 2.7 * s, z, 2.5 * s, 2.3 * s, 2.5 * s, c, x); put('blob', x + 0.7 * s, 2.1 * s, z + 0.3, 1.5 * s, 1.4 * s, 1.5 * s, mix(c, 0, 0.08), z) } else { put('cone', x, 1.1 * s, z, 2.3 * s, 2.4 * s, 2.3 * s, c); put('cone', x, 2.4 * s, z, 1.7 * s, 2 * s, 1.7 * s, mix(c, 0xffffff, 0.08)) } }
    const lamp = (x: number, z: number) => { k.put('cyl', x, 0.2, z, 0.14, 3.4, 0.14, 0x2b4a52); k.put('box', x, 3.5, z, 0.42, 0.5, 0.42, 0xffe9a8); k.put('pyr', x, 4, z, 0.6, 0.3, 0.6, 0x2b4a52) }
    for (const s of ss) {
      this.road(s)
      const [wall, , roof] = STREETS[s.tint % STREETS.length], label = s.dir ? s.dir.split('/').slice(-2).join('/') : this.name
      // street name: big on the road for the view from above, and on a sign across the entrance
      const x = (BLVD / 2 + 4.4) * s.side
      O.scale.setScalar(1)
      const size = 3.4, w = L.width(label) * size, room = P.streetLen(s) - BLVD / 2 - 3, k2 = Math.min(1, room / w)
      O.position.set((BLVD / 2 + 3 + (w * k2) / 2) * s.side, 0.31, s.z + 0.2); O.quaternion.copy(FLAT); O.updateMatrix()
      L.write(label, O.matrix, size * k2, 0xfffaf0)
      for (const dz of [-1, 1]) k.put('cyl', x, 0.2, s.z + dz * 4.6, 0.24, 6.3, 0.24, wall)
      k.put('box', x, 5.4, s.z, 0.22, 1.15, 9.6, wall); k.put('box', x, 6.55, s.z, 0.34, 0.14, 9.9, roof)
      for (const f of [-1, 1]) { O.position.set(x + f * 0.13, 5.98, s.z); O.rotation.set(0, (f * Math.PI) / 2, 0); O.updateMatrix(); L.write(label, O.matrix, 0.82, LETTER, 9) }
      // lamps stand in the gaps between houses, never in front of a wall
      s.list.forEach((f, i) => { const l = this.plan.lots.get(f); if (i % 3 !== 2) lamp(l!.x + (l!.w / 2 + 0.55) * s.side, l!.z + 0.4 * l!.dir) })
      for (const r of [0, 1]) tree((s.ends[r] + 2.4) * s.side, s.z + (r ? 1 : -1) * (STREET / 2 + 2), 1.3 + hash(s.dir + r) * 0.6)
    }
    for (let z = 6; z > far + 6; z -= PITCH / 2) for (const x of [-1, 1]) if (!ss.some((s) => s.side === x && Math.abs(s.z - z) < 8)) tree(x * (BLVD / 2 - 0.4), z, 1 + 0.4 * hash(z + 'b' + x))
    // the square: repo name in blocks, benches, a ring of trees
    this.monument(24)
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2; if (Math.sin(a) < -0.72) continue; tree(Math.cos(a) * 18.4, 24 + Math.sin(a) * 18.4, 1.25 + 0.5 * hash('q' + i)) }
    for (const x of [-11, 11]) { k.put('box', x, 0.65, 15, 2.6, 0.14, 0.7, 0xd9553f, 0.5 * Math.sign(-x)); k.put('box', x, 0.2, 15, 1.9, 0.45, 0.4, 0x2b4a52, 0.5 * Math.sign(-x)) }
    // paint shop: where agents turn up
    PAINT.slice(1).forEach((c, i) => { const x = -8.5 + (i % 4) * 0.95 + (i > 3 ? 0.45 : 0), y = 0.24 + (i > 3 ? 0.8 : 0); k.put('cyl', x, y, 28, 0.85, 0.75, 0.85, 0xe9eef0); k.put('cyl', x, y + 0.68, 28, 0.72, 0.1, 0.72, c) })
  }
  // everything that is not town is woods, with clearings
  woods() {
    const k = this.kit, c = this.centre, R = this.radius, ss = this.plan.streets; let n = 0
    const most = Math.min(900, R * R * 0.0092)
    for (let i = 0; i < most * 7 && n < most; i++) {
      const x = c.x + (hash('wx' + i) * 2 - 1) * R, z = c.z + (hash('wz' + i) * 2 - 1) * R
      if (!this.inside(x * 1.04 - c.x * 0.04, z * 1.04 - c.z * 0.04) || (Math.abs(x) < BLVD / 2 + 5 && z < 14) || Math.hypot(x, z - 24) < 25) continue
      if (ss.some((s) => Math.sign(x) === s.side && Math.abs(z - s.z) < STREET / 2 + DEPTH + 3 && Math.abs(x) < P.streetLen(s) + 14)) continue
      if (Math.sin(x * 0.055 + 1) + Math.cos(z * 0.07) < -0.35) continue
      const t: Plant = { x, z, parts: [] }; this.trees.push(t); const put = (...a: Parameters<Kit['put']>) => t.parts.push(k.put(...a))
      n++; const s = 1.5 + hash('ws' + i) * 1.5, col = mix(LEAVES[Math.floor(hash('wc' + i) * 3.25)], LAND.grass, 0.15), y = 0
      if (hash('wk' + i) > 0.4) put('blob', x, 1.55 * s, z, 2.6 * s, 2.7 * s, 2.6 * s, col, i)
      else put('cone', x, 0.5 * s, z, 2.3 * s, 4.2 * s, 2.3 * s, col, i)
      put('cyl', x, y, z, 0.3 * s, 0.9 * s, 0.3 * s, LAND.trunk)
    }
  }
  monument(z: number) {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), R = 15, text = this.name
    g!.font = `${R}px "Bowlby One", Impact, sans-serif`
    const w = (c.width = Math.ceil(g!.measureText(text).width) + 2), h = (c.height = R + 6)
    g!.font = `${R}px "Bowlby One", Impact, sans-serif`; g!.fillText(text, 1, R)
    const px = g!.getImageData(0, 0, w, h).data, s = Math.min(0.42, 26 / w), on = (x: number, y: number) => px[(y * w + x) * 4 + 3] > 110
    let base = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) base = Math.max(base, y)
    this.stone_w = (w * s) / 2 + 1.7
    this.kit.put('box', 0, 0.2, z, w * s + 2.4, 0.7, 3, 0xfff3da)
    for (let x = 0; x < w; x++) for (let y = 0; y < h; ) { // one box per vertical run
      if (!on(x, y)) { y++; continue }
      const a = y; while (y < h && on(x, y)) y++
      this.kit.put('box', (x - w / 2 + 0.5) * s, 0.9 + (base - y + 1) * s, z, s * 1.01, (y - a) * s, 1.3, 0xd9553f)
    }
  }
  // island outline: smooth hull around everything, wobbled a little
  ground() {
    this.land?.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.land?.removeFromParent()
    const pts: [x: number, z: number][] = [[-22, 46], [22, 46], [0, 50], [-12, this.far - 6], [12, this.far - 6]]
    for (const s of this.plan.streets) for (const dz of [-1, 1]) pts.push([(P.streetLen(s) + 7) * s.side, s.z + dz * 13])
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length, N = 96
    const sup = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return Math.max(...pts.map((p) => (p[0] - cx) * Math.cos(a) + (p[1] - cz) * Math.sin(a))) })
    const soft = sup.map((_, i) => { let v = 0; for (let k = -5; k <= 5; k++) v += sup[(i + k + N) % N]; return Math.max(v / 11, sup[i] * 0.985) })
    const ring = (grow: number, wob: number) => soft.map((r, i) => { const a = (i / N) * Math.PI * 2, d = (soft[(i + 1) % N] - soft[(i + N - 1) % N]) / ((4 * Math.PI) / N), R = r + grow + wob * (Math.sin(a * 5 + 1) + Math.sin(a * 11) * 0.6 + Math.sin(a * 23 + 2) * 0.35); return new THREE.Vector2(cx + R * Math.cos(a) - d * Math.sin(a), -(cz + R * Math.sin(a) + d * Math.cos(a))) })
    const g = (this.land = new THREE.Group())
    const layer = (grow: number, wob: number, y: number, h: number, top: number, side: number) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(ring(grow, wob)), { depth: h, bevelEnabled: true, bevelSize: 1.2, bevelThickness: 0.5, bevelSegments: 1 }).rotateX(-Math.PI / 2), [new THREE.MeshLambertMaterial({ color: top }), new THREE.MeshLambertMaterial({ color: side, flatShading: true })]); m.position.y = y - h - 0.5; m.receiveShadow = true; g.add(m) }
    layer(4, 1.6, 0.06, 5, LAND.grass, LAND.cliff)
    layer(13, 3, -2.6, 3, LAND.sand, LAND.sand)
    this.foam = [18, 24].map((e, i) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(ring(e, 3.4 + i))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: i ? 0x63c3c2 : LAND.foam, transparent: true, opacity: i ? 0.75 : 0.9 })); m.position.set(0, -3.6 - i * 0.12, 0); m.renderOrder = -i; g.add(m); return m })
    const sea = new THREE.Mesh(new THREE.CircleGeometry(3900, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: LAND.sea })); sea.position.y = -4; g.add(sea)
    this.scene.add(g)
    this.hull = soft; this.centre = V(cx, 0, cz); this.radius = Math.max(...soft)
    const F: [near: number, far: number] = [this.radius * 1.7, Math.max(1500, this.radius * 8)]; this.fog.fogAt.value.set(...F); (this.scene.fog as THREE.Fog).near = F[0]; (this.scene.fog as THREE.Fog).far = F[1]
    const s = this.sun, r = this.radius + 14, c = s.shadow.camera
    s.target.position.copy(this.centre); s.position.copy(this.centre).add(V(-0.52, 0.72, 0.5).normalize().multiplyScalar(r + 160))
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 10, far: r * 2 + 320 }); c.updateProjectionMatrix(); s.target.updateMatrixWorld()
    this.sunDirty = true
  }
  inside(x: number, z: number) { const N = this.hull.length; return this.hull.every((r, i) => (x - this.centre.x) * Math.cos((i / N) * Math.PI * 2) + (z - this.centre.z) * Math.sin((i / N) * Math.PI * 2) < r + 3) }
  // nearest wall along a ray: { house, d, row }
  hit(o: THREE.Vector3, d: THREE.Vector3, far = 60, walls = false): Hit | null {
    let best: Hit | null = null
    for (const h of this.town.values()) {
      const x0 = h.x - h.lot.w / 2, x1 = h.x + h.lot.w / 2, z0 = Math.min(h.z, h.z - h.dir * DEPTH), z1 = Math.max(h.z, h.z - h.dir * DEPTH)
      let a = 0, b = best ? best.d : far
      for (const [p, v, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, 0, h.grown], [o.z, d.z, z0, z1]] as const) { const i = 1 / (v || 1e-9), s = (lo - p) * i, e = (hi - p) * i; a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e)) }
      if (a > b || a <= 0) continue
      best = { house: h, d: a, front: Math.abs(o.z + d.z * a - h.z) < 0.05, x: (o.x + d.x * a - h.x) * h.dir, y: o.y + d.y * a }
    }
    if (walls || !best?.front) return best
    for (let p = 0; p < best.house.slots.length; p++) { const q = P.page(best.house.rows.length, best.house.cols, p); if (Math.abs(best.x - q.x) < PW / 2 + 0.2 && best.y < q.top && best.y > q.top - q.rows * LH) best.row = Math.min(best.house.rows.length - 1, p * ROWS + Math.floor((q.top - best.y) / LH)) }
    return best
  }
  update(dt: number, now: number) {
    this.pages.uniforms.now.value = now
    for (const h of this.town.values()) h.update(dt)
    for (const h of this.leaving) h.update(dt)
    this.cloud.rotation.y = now * 0.0025
    if (this.foam) { this.foam[0].scale.setScalar(1 + 0.004 * Math.sin(now * 0.7)); this.foam[0].position.x = this.centre.x * -0.004 * Math.sin(now * 0.7) }
    this.sunWait = (this.sunWait ?? 0) - dt
    if (this.sunDirty && this.sunWait <= 0) { this.renderer.shadowMap.needsUpdate = true; this.sunDirty = false; this.sunWait = 0.12 }
    this.pages.flush()
  }
}
