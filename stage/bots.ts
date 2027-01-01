// The agents. Each is the robot from scripts/bot.py with its lights in its own colour.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import model from './bot.glb'
import { WIDE } from './screens.ts'
import type { World } from './world.ts'
import type { Building } from './types.ts'
import type { AgentState } from '../types/protocol.ts'

export const COLOURS = ['#34d399', '#fbbf24', '#60a5fa', '#f472b6', '#a78bfa', '#fb923c']
const SIZE = 0.78, SPARKS = 26

export async function loadBot() {
  const bytes = Uint8Array.from(atob(model), (c) => c.charCodeAt(0))
  return (await new GLTFLoader().parseAsync(bytes.buffer, '')).scene
}

let halo: THREE.CanvasTexture | undefined
const glowMap = () => {
  if (halo) return halo
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, '#ffffffcc'); r.addColorStop(0.35, '#ffffff44'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return (halo = new THREE.CanvasTexture(c))
}

export class Bot {
  rest: THREE.Vector3[]
  colour: string
  head: THREE.Object3D
  hands: THREE.Object3D[]
  scene: THREE.Scene
  parent: Bot | null
  born: number
  spin: number
  wait: number
  root: THREE.Object3D
  eyes: THREE.Object3D[]
  ring: THREE.Group
  edge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  thrust: THREE.Sprite
  sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>
  scan: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  tag: HTMLElement
  tether: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>
  bead: THREE.Sprite
  from: THREE.Vector3
  goal: THREE.Vector3
  u: number
  span: number
  state: AgentState
  file: Building | null
  t: number
  yaw: number
  leaving: number
  slot!: number
  age?: number
  ping?: number
  sweep?: (at: THREE.Vector3, colour: string) => void
  gone!: boolean
  constructor(source: THREE.Object3D, scene: THREE.Scene, colour: string, start: THREE.Vector3, parent: Bot | null = null) {
    this.colour = colour; this.parent = parent; this.born = 0; this.spin = 0; this.wait = parent ? 1.5 : 0
    this.root = source.clone(true); this.root.scale.setScalar(SIZE)
    const light = new THREE.MeshBasicMaterial({ color: colour, toneMapped: false })
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).name === 'glow') (o as THREE.Mesh).material = light })
    const part = (n: string) => this.root.getObjectByName(n)!
    this.eyes = this.root.getObjectsByProperty('isMesh', true).filter((o) => o.name.startsWith('eye'))
    this.head = part('head'); this.hands = [part('hand_l'), part('hand_r')]
    this.rest = this.hands.map((h) => h.position.clone())
    const additive = { map: glowMap(), color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }
    this.ring = new THREE.Group()
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.39, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colour, transparent: true, toneMapped: false }))
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...additive, opacity: 0.45 }))
    edge.position.y = 0.03; pool.position.y = 0.025; this.ring.add(edge, pool); this.edge = edge
    this.thrust = new THREE.Sprite(new THREE.SpriteMaterial({ ...additive, opacity: 0.8 })); this.thrust.scale.set(0.34, 0.34, 1)
    this.sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3)), new THREE.PointsMaterial({ color: colour, map: glowMap(), size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
    this.sparks.frustumCulled = false
    this.scan = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, 0.18), new THREE.MeshBasicMaterial({ ...additive, map: null, opacity: 0.16 }))
    this.tag = Object.assign(document.createElement('div'), { className: 'tag' })
    this.tag.style.setProperty('--c', colour)
    this.tag.append(document.createElement('b'), document.createElement('span'))
    document.getElementById('tags')!.append(this.tag)
    this.tether = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(33 * 3), 3)), new THREE.LineBasicMaterial({ ...additive, map: null, opacity: 0.55 }))
    this.bead = new THREE.Sprite(new THREE.SpriteMaterial({ ...additive })); this.bead.scale.set(0.3, 0.3, 1)
    this.tether.frustumCulled = false
    scene.add(this.root, this.ring, this.thrust, this.sparks, this.scan, this.tether, this.bead)
    this.scene = scene
    this.root.position.copy(start); if (!parent) this.root.position.y = 7
    this.from = this.root.position.clone(); this.goal = start.clone(); this.u = 1; this.span = 1
    this.state = 'think'; this.file = null; this.t = Math.random() * 9; this.yaw = 0; this.leaving = 0
  }
  go(to: THREE.Vector3) {
    const moved = to.distanceTo(this.goal)
    this.goal.copy(to)
    if (moved < 1.5) return // close enough to glide, or already on the way there
    this.from.copy(this.root.position); this.u = 0; this.span = Math.min(0.9, 0.3 + this.from.distanceTo(to) * 0.03)
  }
  // where to be: beside the line being worked on, past the right edge, so the code is never covered
  aim(world: World) {
    if (this.wait > 0) { const p = this.parent!.root.position; this.go(new THREE.Vector3(p.x - 1.5, p.y + 0.5, p.z + 0.5)); return }
    const f = this.file
    if (!f) { // nothing to do yet: a helper waits beside its sender, each on its own side
      if (this.parent) { const p = this.parent.goal, side = this.slot % 2 ? 1 : -1; this.go(new THREE.Vector3(p.x + side * (1.2 + Math.floor(this.slot / 2) * 0.9), p.y + 0.4, p.z + 0.5)) }
      return
    }
    const line = f.typing?.line ?? (this.state === 'read' ? f.top + 12 : f.top + 6)
    if (!f.built) return
    const p = world.at(f, line), busy = f.typing || this.state === 'write' || this.state === 'read'
    this.go(new THREE.Vector3(f.node.position.x + WIDE / 2 + 0.55, busy ? Math.max(0.2, p.y - 0.5) : 0.35, p.z + 0.35))
  }
  update(dt: number, world: World, camera: THREE.PerspectiveCamera) {
    this.t += dt; this.age = (this.age ?? 0) + dt
    // blinking, and narrowing to read
    const shut = this.t % 3.7 < 0.13 || (this.t % 11.3 > 0.3 && this.t % 11.3 < 0.42)
    for (const e of this.eyes) e.scale.y = shut ? 0.12 : this.state === 'read' ? 0.55 : this.state === 'done' ? 0.3 : 1
    // running a command: a sweep goes out from it, again and again
    if (this.state === 'run' && !this.leaving && (this.ping = (this.ping ?? 0) - dt) <= 0) { this.ping = 0.75; this.sweep?.(this.root.position, this.colour) }
    this.born = Math.min(1, this.born + dt * 1.6); this.wait -= dt
    let size = SIZE * (this.born < 1 ? Math.max(0.01, 1 + 2.7 * (this.born - 1) ** 3 + 1.7 * (this.born - 1) ** 2) : 1) * (this.parent ? 0.82 : 1)
    if (this.leaving && this.parent && !this.parent.gone) { // a helper goes back into whoever sent it
      this.leaving += dt
      const home = this.parent.root.position.clone(); home.y += 0.6
      this.root.position.lerp(home, 1 - Math.exp(-dt * 5)); size *= Math.max(0.05, 1 - this.leaving / 1.4)
    } else if (this.leaving) { this.leaving += dt; this.root.position.y += dt * (2 + this.leaving * 6) }
    else {
      this.aim(world)
      this.u = Math.min(1, this.u + dt / this.span)
      const e = this.u * this.u * (3 - 2 * this.u), hop = Math.sin(e * Math.PI) * Math.min(4.5, this.from.distanceTo(this.goal) * 0.22)
      if (this.u < 1) this.root.position.lerpVectors(this.from, this.goal, e).y += hop
      else this.root.position.lerp(this.goal, 1 - Math.exp(-dt * 8))
    }
    const moving = this.u < 1 && this.span > 0.3, writing = !!this.file?.typing && !moving
    this.root.position.y += Math.sin(this.t * 2.1) * 0.0022
    const to = moving ? Math.atan2(this.goal.x - this.from.x, this.goal.z - this.from.z) : writing || this.state === 'read' ? -0.85 : 0
    this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * (1 - Math.exp(-dt * 7))
    this.spin = Math.max(0, this.spin - dt)
    this.root.scale.setScalar(size)
    this.root.rotation.set(moving ? 0.22 : 0, this.yaw + (this.spin > 0 ? (1 - this.spin) ** 2 * Math.PI * 4 : 0), 0, 'YXZ')
    this.head.rotation.set(writing ? 0.05 + Math.sin(this.t * 3.3) * 0.04 : Math.sin(this.t * 0.7) * 0.05, writing ? Math.sin(this.t * 1.7) * 0.12 : Math.sin(this.t * 0.43) * 0.25, this.state === 'think' ? Math.sin(this.t * 0.9) * 0.09 : 0)
    // now and then, with nothing in hand, it looks at you
    if (camera && !writing && !moving && this.t % 9 < 3.5) { const d = camera.position.clone().sub(this.root.position); this.head.rotation.y = Math.max(-1.1, Math.min(1.1, Math.atan2(d.x, d.z) - this.yaw)) }
    this.hands.forEach((h, i) => {
      h.position.copy(this.rest[i])
      if (writing) { h.position.z += 0.16 + Math.sin(this.t * 19 + i * Math.PI) * 0.05; h.position.y += 0.07 + Math.abs(Math.sin(this.t * 19 + i * 1.9)) * 0.06 }
      else h.position.y += Math.sin(this.t * 2.1 + i * 1.6) * 0.018
    })
    // a wave on arriving, both arms up and a hop when it is done
    if (this.age > 0.5 && this.age < 2.4) { this.hands[1].position.y += 0.3; this.hands[1].position.x -= 0.06 + Math.sin(this.t * 14) * 0.09 }
    if (this.spin > 0) for (const h of this.hands) h.position.y += 0.34
    this.root.position.y += this.spin > 0 ? Math.abs(Math.sin(this.spin * Math.PI * 3)) * 0.02 : 0
    const p = this.root.position
    this.ring.position.set(p.x, 0, p.z); this.edge.scale.setScalar(1 + Math.sin(this.t * 3) * 0.04); this.edge.material.opacity = this.state === 'done' ? 0.35 : 1
    this.thrust.position.set(p.x, p.y + 0.05, p.z)

    const tied = !!this.parent && !this.parent.gone && !this.leaving
    this.tether.visible = this.bead.visible = tied
    if (tied) {
      const a = this.parent!.root.position, t = this.tether.geometry.attributes.position, lift = 1 + a.distanceTo(p) * 0.12
      for (let i = 0; i <= 32; i++) { const u = i / 32; t.setXYZ(i, a.x + (p.x - a.x) * u, a.y + 0.55 + (p.y - a.y) * u + Math.sin(u * Math.PI) * lift, a.z + (p.z - a.z) * u) }
      t.needsUpdate = true
      const k = Math.floor(((this.t * 0.7) % 1) * 32)
      this.bead.position.fromBufferAttribute(t, k)
    }
    this.sparks.visible = writing
    if (writing) {
      const f = this.file, line = f!.typing!.line, end = world.at(f!, line, Math.min(f!.typing!.shown(line), 80))
      const start = new THREE.Vector3(p.x - 0.2, p.y + 0.34, p.z), a = this.sparks.geometry.attributes.position
      for (let i = 0; i < SPARKS; i++) {
        const u = (i / SPARKS + this.t * 1.6) % 1
        a.setXYZ(i, start.x + (end.x - start.x) * u, start.y + (end.y - start.y) * u + Math.sin(u * Math.PI) * 0.1, start.z + (end.z - start.z) * u + Math.sin(u * Math.PI) * 0.25)
      }
      a.needsUpdate = true
    }
    this.scan.visible = this.state === 'read' && !!this.file && !moving
    if (this.scan.visible) { const f = this.file, top = world.top(f!); this.scan.position.set(f!.node.position.x, top - ((this.t * 0.55) % 1) * (top - 0.3), f!.node.position.z + 0.08) }
  }
  dispose() {
    for (const o of [this.root, this.ring, this.thrust, this.sparks, this.scan, this.tether, this.bead]) this.scene.remove(o)
    this.tag.remove()
  }
}
