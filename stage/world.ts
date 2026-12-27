// The floor, the folders and the files. A file is a slab whose front is its code.
import * as THREE from 'three'
import { COLS, HEAD, LINE, PPU, WIDE, WIN, heightOf, sharp, sketch } from './screens.ts'

export const ACCENTS = ['#2dd4a7', '#a78bfa', '#60a5fa', '#f472b6', '#fbbf24', '#a3e635', '#fb7185', '#38bdf8']
const DEEP = 0.34, GAP = 1.3, STREET = 6.2, PAD = 1.6, SHARP = 9, FRESH = 14
const folderOf = (p) => (p.includes('/') ? p.slice(0, p.indexOf('/')) : '')

const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const front = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
const BODY = new THREE.MeshStandardMaterial({ color: '#161e30', roughness: 0.55, metalness: 0.35 })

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
    f = { path, lines, soon, folder, accent, name: path.slice(path.lastIndexOf('/') + 1), top: 0, typing: null, marks: new Map(), gone: null, h: 0.01, pos: null, dirty: true, sketchDirty: true }
    const node = new THREE.Group()
    const body = new THREE.Mesh(box, BODY); body.position.z = -DEEP / 2 - 0.004
    const cap = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }))
    const plinth = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(0.45), toneMapped: false }))
    plinth.scale.set(WIDE + 0.3, 0.07, DEEP + 0.3); plinth.position.z = -DEEP / 2
    const screen = new THREE.Mesh(front, flat(null)); screen.userData.file = f
    const mirror = new THREE.Mesh(front, flat(null, { transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }))
    mirror.renderOrder = -1
    node.add(body, cap, plinth, screen, mirror)
    Object.assign(f, { node, body, cap, screen, mirror })
    this.group.add(node); this.files.set(path, f); this.laid = false
    return f
  }
  remove(path) {
    const f = this.files.get(path)
    if (!f) return
    this.release(f); this.files.delete(path); f.leaving = 1; this.laid = false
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
    this.bounds.set(new THREE.Vector3(-width / 2, 0, -total / 2), new THREE.Vector3(width / 2, heightOf(WIN), total / 2))
    for (const d of this.districts.values()) { this.group.remove(d.node); d.node.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose() }) }
    this.districts.clear()
    for (const q of list) this.district(q)
    this.imports = null
  }
  district(q) {
    const accent = this.accent(q.folder), node = new THREE.Group()
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).lerp(new THREE.Color('#0a0f1c'), 0.965), toneMapped: false, depthWrite: false }))
    slab.renderOrder = -2
    slab.position.set(q.x + q.w / 2, 0.004, q.z + q.d / 2)
    const [a, b, c, d] = [q.x, q.x + q.w, q.z, q.z + q.d]
    const rim = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[a, c], [b, c], [b, c], [b, d], [b, d], [a, d], [a, d], [a, c]].map(([x, z]) => new THREE.Vector3(x, 0.012, z))), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.65, toneMapped: false }))
    node.add(slab, rim); this.group.add(node)
    this.districts.set(q.folder, { node, ...q, accent })
  }

  // ---- what each panel shows
  rows(f) { return Math.max(8, Math.min(WIN, f.typing ? f.typing.visible() : f.lines.length)) }
  scrollTo(f, line) { // keep a line comfortably inside the window
    const rows = Math.min(WIN, Math.max(8, f.lines.length))
    if (line < f.top + 6 || line > f.top + rows - 10) this.scroll(f, line - Math.floor(rows * 0.55) - f.top)
  }
  scroll(f, by) {
    const top = Math.max(0, Math.min(Math.max(0, f.lines.length - WIN), Math.round(f.top + by)))
    if (top !== f.top) { f.top = top; f.dirty = f.sketchDirty = true }
  }
  view(f) {
    const t = f.typing
    return {
      top: f.top, rows: WIN, gone: f.gone?.line,
      shown: (i) => (t ? t.shown(i) : 1e9),
      mark: (i) => { const at = f.marks.get(i); return at === undefined ? 0 : Math.max(0, Math.min(1, (FRESH - (this.now - at)) / 5)) },
      cursor: t?.line,
    }
  }
  // where a line is, in the world
  at(f, line, col = 0) {
    const r = Math.max(0, Math.min(WIN - 1, line - f.top))
    return new THREE.Vector3(f.node.position.x - WIDE / 2 + 0.3 + Math.min(col, COLS) * ((WIDE - 0.4) / COLS), heightOf(this.rows(f)) - HEAD - (r + 0.5) * LINE + 0.07, f.node.position.z + 0.02)
  }

  // only the line or two that just changed are painted and sent to the graphics card
  typeInto(f) {
    const now = Math.max(0, Math.min(WIN - 1, f.typing.line - f.top)), from = Math.max(0, Math.min(now, f.at_ ?? now))
    f.at_ = now
    sharp(f.page.canvas, f, f.accent, this.view(f), [from, now])
    const lh = LINE * PPU, y = Math.floor(HEAD * PPU + from * lh), tall = Math.ceil((now - from + 1) * lh) + 1, page = f.page.canvas
    const strip = canvas(page.width, tall)
    strip.getContext('2d').drawImage(page, 0, y, page.width, tall, 0, 0, page.width, tall)
    const t = texture(strip, 1)
    this.renderer.copyTextureToTexture(t, f.page.texture, null, new THREE.Vector2(0, page.height - y - tall))
    t.dispose()
  }
  release(f) {
    if (!f.page) return
    f.page.file = null; f.page = null; f.screen.material.map = f.far ?? null; f.screen.material.needsUpdate = true; f.sketchDirty = true; f.cropped = null
  }
  // hand the sharp pictures to the panels that matter: the ones being written, then the nearest in view
  assign(camera, wanted) {
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const near = []
    for (const f of this.files.values()) {
      const c = f.node.position.clone().setY(2)
      const d = c.distanceTo(camera.position)
      if ((d < 24 && frustum.intersectsSphere(new THREE.Sphere(c, 3))) || wanted.has(f)) near.push([wanted.has(f) ? -1 : d, f])
    }
    near.sort((a, b) => a[0] - b[0])
    const keep = new Set(near.slice(0, SHARP).map((n) => n[1]))
    for (const p of this.pool) if (p.file && !keep.has(p.file)) this.release(p.file)
    for (const f of keep) {
      if (f.page) continue
      let p = this.pool.find((q) => !q.file)
      if (!p) { if (this.pool.length >= SHARP) break; const c = canvas(WIDE * PPU, heightOf(WIN) * PPU); this.pool.push((p = { canvas: c, texture: texture(c, this.aniso), file: null })) }
      p.file = f; f.page = p; f.dirty = true; f.cropped = null
    }
  }

  update(dt, camera, wanted) {
    this.now += dt
    if (!this.laid) this.layout()
    this.assign(camera, wanted)
    const ease = 1 - Math.exp(-dt * 6)
    let budget = 3, pages = 1 // sketches and full pages redrawn in one frame
    for (const f of this.files.values()) {
      if (f.typing && f.typing.step(dt)) { f.typing = null; f.dirty = f.sketchDirty = true; this.typed?.(f) }
      else if (f.typing) { this.scrollTo(f, f.typing.line ?? 0); this.typingNow?.(f) }
      if (f.marks.size) { const newest = Math.max(...f.marks.values()); if (this.now - newest > FRESH) { f.marks.clear(); f.gone = null; f.dirty = f.sketchDirty = true } else if (this.now - newest > FRESH - 5 && this.now - (f.faded ?? 0) > 0.25) { f.dirty = true; f.faded = this.now } }
      f.node.position.lerp(f.pos, ease)
      const rows = this.rows(f), h = heightOf(rows)
      if (this.now > (f.rise ?? 0)) f.h += (h - f.h) * ease
      f.screen.scale.set(WIDE, f.h, 1)
      f.body.scale.set(WIDE, Math.max(0.01, f.h - 0.01), DEEP)
      f.cap.scale.set(WIDE + 0.04, 0.04, DEEP + 0.04); f.cap.position.set(0, f.h, -DEEP / 2)
      // a panel shows the top of its picture, as much as it is tall
      const map = f.page ? f.page.texture : f.far
      if (map) {
        const full = heightOf(WIN), part = Math.min(1, f.h / full)
        map.repeat.set(1, part); map.offset.set(0, 1 - part)
      }
      if (f.page) {
        if (f.dirty && pages > 0) { sharp(f.page.canvas, f, f.accent, this.view(f)); f.page.texture.needsUpdate = true; f.dirty = false; pages--; f.drawn = true; f.at_ = f.typing ? f.typing.line - f.top : null }
        else if (f.typing && f.drawn) this.typeInto(f)
        if (f.drawn && f.screen.material.map !== f.page.texture) { f.screen.material.map = f.page.texture; f.screen.material.needsUpdate = true }
      } else {
        f.drawn = false
        if (f.sketchDirty && budget > 0) {
          if (!f.far) { f.farCanvas = canvas(384, heightOf(WIN) * 96); f.far = texture(f.farCanvas, this.aniso) }
          sketch(f.farCanvas, f, f.accent, this.view(f)); f.far.needsUpdate = true; f.sketchDirty = false; budget--
          if (f.screen.material.map !== f.far) { f.screen.material.map = f.far; f.screen.material.needsUpdate = true }
        }
      }
      f.screen.visible = !!f.screen.material.map
      f.mirror.visible = f.screen.visible; f.mirror.scale.set(WIDE, -f.h, 1); f.mirror.position.y = -0.02
      if (f.mirror.material.map !== f.screen.material.map) { f.mirror.material.map = f.screen.material.map; f.mirror.material.needsUpdate = true }
    }
    for (const f of this.sinking ?? []) { f.leaving -= dt; f.node.position.y -= dt * 6; if (f.leaving <= 0) this.group.remove(f.node) }
    if (this.sinking) this.sinking = this.sinking.filter((f) => f.leaving > 0)
  }
}

// New lines appear a character at a time. The lines are already true; this only holds back how much is shown.
export class Typing {
  constructor(added, lines) {
    this.order = added; this.lines = lines; this.k = 0; this.n = 0
    const total = added.reduce((s, i) => s + lines[i].length + 1, 0)
    this.speed = Math.max(55, total / 7) // characters a second: never more than about seven seconds for one edit
    this.index = new Map(added.map((i, k) => [i, k]))
  }
  get line() { return this.order[Math.min(this.k, this.order.length - 1)] }
  shown(i) { const k = this.index.get(i); return k === undefined || k < this.k ? 1e9 : k === this.k ? Math.floor(this.n) : 0 }
  visible() { const last = this.order.at(-1); return last >= this.lines.length - 1 ? this.line + 1 : this.lines.length } // a file growing at its end rises with the typing
  step(dt) {
    this.n += dt * this.speed
    while (this.k < this.order.length && this.n >= Math.min(COLS, this.lines[this.order[this.k]].length) + 1) { this.n -= Math.min(COLS, this.lines[this.order[this.k]].length) + 1; this.k++ }
    return this.k >= this.order.length
  }
}
