// What lies on the table round the drawing: the tools it was drawn with, big enough to say how small the city is.
// Drawn things are lines; these are real, lit objects with shadows.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const picture = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
const mat = (color: string, roughness = 0.55, metalness = 0, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.9, ...more })
// a soft dark patch under a thing, thrown to the right and forward, away from the lamp
const patch = picture(128, 128, (g) => { g.filter = 'blur(13px)'; g.fillStyle = '#000'; g.fillRect(30, 30, 68, 68) })
const shade = (w: number, d: number, x = 0.35, z = 0.35) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.85, d * 1.85).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: patch, transparent: true, opacity: 0.42, depthWrite: false }))
  m.position.set(x, 0.03, z)
  return m
}

function rule(long: number) { // a boxwood scale rule with its divisions cut into it
  const face = picture(2048, 128, (g, w, h) => {
    g.fillStyle = '#b98f55'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(90,58,24,${0.05 + (i % 7) * 0.02})`; g.beginPath(); const y = (i * 37) % h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 5, w * 0.6, y - 5, w, y + 2); g.stroke() }
    g.fillStyle = '#2a1a0a'; g.font = '30px "Routed Gothic", sans-serif'; g.textAlign = 'center'
    for (let i = 0; i <= 200; i++) { const x = 24 + (i * (w - 48)) / 200, tall = i % 10 ? (i % 5 ? 16 : 26) : 38; g.fillRect(x, 0, 2.5, tall); g.fillRect(x, h - tall * 0.55, 2.5, tall * 0.55); if (!(i % 10)) g.fillText(String(i / 10), x, 74) }
  })
  const wood = mat('#a47c47', 0.45), top = mat('#ffffff', 0.4, 0, { map: face })
  const m = new THREE.Mesh(new THREE.BoxGeometry(long, 0.42, 2.1), [wood, wood, top, wood, wood, wood]); m.position.y = 0.23
  return new THREE.Group().add(shade(long, 2.1), m)
}

function square(a: number, b: number) { // an amber set square, 30 and 60, seen through
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(a, 0), new THREE.Vector2(0, b)])
  const k = 0.22, hole = new THREE.Path([new THREE.Vector2(a * k, b * k), new THREE.Vector2(a * k, b * (1 - 2 * k)), new THREE.Vector2(a * (1 - 2 * k), b * k)])
  s.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 2 }).rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(g, mat('#e0902a', 0.08, 0, { transparent: true, opacity: 0.55 })); m.position.y = 0.3; m.renderOrder = 6
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), new THREE.LineBasicMaterial({ color: '#ffd59a', transparent: true, opacity: 0.7 })); edge.position.y = 0.3; edge.renderOrder = 7
  return new THREE.Group().add(m, edge)
}

function pencil(paint: string, long: number) {
  const r = 0.42, along = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2), part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number) => { const p = new THREE.Mesh(along(geo), m); p.position.set(x, r, 0); return p }
  return new THREE.Group().add(shade(long, r * 2, 0.3, 0.5),
    part(new THREE.CylinderGeometry(r, r, long, 6), mat(paint, 0.3), 0),
    part(new THREE.CylinderGeometry(0.11, r, 1.5, 6), mat('#d8ab74', 0.7), long / 2 + 0.75),
    part(new THREE.ConeGeometry(0.11, 0.42, 8), mat('#2b2c30', 0.35, 0.5), long / 2 + 1.7),
    part(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.85, 20), mat('#c3c7ce', 0.25, 0.9), -long / 2 - 0.42),
    part(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.8, 20), mat('#b4655c', 0.8), -long / 2 - 1.2))
}

function mug() {
  const r = 2.5, h = 4.4, clay = mat('#d9d3c4', 0.25)
  const wall = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [r * 0.9, 0], [r, 0.3], [r, h], [r - 0.12, h + 0.12], [r - 0.26, h], [r - 0.26, 0.6], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 40), clay)
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(r - 0.25, 40).rotateX(-Math.PI / 2), mat('#2c170b', 0.08)); coffee.position.y = h - 0.55
  const ear = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.34, 12, 28, Math.PI), clay); ear.rotation.z = -Math.PI / 2; ear.position.set(r - 0.1, h / 2, 0)
  return new THREE.Group().add(shade(r * 2, r * 2, 0.9, 0.9), wall, coffee, ear)
}

function weight() { // a turned brass paperweight
  const g = new THREE.LatheGeometry([[0, 0], [1.3, 0], [1.42, 0.18], [1.42, 0.7], [1.1, 0.95], [0.45, 1.05], [0.34, 1.35], [0.58, 1.65], [0.42, 1.98], [0, 2.05]].map(([x, y]) => new THREE.Vector2(x, y)), 36)
  return new THREE.Group().add(shade(2.8, 2.8, 0.55, 0.55), new THREE.Mesh(g, mat('#b8893f', 0.28, 0.95)))
}

function rubber() {
  const a = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1, 1.5, 3, 0.18), mat('#b4655c', 0.85)); a.position.set(-0.75, 0.52, 0)
  const b = new THREE.Mesh(new RoundedBoxGeometry(1.6, 1.02, 1.52, 3, 0.18), mat('#3c5876', 0.85)); b.position.set(1.3, 0.52, 0)
  return new THREE.Group().add(shade(4.2, 1.5), a, b)
}

export class Desk {
  group: THREE.Group
  key: string
  constructor(scene: THREE.Scene) { this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.key = '' }
  layout({ x0, x1, z1 }: { x0: number; x1: number; z1: number }, back: number) {
    const key = [x0, x1, z1, back].map((v) => Math.round(v)).join()
    if (key === this.key) return
    this.key = key
    this.group.clear()
    const put = (o: THREE.Object3D, x: number, z: number, yaw = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = yaw; this.group.add(o); return o }
    const deep = z1 - back, wide = x1 - x0
    put(rule(Math.min(28, deep * 0.8)), x0 - 0.3, back + deep * 0.5, Math.PI / 2 + 0.07)
    put(square(9, 9 * 1.55), x1 - 3.6, back + deep * 0.56, 0.2)
    put(pencil('#c9a13f', 11), x0 + wide * 0.63, z1 - 1.6, 0.09)
    put(pencil('#8f4a44', 8), x0 + wide * 0.64, z1 + 0.6, -0.05)
    put(rubber(), x0 + wide * 0.77, z1 - 1.2, -0.3)
    put(mug(), x1 + 2.2, back + 3.5, 0.5)
    put(weight(), x0 + 1.6, back + 1.2)
    put(weight(), x1 - 1.6, back + 1.2)
    put(weight(), x0 + 1.8, z1 - 1.8)
    this.group.visible = true
  }
}
