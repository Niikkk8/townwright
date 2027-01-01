// The floor, the folders and the files. A file is a slab whose front is its code.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { blocks, title } from './blocks.ts'
import { COLS, HEAD, LINE, PPU, WIDE, WIN, heightOf, sharp } from './screens.ts'
import { BAR, draft, facade, fronts, plan, shell, sign, twoLines } from './tower.ts'
import { STYLE, dim, run, seg } from './ink.ts'
import { facts } from './facts.ts'
import { folders } from './folders.ts'
import type { Letters } from './letters.ts'
import type { Fill } from './fill.ts'
import type { Ink } from './ink.ts'
import type { Brushed, Paper } from './paper.ts'
import type { Links } from './links.ts'
import type { Building, District, Flat, Floor, Lettering, Page, Plot, Shelf, Spot, Tell, Tower } from './types.ts'

export const ACCENTS = LOOK.accents
const GAP = 1.5, STREET = 7, PAD = 1.8, SHARP = 14, FRESH = 14, FAR = 96, NEAR = 200, OUT = 1.9
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.indexOf('/')) : '')

const box = new THREE.BoxGeometry(1, 1, 1)
const front = new THREE.PlaneGeometry(1, 1)
const STEPS = (() => { const t = new THREE.DataTexture(new Uint8Array([140, 140, 140, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1); t.needsUpdate = true; return t })()
const SOLID = LOOK.toon ? new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: STEPS, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: LOOK.rough, metalness: LOOK.metal })
const TRIM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
const clock = { value: 0 }
const EDGE = new THREE.LineBasicMaterial({ color: LOOK.edges ?? '#000000', toneMapped: false })
const LIGHTS = new THREE.ShaderMaterial({
  uniforms: { t: clock }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute float seed; uniform float t; varying vec3 c; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); float on = step(.45, fract(seed * 7.31 + floor(t * (.12 + seed * .3) + seed * 9.) * .37)); c = mix(vec3(1., .78, .42), vec3(.5, .8, 1.), step(.7, fract(seed * 3.7))) * on; gl_PointSize = clamp(170. / -m.z, 1.5, 7.); gl_Position = projectionMatrix * m; }',
  fragmentShader: 'varying vec3 c; void main(){ if (c.r + c.g + c.b < .1) discard; gl_FragColor = vec4(c, .85); }',
})
const BACK = new THREE.MeshStandardMaterial({ color: LOOK.wall, roughness: LOOK.rough, metalness: LOOK.metal })

const flat = (map: THREE.Texture | null, extra?: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra })
const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
const texture = (c: HTMLCanvasElement, aniso: number) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t }

/** A name or a sheet on the screen, in pixels from its middle. */
interface Box2 { x: number; y: number; w: number; h: number }
/** What the drawing is made with. */
export interface Kit { ink: Ink; fill: Fill; letters: Letters; paper: Paper; links: Links; tell: Tell }

export class World {
  scene: THREE.Scene
  name: string
  renderer: THREE.WebGLRenderer
  aniso: number
  files: Map<string, Building>
  districts: Map<string, District>
  colours: Map<string, string>
  group: THREE.Group
  pool: Page[]
  now: number
  bounds: THREE.Box3
  imports: Map<string, Set<string>> | null
  laid!: boolean
  sinking?: Building[]
  cut?: Set<string>
  shelves!: Shelf[]
  watch!: { file: Building | null; at: THREE.Vector3 } | null
  typed?: (f: Building) => void
  typingNow?: (f: Building) => void
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, name: string) {
    this.scene = scene; this.name = name; this.aniso = renderer.capabilities.getMaxAnisotropy()
    this.files = new Map(); this.districts = new Map(); this.colours = new Map()
    this.group = new THREE.Group(); scene.add(this.group)
    this.renderer = renderer; this.pool = []; this.now = 0; this.bounds = new THREE.Box3()
    this.imports = null
  }
  accent(folder: string) {
    if (!this.colours.has(folder)) this.colours.set(folder, ACCENTS[this.colours.size % ACCENTS.length])
    return this.colours.get(folder)!
  }
  add(path: string, lines: string[], soon = false) {
    let f = this.files.get(path)
    if (f) return f
    const folder = folderOf(path), accent = this.accent(folder)
    f = { path, lines, soon, folder, accent, name: path.slice(path.lastIndexOf('/') + 1), top: 0, typing: null, marks: new Map(), gone: null, pos: null, dirty: true } as unknown as Building
    const node = new THREE.Group()
    const solid = new THREE.Mesh(new THREE.BufferGeometry(), SOLID), trim = new THREE.Mesh(new THREE.BufferGeometry(), TRIM), face = new THREE.Mesh(new THREE.BufferGeometry(), flat(null))
    const name = sign(f, accent, this.aniso), lights = new THREE.Points(new THREE.BufferGeometry(), LIGHTS), edges = new THREE.LineSegments(new THREE.BufferGeometry(), EDGE)
    solid.castShadow = solid.receiveShadow = trim.castShadow = !!LOOK.shadows; lights.visible = !!LOOK.windows
    const open = new THREE.Group(), screen = new THREE.Mesh(front, flat(null)), back = new THREE.Mesh(box, BACK), edge = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }))
    open.add(back, screen, edge); open.visible = false
    screen.userData.file = face.userData.file = solid.userData.file = f
    node.add(solid, trim, face, lights, edges, name, open)
    Object.assign(f, { node, solid, trim, face, lights, edges, sign: name, open, screen, back, edge, built: false, shown: null, out: 0, grow: 0.01 })
    this.group.add(node); this.files.set(path, f); this.laid = false
    return f
  }
  // cut the file into floors and put them up
  build(f: Building) {
    const list = blocks(f.path, f.lines), was = f.shown !== null && f.tower ? f.tower.floors[f.shown] : null
    f.tower = plan(f.lines, list); f.built = true;
    for (const q of f.tower.floors) { q.todo = f.lines.slice(q.from, q.to).some((l) => /\b(TODO|FIXME|HACK)\b/.test(l)); q.hot = !!f.heat?.has(q.name); q.tested = !!f.covered?.has(q.name) } f.shown = null; f.open.visible = false; f.faceDirty = true
    if (was) f.keep = was.from
    this.mould(f)
  }
  mould(f: Building) {
    const g = shell(f.tower, f.accent)
    for (const k of ['solid', 'trim', 'face', 'lights', 'edges'] as const) { f[k].geometry.dispose(); f[k].geometry = g[k] }
    const up = f.tower.floors.filter((q) => !q.hidden).reduce((m, q) => Math.max(m, q.y + q.h), 0.4)
    f.sign.position.set(0, up + 0.5, -0.4)
  }
  top(f: Building) { return f.tower?.top ?? 1 }
  floorOf(f: Building, line: number) { const i = f.tower.floors.findIndex((q) => line >= q.from && line < q.to); return i < 0 ? f.tower.floors.length - 1 : i }
  // slide one floor out to be read
  pull(f: Building, i: number | null) {
    if (f.shown === i) return
    if (f.shown !== null) f.tower.floors[f.shown].open = false
    f.shown = i; f.dirty = true; f.drawn = false
    if (i !== null) { const q = f.tower.floors[i]; q.open = true; f.top = Math.max(q.from, Math.min(f.top, Math.max(q.from, q.to - WIN))); if (f.top < q.from || f.top >= q.to) f.top = q.from; f.out = 0 }
    this.mould(f)
  }
  size(f: Building) { // of the floor that is out
    const q = f.tower.floors[f.shown!]!, rows = Math.max(4, Math.min(WIN, q.to - f.top)), h = heightOf(rows)
    return { q, rows, h, y: Math.max(h / 2 + 0.1, q.y + q.h / 2), z: OUT }
  }
  remove(path: string) {
    const f = this.files.get(path)
    if (!f) return
    this.release(f); this.pull(f, null); this.files.delete(path); f.leaving = 1; this.laid = false
    ;(this.sinking ??= []).push(f)
  }

  // folders on a grid, files in rows that all face the same way
  layout() {
    this.laid = true
    const block = folders([...this.files.keys()], (this.cut ??= new Set()))
    for (const f of this.files.values()) { const to = block.get(f.path)!; if (to !== f.folder) { f.folder = to; f.accent = this.accent(to); if (f.tower) this.mould(f) } }
    const by = new Map<string, Building[]>()
    for (const f of this.files.values()) (by.get(f.folder) ?? by.set(f.folder, []).get(f.folder)!).push(f)
    const list = [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([folder, files]) => {
      files.sort((a, b) => a.path.localeCompare(b.path))
      const across = Math.ceil(Math.sqrt(files.length * 0.8)), rows = Math.ceil(files.length / across)
      return { folder, files, across, w: across * (WIDE + GAP) - GAP + PAD * 2, d: (rows - 1) * STREET + PAD * 2 + 2.4 } as Plot
    })
    const lane = LOOK.draft ? 6.6 : 3 // room between rows of folders: in the drawing it holds their names and the trunk roads
    let width = Math.max(Math.sqrt(list.reduce((s, q) => s + (q.w + 3) * (q.d + lane), 0)) * (LOOK.draft ? 1.75 : 1.7), ...list.map((q) => q.w))
    let x = 0, z = 0, deep = 0, shelves: Plot[][] = [[]]
    const shelve = (width: number) => {
      x = z = deep = 0; shelves = [[]]
      for (const q of list) {
        if (x && x + q.w > width) { x = 0; z += deep + lane; deep = 0; shelves.push([]) }
        q.x = x; q.z = z; x += q.w + 3; deep = Math.max(deep, q.d); shelves.at(-1)!.push(q)
      }
    }
    shelve(width)
    if (LOOK.draft) { // the shape of sheet that shows the city largest on a wide screen
      let best: { w: number; need: number } | null = null
      for (let w = Math.max(8, ...list.map((q) => q.w)); w < width * 1.6; w += 4) { shelve(w); const across = Math.max(...shelves.map((s) => s.at(-1)!.x + s.at(-1)!.w)), need = Math.max((across + 20) / 1.62, (z + deep + 20) * 0.9 + 14); if (!best || need < best.need - 0.01) best = { need, w: across } }
      if (best) { width = best.w; shelve(width) }
    }
    const total = z + deep
    if (!list.length) { shelves = []; width = 30 } // an empty repo is an empty sheet
    this.shelves = shelves.map((s) => ({ street: s[0].z + Math.max(...s.map((q) => q.d)) - total / 2 + 5.3, gaps: [] }))
    shelves.forEach((s, k) => {
      const used = s.at(-1)!.x + s.at(-1)!.w
      for (const q of s) {
        q.x -= used / 2; q.z -= total / 2; if (LOOK.draft) q.z += this.shelves[k].street - 5.3 - q.z - q.d // their fronts in one line, along the street
        q.shelf = k; q.gate = q.x + q.w - 1.9
        if (!this.shelves[k].gaps.length) this.shelves[k].gaps.push(q.x - 1.5)
        this.shelves[k].gaps.push(q.x + q.w + 1.5)
        q.files.forEach((f, i) => {
          const to = new THREE.Vector3(q.x + PAD + WIDE / 2 + (i % q.across) * (WIDE + GAP), 0, q.z + PAD + Math.floor(i / q.across) * STREET)
          if (!f.pos) { f.pos = to.clone(); f.node.position.copy(to) } else f.pos.copy(to)
          f.cell = { d: q as District, row: Math.floor(i / q.across), last: Math.floor(i / q.across) === Math.ceil(q.files.length / q.across) - 1 }
        })
      }
    })
    this.bounds.set(new THREE.Vector3(-width / 2, 0, -total / 2), new THREE.Vector3(width / 2, 6, total / 2))
    for (const d of this.districts.values()) { this.group.remove(d.node); d.node.traverse((o) => { (o as Flat).geometry?.dispose(); (o as Flat).material?.map?.dispose(); (o as Flat).material?.dispose() }) }
    this.districts.clear()
    for (const q of list) this.district(q)
    this.imports = null
  }
  district(q: Plot) {
    const accent = this.accent(q.folder), node = new THREE.Group()
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).lerp(new THREE.Color(LOOK.slab[0]), LOOK.slab[1]), toneMapped: false, depthWrite: false }))
    slab.renderOrder = -2
    slab.position.set(q.x + q.w / 2, 0.004, q.z + q.d / 2)
    const [a, b, c, d] = [q.x, q.x + q.w, q.z, q.z + q.d]
    const rim = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[a, c], [b, c], [b, c], [b, d], [b, d], [a, d], [a, d], [a, c]].map(([x, z]) => new THREE.Vector3(x, 0.012, z))), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.65, toneMapped: false }))
    node.add(slab, rim)
    if (LOOK.plate) { // the district has thickness: a baseplate, an island, a platform
      const [tall, colour] = LOOK.plate, side = typeof colour === 'string' ? new THREE.Color(colour) : new THREE.Color(accent).multiplyScalar(colour)
      const base = new THREE.Mesh(new THREE.BoxGeometry(q.w, tall, q.d), new THREE.MeshStandardMaterial({ color: side, roughness: 0.8, metalness: LOOK.metal * 0.5 }))
      base.position.set(slab.position.x, -tall / 2 - 0.004, slab.position.z); base.receiveShadow = true
      node.add(base)
      if (LOOK.edges) node.add(new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), EDGE).translateX(base.position.x).translateY(base.position.y).translateZ(base.position.z))
    }; this.group.add(node)
    this.districts.set(q.folder, { node, ...q, accent })
  }

  // ---- what each building shows
  scrollTo(f: Building, line: number) { // pull out the floor holding this line, and keep the line inside its window
    if (!f.built) this.build(f)
    const i = this.floorOf(f, line)
    this.pull(f, i)
    const q = f.tower.floors[i]
    if (line < f.top + 2 || line > f.top + WIN - 6) this.scroll(f, line - Math.floor(WIN * 0.55) - f.top)
    f.top = Math.max(q.from, Math.min(f.top, Math.max(q.from, q.to - WIN)))
    f.until = this.now + 9
  }
  scroll(f: Building, by: number) {
    if (f.shown === null) return
    const q = f.tower.floors[f.shown], top = Math.max(q.from, Math.min(Math.max(q.from, q.to - WIN), Math.round(f.top + by)))
    if (top !== f.top) { f.top = top; f.dirty = true }
  }
  view(f: Building) {
    const t = f.typing, { q, rows } = this.size(f)
    return {
      title: `${title(q)}  in  ${f.name}`, note: `lines ${q.from + 1} to ${q.to}`, top: f.top, rows, gone: f.gone?.line,
      shown: (i: number) => (t ? t.shown(i) : 1e9),
      mark: (i: number) => { const at = f.marks.get(i); return at === undefined ? 0 : Math.max(0, Math.min(1, (FRESH - (this.now - at)) / 5)) },
      cursor: t?.line,
    }
  }
  // where a line is, in the world
  at(f: Building, line: number, col = 0) {
    const p = f.node.position
    if (f.shown !== null) {
      const s = this.size(f), r = Math.max(0, Math.min(s.rows - 1, line - f.top))
      return new THREE.Vector3(p.x - WIDE / 2 + 0.3 + Math.min(col, COLS) * ((WIDE - 0.4) / COLS), s.y + s.h / 2 - HEAD - (r + 0.5) * LINE, p.z + s.z + 0.03)
    }
    const q = f.tower?.floors[this.floorOf(f, line)]
    return new THREE.Vector3(p.x, q ? q.y + q.h - BAR / 2 : 1, p.z + 0.05)
  }

  release(f: Building) {
    if (!f.page) return
    f.page.file = null; f.page = null; f.face.material.map = f.far ?? null; f.face.material.needsUpdate = true; f.faceDirty = true
  }
  // only the line or two that just changed are painted and sent to the graphics card
  typeInto(f: Building) {
    const { rows } = this.size(f), now = Math.max(0, Math.min(rows - 1, f.typing!.line - f.top)), from = Math.max(0, Math.min(now, f.at_ ?? now))
    f.at_ = now
    sharp(f.sheet!, f, this.pen(f), this.view(f), [from, now])
    const lh = LINE * PPU, y = Math.floor(HEAD * PPU + from * lh), tall = Math.min(f.sheet!.height - y, Math.ceil((now - from + 1) * lh) + 1)
    if (tall <= 0) return
    const strip = canvas(f.sheet!.width, tall)
    strip.getContext('2d')!.drawImage(f.sheet!, 0, y, f.sheet!.width, tall, 0, 0, f.sheet!.width, tall)
    const t = texture(strip, 1)
    this.renderer.copyTextureToTexture(t, f.screen.material.map!, null, new THREE.Vector2(0, f.sheet!.height - y - tall))
    t.dispose()
  }
  pen(f: Building) { return f.accent } // the colour of the caret
  // the buildings that matter get their code painted on; the rest just their names
  assign(camera: THREE.Camera) {
    const near: [far: number, f: Building][] = []
    for (const f of this.files.values()) {
      const d = Math.hypot(f.node.position.x - camera.position.x, f.node.position.z - camera.position.z)
      if (d < 20 && camera.position.y < 16) near.push([d, f])
    }
    near.sort((a, b) => a[0] - b[0])
    const keep = new Set(near.slice(0, SHARP).map((n) => n[1]))
    for (const p of this.pool) if (p.file && !keep.has(p.file)) this.release(p.file)
    for (const f of keep) {
      if (f.page || !f.built) continue
      let p = this.pool.find((q) => !q.file)
      if (!p) { if (this.pool.length >= SHARP) break; this.pool.push((p = { file: null })) }
      p.file = f; f.page = p; f.faceDirty = true
    }
  }
  paintFace(f: Building) {
    const near = !!f.page, ppu = Math.min(near ? NEAR : FAR, 2048 / f.tower.top), c = canvas(f.tower.wide * ppu, f.tower.top * ppu)
    facade(c, f, f.tower, f.accent, ppu, near)
    const map = texture(c, this.aniso), old = near ? f.page!.map : f.far
    old?.dispose()
    if (near) f.page!.map = map; else f.far = map
    f.face.material.map = map; f.face.material.needsUpdate = true; f.faceDirty = false
  }

  blocks(f: Building, camera: THREE.Camera) {
    const to = this.watch
    if (!to || camera.position.y > 15 || f === to.file) return false
    const ax = camera.position.x, az = camera.position.z, bx = to.at.x, bz = to.at.z - 0.6
    const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((f.pos.x - ax) * dx + (f.pos.z - 1.2 - az) * dz) / (dx * dx + dz * dz || 1)))
    return u < 0.93 && Math.hypot(f.pos.x - ax - dx * u, f.pos.z - 1.2 - az - dz * u) < 4.6
  }
  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.now += dt; clock.value = this.now
    if (!this.laid) this.layout()
    for (const f of this.files.values()) if (!f.built && this.now > (f.rise ?? 0)) this.build(f)
    this.assign(camera)
    const ease = 1 - Math.exp(-dt * 6)
    let sketches = 6, pages = 1, faces = 1 // pictures painted in one frame
    for (const f of this.files.values()) {
      f.node.position.lerp(f.pos, ease)
      if (!f.built) continue
      f.grow += ((this.blocks(f, camera) ? 0.05 : 1) - f.grow) * ease
      f.sign.visible = f.grow > 0.5
      f.node.scale.y = f.grow
      // a new file goes up floor by floor as it is typed
      if (f.typing?.rising) {
        const line = f.typing.line, hidden = f.tower.floors.filter((q) => q.from > line).length
        if (hidden !== f.hiding) { f.hiding = hidden; for (const q of f.tower.floors) q.hidden = q.from > line; this.mould(f) }
      }
      if (f.typing && f.typing.step(dt)) {
        f.typing = null; f.dirty = f.faceDirty = true
        if (f.hiding) { f.hiding = 0; for (const q of f.tower.floors) q.hidden = false; this.mould(f) }
        this.typed?.(f)
      } else if (f.typing) { this.scrollTo(f, f.typing.line ?? 0); this.typingNow?.(f) }
      if (f.marks.size) { const newest = Math.max(...f.marks.values()); if (this.now - newest > FRESH) { f.marks.clear(); f.gone = null; f.dirty = true } else if (this.now - newest > FRESH - 5 && this.now - (f.faded ?? 0) > 0.25) { f.dirty = true; f.faded = this.now } }
      // the floor slides back once nobody is working on it or reading it
      if (f.shown !== null && !f.typing && !f.held && this.now > (f.until ?? 0)) this.pull(f, null)

      if (f.faceDirty) { if (f.page ? faces > 0 : sketches > 0) { this.paintFace(f); if (f.page) faces--; else sketches-- } }
      f.sign.quaternion.copy(camera.quaternion)
      const range = camera.position.distanceTo(f.node.position)
      f.sign.scale.setScalar(Math.max(0.55, Math.min(1.9, range / 26)))

      f.open.visible = f.shown !== null && f.drawn!
      if (f.shown === null) continue
      const s = this.size(f)
      f.out += (1 - f.out) * ease
      if (f.rows !== s.rows) { f.rows = s.rows; f.dirty = true; f.drawn = false }
      if (!f.sheet || f.sheet.height !== Math.round(s.h * PPU)) { f.sheet = canvas(WIDE * PPU, s.h * PPU); f.drawn = false; f.dirty = true }
      f.open.position.set(0, s.y, s.z * f.out)
      f.screen.scale.set(WIDE, s.h, 1); f.screen.position.z = 0.02
      f.back.scale.set(WIDE + 0.1, s.h + 0.1, 0.2); f.back.position.z = -0.1
      f.edge.scale.set(WIDE + 0.1, 0.05, 0.24); f.edge.position.set(0, s.h / 2 + 0.05, -0.1)
      if (f.dirty && pages > 0) {
        sharp(f.sheet, f, f.accent, this.view(f))
        f.screen.material.map?.dispose(); f.screen.material.map = texture(f.sheet, this.aniso); f.screen.material.needsUpdate = true
        f.dirty = false; pages--; f.drawn = true; f.at_ = f.typing ? f.typing.line - f.top : null
      } else if (f.typing && f.drawn) this.typeInto(f)
    }
    for (const f of this.sinking ?? []) { f.leaving! -= dt; f.node.position.y -= dt * 6; if (f.leaving! <= 0) this.group.remove(f.node) }
    if (this.sinking) this.sinking = this.sinking.filter((f) => f.leaving! > 0)
  }
}

// The same city as a drawing: no mesh for a building, only its rows in the three batches (ink, fill, letters) and a slot that places it.
const ROLL = 0.09, CLOSE = 44 // from further away than this no fine line can be seen, so none is kept
const plane = (LOOK.draft && new THREE.PlaneGeometry(1, 1, 1, 40)) as THREE.PlaneGeometry, tube = (LOOK.draft && new THREE.CylinderGeometry(ROLL * 1.15, ROLL * 1.15, 1, 20, 1).rotateZ(Math.PI / 2)) as THREE.CylinderGeometry
if (tube) { const n = tube.attributes.normal, c = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const k = Math.abs(n.getX(i)) > 0.5 ? 0.62 : 0.72 + 0.28 * Math.max(0, n.getY(i) * 0.7 + n.getZ(i) * 0.7); c.set([k, k * 0.985, k * 0.94], i * 3) } tube.setAttribute('color', new THREE.BufferAttribute(c, 3)) }
const ease = (u: number) => 1 - (1 - Math.max(0, Math.min(1, u))) ** 3
export class Drawing extends World {
  links!: Links
  paper!: Paper
  note: number
  ink!: Ink
  noted: Building | null
  noteAt: number
  sheet: Brushed | null
  passed: number
  hover: Building | null
  dated!: boolean
  fill!: Fill
  letters!: Letters
  paperDue!: boolean
  noteMode!: string
  noteOf?: Tower
  noteKeys?: string[]
  total!: { value: number; at: Spot } | null
  told!: string | null
  tell?: Tell
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, name: string, kit: Kit) {
    super(scene, renderer, name)
    Object.assign(this, kit); this.links.slot = this.paper.front; this.note = this.ink.slot(); this.noted = null; this.noteAt = 0; this.sheet = null; this.passed = 0; this.hover = null
  }
  add(path: string, lines: string[], soon = false) {
    const had = this.files.get(path)
    if (had) return had
    const folder = folderOf(path), f = { path, lines, soon, folder, accent: this.accent(folder), name: path.slice(path.lastIndexOf('/') + 1), top: 0, typing: null, marks: new Map(), gone: null, pos: null, dirty: true, node: new THREE.Group(), open: new THREE.Group(), built: false, shown: null, out: 0, grow: 1, roll: 0, plot: 0, draw: null, dated: this.dated, fresh: this.now > 0, slot: this.ink.slot() } as unknown as Building
    f.node.add(f.open); f.open.visible = false; this.group.add(f.node); this.files.set(path, f); this.laid = false
    return f
  }
  pen(f: Building) { return f.by?.colour ? INKED(f.by.colour) : LOOK.navy } // the agent's colour, dark enough for paper
  // the unrolling sheet, made when a floor of this file is first opened
  unpack(f: Building) {
    if (f.screen) return
    f.rolled = { roll: { value: 0 }, tall: { value: 1 } }
    const paper = flat(null, { side: THREE.DoubleSide })
    paper.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, f.rolled)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float roll, tall;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { float s = 1. - uv.y; if (s > roll) { float a = min((s - roll) * tall / ${ROLL}, 5.5); transformed.y = .5 - roll - sin(a) * ${ROLL} / tall; transformed.z = ${ROLL} * (1. - cos(a)); } }`)
    }
    f.screen = new THREE.Mesh(plane, paper); f.screen.userData.file = f
    f.back = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#cfc5ac', toneMapped: false }))
    f.tube = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: LOOK.cotton, vertexColors: true, toneMapped: false }))
    f.shade = new THREE.Mesh(front, new THREE.MeshBasicMaterial({ color: '#04122a', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })); f.shade.renderOrder = 5
    f.open.add(f.shade, f.back, f.screen, f.tube)
  }
  build(f: Building) {
    f.kept = f.shown !== null && f.roll >= 1 // an edit to a floor that is already open does not roll it up first
    super.build(f)
    f.rolling = false
  }
  mould(f: Building) {
    if (!f.tower) return
    f.dated = this.dated
    const near = !!f.page?.map && !(f.fresh && f.typing) && !f.wreck, d = draft(f, { near }), away = f.slot ? null : f.node.position // out of slots: drawn straight on to the sheet
    if (away) { const k = (p: Spot) => [p[0] + away.x, p[1], p[2] + away.z]; for (const s of d.segs) { s.a = k(s.a); s.b = k(s.b) } for (const b of d.boxes) { b.x += away.x; b.z += away.z } for (const n of d.names) n.at = k(n.at) }
    this.ink.set(f, f.slot, d.segs.filter((s) => !(s.far! <= CLOSE))); this.ink.set(f.path + ' fine', f.slot, f.close ? d.segs.filter((s) => s.far! <= CLOSE) : []); this.fill.set(f, f.slot, d.boxes)
    // floor names go into one text, so a building is one key
    f.keys ??= new Set()
    const keep = new Set<string>()
    if (f.close) d.names.forEach((n, i) => { const k = f.path + '\n' + i; let t = n.text; if (n.room) { while (t.length > 3 && this.letters.width(t, n.size) > n.room) t = t.slice(0, -2) + '…' } keep.add(k); this.letters.put(k, f.slot, t, n) })
    for (const k of f.keys) if (!keep.has(k)) this.letters.drop(k)
    f.keys = keep
    this.letter(f, away)
    if (near) { f.face.geometry.dispose(); f.face.geometry = fronts(f.tower) }
    if (f.face) f.face.visible = near && !!f.face.material.map
  }
  // the file's name on its roof
  letter(f: Building, away: THREE.Vector3 | null = f.slot ? null : f.node.position) {
    const top = f.tower.floors.reduce((m, q) => Math.max(m, q.open ? 0 : q.y + q.h), 0.4), text = twoLines(f.name), rows = text.split('\n').length, wide = this.letters.width(text.split('\n').sort((a, b) => b.length - a.length)[0])
    const size = Math.min(1.3, 5.1 / wide), dot = f.name.lastIndexOf('.'), flatText = [...text], colours: string[] = []
    let n = 0; flatText.forEach((c, i) => { if (c !== '\n') { colours[i] = dot > 0 && n >= dot ? LOOK.line2 : LOOK.line; n++ } })
    f.label = { size, wide: wide * size, rows, top }
    this.letters.put('name ' + f.path, f.slot, text, { at: [(away?.x ?? 0), top + 0.1, (away?.z ?? 0) - 0.15], size, mode: 'roof', align: 'center', colours, weight: 1, minPx: 9, order: [0.86, 1], shift: [0, (rows - 1) * 1.12 + 0.18], drop: (rows - 1) * 0.56 + 0.5 })
  }
  pull(f: Building, i: number | null) {
    if (f.shown === i) return
    const was = f.shown, had = f.roll
    super.pull(f, i)
    f.rolling = false
    if (i === null) { this.ink.drop(f.path + ' lines'); f.roll = 0; f.open.visible = false } else { this.unpack(f); f.roll = f.kept ? 1 : was === null ? 0 : f.typing ? Math.max(had, 0.999) : 0.35; f.lines_ = null }
    f.kept = false
  }
  release(f: Building) {
    if (!f.page) return
    f.page.file = null; f.page.map?.dispose(); f.page.map = null; f.page = null; if (f.face) f.face.material.map = null; this.mould(f)
  }
  remove(path: string) {
    const f = this.files.get(path)
    if (!f) return
    super.remove(path)
    if (this.noted === f) this.measure(null)
  }
  clean(f: Building) { this.ink.drop(f); this.ink.drop(f.path + ' fine'); this.ink.drop(f.path + ' lines'); this.fill.drop(f); for (const k of f.keys ?? []) this.letters.drop(k); this.letters.drop('name ' + f.path); this.ink.free(f.slot); this.group.remove(f.node); f.screen?.material.map?.dispose() }
  district(q: Plot) { this.districts.set(q.folder, { node: new THREE.Group(), ...q, accent: this.accent(q.folder) }) }
  layout() {
    super.layout()
    for (const f of this.files.values()) { if (f.cell) f.cell.d = this.districts.get(f.folder)!; if (!f.slot && f.tower) this.mould(f) }
    this.paperDue = true
  }
  // the order things were made in: 0 for the first files committed, 1 for the last
  history() {
    const days = [...new Set([...this.files.values()].map((f) => f.born).filter(Boolean) as number[])].sort((a, b) => a - b)
    this.dated = days.length > 0
    for (const f of this.files.values()) { f.fresh = false; f.dated = this.dated; f.late = f.born ? days.indexOf(f.born) / Math.max(1, days.length) : this.dated ? 1 : 0.3; f.jit = Math.abs(Math.sin(f.path.length * 12.9 + f.path.charCodeAt(0) * 7.7)) % 1 }
  }
  // how much of a building is on the paper. f.draw, when somebody sets it, wins
  drawn(f: Building, dt: number) {
    if (f.draw !== null) return f.draw
    if (f.fresh) {
      const t = f.typing, want = f.soon ? 0.16 : t ? 0.35 + 0.6 * (t.k / Math.max(1, t.order.length)) : 1
      f.plot += Math.max(-1, Math.min(1, (want - f.plot) * 4)) * dt * (want < 1 ? 0.45 : 1.2)
      return (f.plot = Math.min(1, want > 0.999 && f.plot > 0.985 ? 1 : f.plot))
    }
    const t = this.now
    if (t > 6) return 1
    const plan = Math.max(0, Math.min(1, (t - 0.5 - f.late * 1.1 - f.jit * 0.15) / 0.35)) * 0.15, u = Math.max(0, Math.min(1, (t - 1.35 - f.late * 1.35 - f.jit * 0.3) / 1.9))
    return plan + 0.85 * u * (1.35 - 0.35 * u)
  }
  // the dimension line and the notes beside one building. null: rub them out
  measure(f: Building | null) {
    const mode = f ? (f.shown === null ? 'whole' : 'open') : ''
    if (this.noted === f && this.noteMode === mode && this.noteOf === f?.tower) return
    this.noted = f; this.noteMode = mode; this.noteOf = f?.tower; this.noteAt = this.now
    for (const k of this.noteKeys ?? []) this.letters.drop(k)
    this.noteKeys = []; this.ink.drop('note')
    if (!f?.tower) return
    this.ink.move(this.note, f.pos); this.ink.state(this.note, { drawn: 0 })
    const { floors, top, wide } = f.tower, x = -wide / 2 - 0.12, o = { px: 1.2, colour: LOOK.line2 }, z = 0.05
    const segs = dim([x, 0, z], [x, top, z], [-0.42, 0, 0], floors.slice(0, -1).map((q) => (q.y - 0.045) / top), { ...o, from: 0, to: 0.6 })
    const put = (k: string, text: string, how: Lettering) => { this.noteKeys!.push('note ' + k); this.letters.put('note ' + k, this.note, text, how) }
    floors.forEach((q, i) => put('f' + i, String(q.to - q.from), { at: [x - 0.52, q.y + q.h / 2, z], size: 0.2, align: 'right', shift: [0, -0.35], vanish: 6, weight: 1, order: [0.3 + 0.4 * (q.y / top), 0.4 + 0.4 * (q.y / top)] }))
    this.total = mode === 'whole' ? { value: f.lines.length, at: [x - 0.42, top + 0.34, z] } : null
    if (mode === 'open') return this.ink.set('note', this.note, segs) // the sheet is out: nothing may crowd the code
    const said = facts(f, this.links, this).filter((q) => q.kind !== 'lines').sort((a, b) => b.weight - a.weight).slice(0, 4), px = wide / 2
    segs.push(...run([[px + 0.05, top, z], [px + 0.4, top + 0.55, z], [px + 0.6, top + 0.55, z]], { ...o, px: 1.4, colour: LOOK.line, from: 0.2, to: 0.7 }))
    put('facts', said.map((q) => q.text).join('\n'), { at: [px + 0.72, top + 0.55, z], size: 0.34, mode: 'face-eye', shift: [0, -0.35], minPx: 9.5, weight: 1, order: [0.5, 1] })
    this.ink.set('note', this.note, segs)
  }
  notes() {
    if (!this.noted?.tower) return
    const u = Math.min(1, (this.now - this.noteAt) / 0.7)
    this.ink.move(this.note, this.noted.node.position); this.ink.state(this.note, { drawn: u })
    if (!this.total) return
    const n = Math.round(this.total.value * ease(u * 1.1)), text = `${n.toLocaleString('en-US')} LINE${n === 1 ? '' : 'S'}`
    if (text !== this.told) { this.told = text; if (!this.noteKeys!.includes('note total')) this.noteKeys!.push('note total'); this.letters.put('note total', this.note, text, { at: this.total.at, size: 0.42, mode: 'face-eye', align: 'right', minPx: 10, weight: 1 }) }
    else if (!this.noteKeys!.includes('note total')) this.told = null
  }
  // names that would cover each other: the more important one stays
  tidy(eye: THREE.PerspectiveCamera, height: number) {
    const P = new THREE.Vector3(), taken: Box2[] = [], list: (Box2 & { f: Building; far: boolean; keep: boolean; rank: number })[] = []
    const looking = Math.max(0, Math.min(1, (this.letters.pitch - 0.3) / 0.2)), k = eye.projectionMatrix.elements[5] * height * 0.5
    for (const f of this.files.values()) {
      if (!f.label) continue
      P.set(f.node.position.x, f.label.top * f.grow + 0.1, f.node.position.z - 0.15).applyMatrix4(eye.matrixWorldInverse)
      if (P.z > -0.5) continue
      const px = k / -P.z, em = Math.max(f.label.size, 9 / 0.7 / px) * px, w = (f.label.wide / f.label.size) * em, h = f.label.rows * em * 1.1 * (looking ? 0.75 : 1)
      list.push({ f, far: -P.z > 45, keep: f === this.hover || !!f.touchedAt, x: P.x * px, y: P.y * px + h / 2, w: w * 1.04, h: h * 0.94, rank: (f === this.hover ? 1e6 : 0) + (f.touchedAt ? 1e5 + f.touchedAt : 0) + (this.links.users.get(f.path)?.size ?? 0) * 60 + Math.min(900, f.lines.length) * 0.05 + (f.named ? 25 : 0) })
    }
    list.sort((a, b) => b.rank - a.rank)
    const note = this.total && this.letters.texts.get('note facts')
    if (note?.n) { const { tower, node } = this.noted!; P.set(node.position.x + tower.wide / 2 + 0.72, tower.top + 0.55, node.position.z).applyMatrix4(eye.matrixWorldInverse); if (P.z < -0.5) { const px = k / -P.z, em = Math.min(20, Math.max(0.42 * px, 13.6)), w = (note.width / 0.42) * em, h = (note.height / 0.42) * em; taken.push({ x: P.x * px + w / 2, y: P.y * px - h / 2 + em, w, h }) } }
    for (const f of this.files.values()) { // an opened sheet is never written over, and has the name of its file on it
      if (f.shown === null) continue
      const s = this.size(f); P.set(f.node.position.x, s.y, f.node.position.z + s.z).applyMatrix4(eye.matrixWorldInverse)
      if (P.z < -0.5) taken.push({ x: P.x * (k / -P.z), y: P.y * (k / -P.z), w: (WIDE + 0.5) * (k / -P.z), h: (s.h + 0.4) * (k / -P.z) })
    }
    // from far off only the files that matter are named, a few to a folder: the rest say who they are on hover
    const each = new Map<string, number>()
    for (const q of list) {
      const n = each.get(q.f.folder) ?? 0, due = !q.far || q.keep || n < 3
      const free = due && q.f.shown === null && q.f.grow > 0.5 && taken.every((o) => Math.abs(o.x - q.x) > (o.w + q.w) / 2 || Math.abs(o.y - q.y) > (o.h + q.h) / 2) && !this.behind(q.f, eye.position)
      if (free) { taken.push(q); each.set(q.f.folder, n + 1) }
      q.f.named = free; this.letters.show('name ' + q.f.path, free)
    }
  }
  // is something taller between the name of f and the eye?
  behind(f: Building, eye: THREE.Vector3) {
    const y0 = f.label!.top * f.grow + 0.5
    for (const dx of [-1, 1]) {
      const x0 = f.node.position.x + dx * f.label!.wide * 0.48, z0 = f.node.position.z - 0.8, dX = eye.x - x0, dy = eye.y - y0, dz = eye.z - z0
      for (const g of this.files.values()) {
        if (g === f || !g.tower) continue
        const p = g.node.position, h = g.tower.top * g.grow, w = g.tower.wide / 2
        let a = 2.2 / Math.hypot(dX, dy, dz), b = Math.min(1, (h - y0) / dy)
        if (b <= a) continue
        const u = (p.x - w - x0) / dX, v = (p.x + w - x0) / dX, s = (p.z - 2.6 - z0) / dz, t = (p.z - z0) / dz
        a = Math.max(a, Math.min(u, v), Math.min(s, t)); b = Math.min(b, Math.max(u, v), Math.max(s, t))
        if (a < b) return true
      }
    }
    return false
  }
  assign(camera: THREE.PerspectiveCamera) {
    if (this.now < 5) return // while it is being drawn there is nothing to read yet
    super.assign(camera)
  }
  paintFace(f: Building) {
    const ppu = Math.min(NEAR, 2048 / f.tower.top), c = canvas(f.tower.wide * ppu, f.tower.top * ppu)
    facade(c, f, f.tower, f.accent, ppu, true)
    if (!f.face) { f.face = new THREE.Mesh(new THREE.BufferGeometry(), flat(null, { transparent: true, depthWrite: false })); f.face.userData.file = f; f.face.renderOrder = 4; f.node.add(f.face) }
    const first = !f.page!.map
    f.page!.map?.dispose(); f.page!.map = texture(c, this.aniso); f.face.material.map = f.page!.map; f.face.material.needsUpdate = true; f.faceDirty = false
    if (first) this.mould(f)
  }
  update(dt: number, camera: THREE.PerspectiveCamera, height = innerHeight) {
    this.now += dt
    if (!this.laid) this.layout()
    for (const f of this.files.values()) if (!f.built) this.build(f)
    this.links.update(this)
    if (this.paperDue) { this.paperDue = false; this.paper.layout(this) }
    this.assign(camera)
    const k = 1 - Math.exp(-dt * 6), t = this.now
    let pages = 1, faces = 1, turns = 10
    for (const f of this.files.values()) {
      f.node.position.lerp(f.pos, k)
      const close = camera.position.distanceTo(f.node.position) < CLOSE + (f.close ? 14 : 10)
      if (close !== !!f.close && turns-- > 0) { f.close = close; this.mould(f) }
      f.grow += ((this.blocks(f, camera) ? 0.05 : 1) - f.grow) * k
      if (f.grow > 0.999) f.grow = 1
      f.node.scale.y = f.grow
      const p = f.node.position
      if (f.slot) { this.ink.move(f.slot, { x: p.x, y: p.y, z: p.z, sy: f.grow * (1 - (f.wreck?.sink ?? 0)) }); this.ink.state(f.slot, { drawn: this.drawn(f, dt), boil: f.typing ? 1 : 0 }) }
      // the paper has to be open before anybody writes on it
      const waiting = f.shown !== null && f.roll < 1
      if (f.typing && !waiting && f.typing.step(dt)) { f.typing = null; f.dirty = f.faceDirty = true; if (f.fresh) this.mould(f); this.typed?.(f) } else if (f.typing) { this.scrollTo(f, f.typing.line ?? 0); if (!waiting) this.typingNow?.(f) }
      if (f.marks.size) { const newest = Math.max(...f.marks.values()); if (t - newest > FRESH) { f.marks.clear(); f.gone = null; f.dirty = true } else if (t - newest > FRESH - 5 && t - (f.faded ?? 0) > 0.25) { f.dirty = true; f.faded = t } }
      if (f.shown !== null) { const idle = !f.typing && !f.held && t > (f.until ?? 0); if (idle !== !!f.rolling) { f.rolling = idle; this.tell?.(idle ? 'close' : 'open', { f, floor: f.tower.floors[f.shown] }) } }
      if (f.faceDirty && f.page && faces > 0) { this.paintFace(f); faces-- }
      f.open.visible = f.shown !== null && !!f.drawn
      if (f.shown === null) continue
      const s = this.size(f)
      if (f.rows !== s.rows) { f.rows = s.rows; f.dirty = true; f.drawn = false }
      if (!f.sheet || f.sheet.height !== Math.round(s.h * PPU)) { f.sheet = canvas(WIDE * PPU, s.h * PPU); f.drawn = false; f.dirty = true }
      if (f.drawn) f.roll = f.rolling ? f.roll - dt / 0.35 : Math.min(1, f.roll + dt / 0.55)
      if (f.roll <= 0 && f.rolling) { this.pull(f, null); continue }
      const open = f.rolling ? Math.max(0, f.roll) ** 0.7 : ease(f.roll)
      f.out += ((f.rolling && f.roll < 0.3 ? 0.3 : 1) - f.out) * k
      this.spread(f, s, open)
      if (f.dirty && pages > 0) {
        sharp(f.sheet, f, this.pen(f), this.view(f))
        f.screen.material.map?.dispose(); f.screen.material.map = texture(f.sheet, this.aniso); f.screen.material.needsUpdate = true
        f.dirty = false; pages--; f.drawn = true; f.at_ = f.typing ? f.typing.line - f.top : null
      } else if (f.typing && f.drawn && !waiting) this.typeInto(f)
    }
    for (const f of this.sinking ?? []) { f.leaving! -= dt; if (f.slot) this.ink.state(f.slot, { drawn: Math.max(0, f.leaving!) }); if (f.leaving! <= 0) this.clean(f) } // rubbed out in the opposite order
    if (this.sinking) this.sinking = this.sinking.filter((f) => f.leaving! > 0)
    this.notes()
    if (t - this.passed > 0.25) { this.passed = t; this.tidy(camera, height) }
    this.paper.update(dt, this, camera, this.sheet ?? { brushed: Math.min(1, t / 1.15), front: Math.max(0, Math.min(1, (t - 0.45) / 2.6)), wall: Math.max(0, Math.min(1, (t - 2.1) / 2.8)) })
  }
  // where the opened sheet and its roll are, and the thin lines back to the floor it came from
  spread(f: Building, s: { q: Floor; rows: number; h: number; y: number; z: number }, open: number) {
    f.open.position.set(0, s.y / f.grow, s.z * f.out); f.open.scale.y = 1 / f.grow
    f.rolled.roll.value = open >= 0.999 ? 1 : open; f.rolled.tall.value = s.h
    f.screen.scale.set(WIDE, s.h, 1); f.screen.position.z = 0.02
    const h = Math.max(0.02, s.h * open)
    f.back.scale.set(WIDE + 0.06, h + 0.05, 0.05); f.back.position.set(0, (s.h - h) / 2, -0.02)
    f.shade.scale.set(WIDE + 0.2, h + 0.15, 1); f.shade.position.set(0.16, (s.h - h) / 2 - 0.16, -0.3)
    f.tube.visible = open < 0.985; f.tube.scale.set(WIDE + 0.2, 1, 1); f.tube.position.set(0, s.h / 2 - s.h * open, ROLL + 0.02)
    const sig = `${s.y.toFixed(2)} ${s.h.toFixed(2)} ${f.shown} ${f.out > 0.97}`
    if (sig !== f.lines_ && f.slot) {
      f.lines_ = sig
      const q = s.q, o = { px: 1.2, style: STYLE.hidden, colour: LOOK.line2 }, z = s.z
      this.ink.set(f.path + ' lines', f.slot, f.out > 0.97 ? [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => seg([(x * q.w) / 2, q.y + (y > 0 ? q.h : 0), 0.02], [(x * WIDE) / 2, Math.max(0.05, s.y + (y * s.h) / 2), z - 0.05], o)) : [])
    }
  }
  clear() { this.ink.clear(); this.fill.clear(); this.letters.clear(); for (const f of [...this.files.values(), ...(this.sinking ?? [])]) this.ink.free(f.slot); this.ink.free(this.note); this.scene.remove(this.group) }
}
// an agent's colour, dark enough to be read on paper
const INKED = (hex: string) => '#' + new THREE.Color(hex).multiplyScalar(0.42).getHexString()

// New lines appear a character at a time. The lines are already true; this only holds back how much is shown.
export class Typing {
  order: number[]
  lines: string[]
  k: number
  n: number
  rising: boolean
  speed: number
  index: Map<number, number>
  constructor(added: number[], lines: string[]) {
    this.order = added; this.lines = lines; this.k = 0; this.n = 0
    this.rising = false
    const total = added.reduce((s, i) => s + lines[i].length + 1, 0)
    this.speed = Math.max(55, total / 7) // characters a second: never more than about seven seconds for one edit
    this.index = new Map(added.map((i, k) => [i, k]))
  }
  get line() { return this.order[Math.min(this.k, this.order.length - 1)] }
  shown(i: number) { const k = this.index.get(i); return k === undefined || k < this.k ? 1e9 : k === this.k ? Math.floor(this.n) : 0 }
  step(dt: number) {
    this.n += dt * this.speed
    while (this.k < this.order.length && this.n >= Math.min(COLS, this.lines[this.order[this.k]].length) + 1) { this.n -= Math.min(COLS, this.lines[this.order[this.k]].length) + 1; this.k++ }
    return this.k >= this.order.length
  }
}
