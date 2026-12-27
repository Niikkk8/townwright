// The floor, the folders and the files. A file is a slab whose front is its code.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { blocks, title } from './blocks.ts'
import { COLS, HEAD, LINE, PPU, WIDE, WIN, heightOf, sharp } from './screens.ts'
import { BAR, facade, plan, shell, sign } from './tower.ts'

export const ACCENTS = LOOK.accents
const GAP = 1.5, STREET = 7, PAD = 1.8, SHARP = 14, FRESH = 14, FAR = 96, NEAR = 200, OUT = 1.9
const folderOf = (p) => (p.includes('/') ? p.slice(0, p.indexOf('/')) : '')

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

const flat = (map, extra) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra })
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
const texture = (c, aniso) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t }

export class World {
  constructor(scene, renderer, name) {
    this.scene = scene; this.name = name; this.aniso = renderer.capabilities.getMaxAnisotropy()
    this.files = new Map(); this.districts = new Map(); this.colours = new Map()
    this.group = new THREE.Group(); scene.add(this.group)
    this.renderer = renderer; this.pool = []; this.now = 0; this.bounds = new THREE.Box3()
    this.imports = null
  }
  accent(folder) {
    if (!this.colours.has(folder)) this.colours.set(folder, ACCENTS[this.colours.size % ACCENTS.length])
    return this.colours.get(folder)
  }
  add(path, lines, soon = false) {
    let f = this.files.get(path)
    if (f) return f
    const folder = folderOf(path), accent = this.accent(folder)
    f = { path, lines, soon, folder, accent, name: path.slice(path.lastIndexOf('/') + 1), top: 0, typing: null, marks: new Map(), gone: null, pos: null, dirty: true }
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
  build(f) {
    const list = blocks(f.path, f.lines), was = f.shown !== null && f.tower ? f.tower.floors[f.shown] : null
    f.tower = plan(f.lines, list); f.built = true;
    for (const q of f.tower.floors) { q.todo = f.lines.slice(q.from, q.to).some((l) => /\b(TODO|FIXME|HACK)\b/.test(l)); q.hot = !!f.heat?.has(q.name); q.tested = !!f.covered?.has(q.name) } f.shown = null; f.open.visible = false; f.faceDirty = true
    if (was) f.keep = was.from
    this.mould(f)
  }
  mould(f) {
    const g = shell(f.tower, f.accent)
    for (const k of ['solid', 'trim', 'face', 'lights', 'edges']) { f[k].geometry.dispose(); f[k].geometry = g[k] }
    const up = f.tower.floors.filter((q) => !q.hidden).reduce((m, q) => Math.max(m, q.y + q.h), 0.4)
    f.sign.position.set(0, up + 0.5, -0.4)
  }
  top(f) { return f.tower?.top ?? 1 }
  floorOf(f, line) { const i = f.tower.floors.findIndex((q) => line >= q.from && line < q.to); return i < 0 ? f.tower.floors.length - 1 : i }
  // slide one floor out to be read
  pull(f, i) {
    if (f.shown === i) return
    if (f.shown !== null) f.tower.floors[f.shown].open = false
    f.shown = i; f.dirty = true; f.drawn = false
    if (i !== null) { const q = f.tower.floors[i]; q.open = true; f.top = Math.max(q.from, Math.min(f.top, Math.max(q.from, q.to - WIN))); if (f.top < q.from || f.top >= q.to) f.top = q.from; f.out = 0 }
    this.mould(f)
  }
  size(f) { // of the floor that is out
    const q = f.tower.floors[f.shown], rows = Math.max(4, Math.min(WIN, q.to - f.top)), h = heightOf(rows)
    return { q, rows, h, y: Math.max(h / 2 + 0.1, q.y + q.h / 2), z: OUT }
  }
  remove(path) {
    const f = this.files.get(path)
    if (!f) return
    this.release(f); this.pull(f, null); this.files.delete(path); f.leaving = 1; this.laid = false
    ;(this.sinking ??= []).push(f)
  }

  // folders on a grid, files in rows that all face the same way
  layout() {
    this.laid = true
    const by = new Map()
    for (const f of this.files.values()) (by.get(f.folder) ?? by.set(f.folder, []).get(f.folder)).push(f)
    const list = [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([folder, files]) => {
      files.sort((a, b) => a.path.localeCompare(b.path))
      const across = Math.ceil(Math.sqrt(files.length * 0.8)), rows = Math.ceil(files.length / across)
      return { folder, files, across, w: across * (WIDE + GAP) - GAP + PAD * 2, d: (rows - 1) * STREET + PAD * 2 + 2.4 }
    })
    const width = Math.max(Math.sqrt(list.reduce((s, q) => s + (q.w + 3) * (q.d + 3), 0)) * 1.7, ...list.map((q) => q.w))
    let x = 0, z = 0, deep = 0
    const shelves = [[]]
    for (const q of list) {
      if (x && x + q.w > width) { x = 0; z += deep + 3; deep = 0; shelves.push([]) }
      q.x = x; q.z = z; x += q.w + 3; deep = Math.max(deep, q.d); shelves.at(-1).push(q)
    }
    const total = z + deep
    for (const s of shelves) {
      const used = s.at(-1).x + s.at(-1).w
      for (const q of s) {
        q.x -= used / 2; q.z -= total / 2
        q.files.forEach((f, i) => {
          const to = new THREE.Vector3(q.x + PAD + WIDE / 2 + (i % q.across) * (WIDE + GAP), 0, q.z + PAD + Math.floor(i / q.across) * STREET)
          if (!f.pos) { f.pos = to.clone(); f.node.position.copy(to) } else f.pos.copy(to)
        })
      }
    }
    this.bounds.set(new THREE.Vector3(-width / 2, 0, -total / 2), new THREE.Vector3(width / 2, 6, total / 2))
    for (const d of this.districts.values()) { this.group.remove(d.node); d.node.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose() }) }
    this.districts.clear()
    for (const q of list) this.district(q)
    this.imports = null
  }
  district(q) {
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
  scrollTo(f, line) { // pull out the floor holding this line, and keep the line inside its window
    if (!f.built) this.build(f)
    const i = this.floorOf(f, line)
    this.pull(f, i)
    const q = f.tower.floors[i]
    if (line < f.top + 2 || line > f.top + WIN - 6) this.scroll(f, line - Math.floor(WIN * 0.55) - f.top)
    f.top = Math.max(q.from, Math.min(f.top, Math.max(q.from, q.to - WIN)))
    f.until = this.now + 9
  }
  scroll(f, by) {
    if (f.shown === null) return
    const q = f.tower.floors[f.shown], top = Math.max(q.from, Math.min(Math.max(q.from, q.to - WIN), Math.round(f.top + by)))
    if (top !== f.top) { f.top = top; f.dirty = true }
  }
  view(f) {
    const t = f.typing, { q, rows } = this.size(f)
    return {
      title: `${title(q)}  in  ${f.name}`, note: `lines ${q.from + 1} to ${q.to}`, top: f.top, rows, gone: f.gone?.line,
      shown: (i) => (t ? t.shown(i) : 1e9),
      mark: (i) => { const at = f.marks.get(i); return at === undefined ? 0 : Math.max(0, Math.min(1, (FRESH - (this.now - at)) / 5)) },
      cursor: t?.line,
    }
  }
  // where a line is, in the world
  at(f, line, col = 0) {
    const p = f.node.position
    if (f.shown !== null) {
      const s = this.size(f), r = Math.max(0, Math.min(s.rows - 1, line - f.top))
      return new THREE.Vector3(p.x - WIDE / 2 + 0.3 + Math.min(col, COLS) * ((WIDE - 0.4) / COLS), s.y + s.h / 2 - HEAD - (r + 0.5) * LINE, p.z + s.z + 0.03)
    }
    const q = f.tower?.floors[this.floorOf(f, line)]
    return new THREE.Vector3(p.x, q ? q.y + q.h - BAR / 2 : 1, p.z + 0.05)
  }

  release(f) {
    if (!f.page) return
    f.page.file = null; f.page = null; f.face.material.map = f.far ?? null; f.face.material.needsUpdate = true; f.faceDirty = true
  }
  // only the line or two that just changed are painted and sent to the graphics card
  typeInto(f) {
    const { rows } = this.size(f), now = Math.max(0, Math.min(rows - 1, f.typing.line - f.top)), from = Math.max(0, Math.min(now, f.at_ ?? now))
    f.at_ = now
    sharp(f.sheet, f, f.accent, this.view(f), [from, now])
    const lh = LINE * PPU, y = Math.floor(HEAD * PPU + from * lh), tall = Math.min(f.sheet.height - y, Math.ceil((now - from + 1) * lh) + 1)
    if (tall <= 0) return
    const strip = canvas(f.sheet.width, tall)
    strip.getContext('2d').drawImage(f.sheet, 0, y, f.sheet.width, tall, 0, 0, f.sheet.width, tall)
    const t = texture(strip, 1)
    this.renderer.copyTextureToTexture(t, f.screen.material.map, null, new THREE.Vector2(0, f.sheet.height - y - tall))
    t.dispose()
  }
  // the buildings that matter get their code painted on; the rest just their names
  assign(camera) {
    const near = []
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
  paintFace(f) {
    const near = !!f.page, ppu = Math.min(near ? NEAR : FAR, 2048 / f.tower.top), c = canvas(f.tower.wide * ppu, f.tower.top * ppu)
    facade(c, f, f.tower, f.accent, ppu, near)
    const map = texture(c, this.aniso), old = near ? f.page.map : f.far
    old?.dispose()
    if (near) f.page.map = map; else f.far = map
    f.face.material.map = map; f.face.material.needsUpdate = true; f.faceDirty = false
  }

  blocks(f, camera) {
    const to = this.watch
    if (!to || camera.position.y > 15 || f === to.file) return false
    const ax = camera.position.x, az = camera.position.z, bx = to.at.x, bz = to.at.z - 0.6
    const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((f.pos.x - ax) * dx + (f.pos.z - 1.2 - az) * dz) / (dx * dx + dz * dz || 1)))
    return u < 0.93 && Math.hypot(f.pos.x - ax - dx * u, f.pos.z - 1.2 - az - dz * u) < 4.6
  }
  update(dt, camera) {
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

      f.open.visible = f.shown !== null && f.drawn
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
    for (const f of this.sinking ?? []) { f.leaving -= dt; f.node.position.y -= dt * 6; if (f.leaving <= 0) this.group.remove(f.node) }
    if (this.sinking) this.sinking = this.sinking.filter((f) => f.leaving > 0)
  }
}

// New lines appear a character at a time. The lines are already true; this only holds back how much is shown.
export class Typing {
  constructor(added, lines) {
    this.order = added; this.lines = lines; this.k = 0; this.n = 0
    this.rising = false
    const total = added.reduce((s, i) => s + lines[i].length + 1, 0)
    this.speed = Math.max(55, total / 7) // characters a second: never more than about seven seconds for one edit
    this.index = new Map(added.map((i, k) => [i, k]))
  }
  get line() { return this.order[Math.min(this.k, this.order.length - 1)] }
  shown(i) { const k = this.index.get(i); return k === undefined || k < this.k ? 1e9 : k === this.k ? Math.floor(this.n) : 0 }
  step(dt) {
    this.n += dt * this.speed
    while (this.k < this.order.length && this.n >= Math.min(COLS, this.lines[this.order[this.k]].length) + 1) { this.n -= Math.min(COLS, this.lines[this.order[this.k]].length) + 1; this.k++ }
    return this.k >= this.order.length
  }
}
