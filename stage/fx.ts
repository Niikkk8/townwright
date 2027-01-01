// The moments: bursts, rings, beams, blocks that assemble a new file, and orbs that carry news between things.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import type { Floor } from './types.ts'

export const dot = (() => {
  let t: THREE.CanvasTexture | undefined
  return () => {
    if (t) return t
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, '#fff'); r.addColorStop(0.3, '#ffffffaa'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64)
    return (t = new THREE.CanvasTexture(c))
  }
})()
/** Whatever is on show has one material, which fades. */
type Painted = THREE.Object3D & { material: THREE.Material }
interface Live { object: THREE.Object3D; life: number; age: number; step: (u: number, dt: number) => void; end?: () => void }
const glow = (color: THREE.ColorRepresentation, extra?: THREE.PointsMaterialParameters & THREE.MeshBasicMaterialParameters & THREE.SpriteMaterialParameters) => ({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...extra })
const out = (u: number) => 1 - (1 - u) ** 3

export class Fx {
  scene: THREE.Scene
  live: Live[]
  constructor(scene: THREE.Scene) { this.scene = scene; this.live = [] }
  // anything that lasts: an object, how long, what it does on the way (u from 0 to 1), and what happens after
  add<T extends THREE.Object3D>(object: T, life: number, step: (u: number, dt: number) => void, end?: () => void) { this.scene.add(object); this.live.push({ object, life, age: 0, step, end }); return object }
  update(dt: number) {
    for (const e of [...this.live]) {
      e.age += dt
      const u = Math.min(1, e.age / e.life)
      e.step(u, dt)
      if (u >= 1) { this.drop(e); e.end?.() }
    }
  }
  drop(e: Live) {
    this.live.splice(this.live.indexOf(e), 1); this.scene.remove(e.object)
    e.object.traverse((o) => { if (!(o as THREE.Sprite).isSprite) (o as THREE.Mesh).geometry?.dispose(); (o as Painted).material?.dispose() })
  }
  clear() { for (const e of [...this.live]) this.drop(e) }

  burst(at: THREE.Vector3, color: string, n = 60, speed = 3.5) {
    const p = new Float32Array(n * 3), v: THREE.Vector3[] = []
    for (let i = 0; i < n; i++) { p.set([at.x, at.y, at.z], i * 3); v.push(new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.35 + Math.random() * 0.65))) }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), points = new THREE.Points(g, new THREE.PointsMaterial(glow(color, { map: dot(), size: 0.17 })))
    points.frustumCulled = false
    this.add(points, 1.1, (u, dt) => {
      v.forEach((q, i) => { q.multiplyScalar(Math.exp(-dt * 2.4)); q.y -= dt * 1.4; p[i * 3] += q.x * dt; p[i * 3 + 1] += q.y * dt; p[i * 3 + 2] += q.z * dt })
      g.attributes.position.needsUpdate = true; points.material.opacity = 1 - u * u
    })
  }
  ring(at: THREE.Vector3, color: string, radius = 3, life = 0.9) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(glow(color, { side: THREE.DoubleSide })))
    m.position.set(at.x, 0.06, at.z)
    this.add(m, life, (u) => { m.scale.setScalar(0.2 + out(u) * radius); m.material.opacity = (1 - u) * 0.9 })
  }
  beam(x: number, z: number, color: string, life = 1.6, width = 2) {
    const g = new THREE.CylinderGeometry(width, width, 30, 24, 1, true).translate(0, 15, 0)
    const a = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < g.attributes.position.count; i++) { const k = (1 - g.attributes.position.getY(i) / 30) ** 3; a.set([k, k, k], i * 3) }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(glow(color, { vertexColors: true, side: THREE.DoubleSide })))
    m.position.set(x, 0, z)
    this.add(m, life, (u) => { m.material.opacity = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.24; m.scale.set(1 - u * 0.6, 1, 1 - u * 0.6) })
  }
  // small blocks fly in from all around and become the face of a new file
  assemble(centre: THREE.Vector3, width: number, height: number, color: string) {
    const across = 22, up = 10, n = across * up, size = width / across
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(size * 0.82, (height / up) * 0.7, 0.05), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }), n)
    const parts = Array.from({ length: n }, (_, i) => ({
      to: new THREE.Vector3(centre.x - width / 2 + ((i % across) + 0.5) * size, 0.1 + (Math.floor(i / across) + 0.5) * (height / up), centre.z + 0.06),
      from: new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 5).add(centre),
      late: (Math.floor(i / across) / up) * 0.3 + Math.random() * 0.14,
    }))
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler()
    m.frustumCulled = false
    this.add(m, 2, (u) => {
      parts.forEach((q, i) => {
        const k = out(Math.min(1, Math.max(0, (u - q.late) / 0.45))), gone = Math.max(0, (u - 0.74) / 0.26)
        P.lerpVectors(q.from, q.to, k); Q.setFromEuler(E.set((1 - k) * 5, (1 - k) * 7, 0)); S.setScalar(u < q.late ? 0 : 1 - gone)
        m.setMatrixAt(i, M.compose(P, Q, S))
      })
      m.instanceMatrix.needsUpdate = true; m.material.opacity = 0.6 * (1 - Math.max(0, (u - 0.8) / 0.2))
    })
  }
  // an arc that draws itself from one thing to another and stays a while
  arc(from: THREE.Vector3, to: THREE.Vector3, color: string, grow = 1, stay = 3) {
    const mid = from.clone().lerp(to, 0.5); mid.y = Math.max(from.y, to.y) + Math.min(9, 2 + from.distanceTo(to) * 0.24)
    const curve = new THREE.QuadraticBezierCurve3(from.clone(), mid, to.clone())
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.07, 6), new THREE.MeshBasicMaterial(glow(color)))
    const head = new THREE.Sprite(new THREE.SpriteMaterial(glow(color, { map: dot() }))), group = new THREE.Group()
    group.add(m, head)
    const total = grow + stay, full = m.geometry.index!.count
    this.add(group, total, (u) => {
      const k = Math.min(1, (u * total) / grow)
      m.geometry.setDrawRange(0, Math.floor((full * k) / 36) * 36)
      curve.getPoint(k < 1 ? k : (u * total * 0.55) % 1, head.position); head.scale.setScalar(k < 1 ? 1.5 : 0.75)
      m.material.opacity = head.material.opacity = Math.min(1, (1 - u) * 4) * 0.9
    })
  }
  // loose things that fall, bounce once or twice and fade
  fall(object: THREE.Object3D, life: number, velocity: THREE.Vector3, spin: THREE.Vector3) {
    let vy = velocity.y
    this.add(object, life, (u, dt) => {
      vy -= dt * 9
      object.position.x += velocity.x * dt; object.position.z += velocity.z * dt; object.position.y += vy * dt
      if (object.position.y < 0.08) { object.position.y = 0.08; vy = -vy * 0.32; velocity.multiplyScalar(0.6); spin.multiplyScalar(0.5) }
      object.rotation.x += spin.x * dt; object.rotation.y += spin.y * dt; object.rotation.z += spin.z * dt
      const fade = Math.min(1, (1 - u) * 3)
      object.traverse((o) => { if ((o as Painted).material) (o as Painted).material.opacity = fade })
    })
  }
  // lines that were deleted, as the words they were
  shards(lines: string[], at: THREE.Vector3) {
    lines.slice(0, 14).forEach((text, i) => {
      const t = text.trim()
      if (!t) return
      const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 64 }), g = c.getContext('2d')!
      g.font = '600 40px "JetBrains Mono", monospace'
      const w = Math.min(1024, g.measureText(t).width + 24)
      c.width = w; g.font = '600 40px "JetBrains Mono", monospace'; g.fillStyle = '#4a1220ee'; g.fillRect(0, 0, w, 64); g.fillStyle = '#ffb3c0'; g.textBaseline = 'middle'; g.fillText(t, 12, 34, w - 24)
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
      const m = new THREE.Mesh(new THREE.PlaneGeometry((w / 64) * 0.17, 0.17), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }))
      m.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 1.2, -i * 0.11, 0.1 + Math.random() * 0.2))
      this.fall(m, 3.2 + Math.random(), new THREE.Vector3((Math.random() - 0.3) * 1.8, 0.6 + Math.random() * 1.6, 0.5 + Math.random() * 1.4), new THREE.Vector3().randomDirection().multiplyScalar(2.6))
    })
  }
  collapse(floors: Floor[], at: THREE.Vector3) {
    floors.forEach((q, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(q.w, q.h, q.d), new THREE.MeshStandardMaterial({ color: '#7a2f45', roughness: 0.6, transparent: true }))
      m.position.set(at.x, q.y + q.h / 2, at.z - q.d / 2)
      this.fall(m, 3 + i * 0.05, new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.3) * 3), new THREE.Vector3().randomDirection().multiplyScalar(1.6))
    })
    this.ring(at, '#fb7185', 7, 1.4)
  }
  // a light that flies an arc from one place to another, leaving a tail
  orb(from: THREE.Vector3, to: () => THREE.Vector3, color: string, life = 1.2, end?: () => void) {
    const n = 26, p = new Float32Array(n * 3), c = new Float32Array(n * 3), tint = new THREE.Color(color)
    const a = from.clone(), lift = Math.min(8, 1.5 + a.distanceTo(to()) * 0.22)
    for (let i = 0; i < n; i++) { const k = 1 - i / n; c.set([tint.r * k, tint.g * k, tint.b * k], i * 3); p.set([a.x, a.y, a.z], i * 3) }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('color', new THREE.BufferAttribute(c, 3))
    const points = new THREE.Points(g, new THREE.PointsMaterial(glow('#ffffff', { map: dot(), size: 0.42, vertexColors: true })))
    points.frustumCulled = false
    const at = new THREE.Vector3()
    this.add(points, life, (u) => {
      const b = to()
      for (let i = 0; i < n; i++) {
        const k = Math.max(0, u * 1.25 - i * 0.012), t = Math.min(1, k)
        at.lerpVectors(a, b, t).y += Math.sin(t * Math.PI) * lift
        p.set([at.x, at.y, at.z], i * 3)
      }
      g.attributes.position.needsUpdate = true
    }, end)
  }
}

// On the drawing nothing glows: what happens there is drawn or done with a tool (works.ts, dividers.ts). Only the timing is kept.
if (LOOK.draft) {
  for (const k of ['burst', 'ring', 'beam', 'assemble', 'arc', 'shards', 'collapse'] as const) Fx.prototype[k] = () => {}
  Fx.prototype.orb = function (this: Fx, from: THREE.Vector3, to: () => THREE.Vector3, color: string, life = 1.2, end?: () => void) { this.add(new THREE.Object3D(), life, () => {}, end) }
}
