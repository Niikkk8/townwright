// Painted lettering for signs, streets and doors. One draw call. Proportional display font.
import * as THREE from 'three'
import { hex } from './text.ts'
import type { Glyph } from './types.ts'
const S = 1024, PX = 84, LINE = 112
const VERT = `in vec4 iUv; in vec3 iInk; out vec2 vUv; flat out vec3 vInk; out float vD;
void main(){ vUv = vec2(mix(iUv.x, iUv.z, uv.x), mix(iUv.w, iUv.y, uv.y)); vInk = iInk; vec4 m = viewMatrix * instanceMatrix * vec4(position,1.); vD = -m.z; gl_Position = projectionMatrix * m; }`
const FRAG = `precision highp float; uniform sampler2D map; uniform vec3 fog; uniform vec2 fogAt; in vec2 vUv; flat in vec3 vInk; in float vD; out vec4 o;
void main(){ float a = texture(map, vUv).a; if (a < .02) discard; o = vec4(mix(vInk, fog, smoothstep(fogAt.x, fogAt.y, vD) * .8), a); }`
export class Letters {
  g: CanvasRenderingContext2D
  map: Map<string, Glyph>
  x: number
  y: number
  cap: number
  n: number
  free: number[]
  texture: THREE.CanvasTexture
  mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor(fog: { fog: { value: THREE.Vector3 }; fogAt: { value: THREE.Vector2 } }, cap = 120000) {
    const c = document.createElement('canvas'); c.width = c.height = S
    this.g = c.getContext('2d')!; this.g.font = `${PX}px "Bowlby One", Impact, sans-serif`; this.g.fillStyle = '#fff'
    this.map = new Map(); this.x = 4; this.y = 0; this.cap = cap; this.n = 0; this.free = []
    this.texture = new THREE.CanvasTexture(c); this.texture.flipY = false; this.texture.anisotropy = 8
    const geo = new THREE.PlaneGeometry(1, 1)
    geo.setAttribute('iUv', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4))
    geo.setAttribute('iInk', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3))
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { map: { value: this.texture }, fog: fog.fog, fogAt: fog.fogAt } }), cap)
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 2
  }
  reset() { this.n = 0; this.free = []; this.mesh.count = 0 }
  glyph(ch: string): Glyph {
    let k = this.map.get(ch)
    if (k) return k
    const w = this.g.measureText(ch).width
    if (this.x + w + 8 > S) { this.x = 4; this.y += LINE }
    if (this.y + LINE > S) return this.map.get('?') ?? { w: 0, uv: [0, 0, 0, 0] }
    this.g.fillText(ch, this.x + 2, this.y + 86)
    k = { w: w / PX, uv: [this.x / S, this.y / S, (this.x + w + 4) / S, (this.y + LINE) / S], full: (w + 4) / PX }
    this.x += w + 8; this.map.set(ch, k); this.texture.needsUpdate = true
    return k
  }
  width(t: string) { let w = 0; for (const c of t) w += this.glyph(c).w; return w }
  // m: matrix of the sign plane (x right, y up). size: cap height-ish in metres. Shrinks to fit max. Returns ids for move/remove.
  write(text: string, m: THREE.Matrix4, size: number, ink: number, max = 1e9, ids: number[] | null = null, align = 0) {
    const w = this.width(text), k = Math.min(size, max / w), q = new THREE.Matrix4(), out = ids ?? []
    let x = -w * k * (0.5 + align * 0.5), n = 0
    for (const ch of text) {
      const g = this.glyph(ch)
      if (g.w && ch !== ' ') {
        const id = out[n] ?? (this.free.pop() ?? this.n++)
        if (id >= this.cap) break
        out[n++] = id
        q.makeScale(g.full! * k, (LINE / PX) * k, 1).setPosition(x + (g.full! * k) / 2, 0, 0).premultiply(m)
        this.mesh.setMatrixAt(id, q); this.mesh.geometry.attributes.iUv!.setXYZW(id, ...g.uv); this.mesh.geometry.attributes.iInk.setXYZ(id, ...hex(ink))
      }
      x += g.w * k
    }
    this.mesh.count = Math.min(this.cap, this.n)
    this.mesh.instanceMatrix.needsUpdate = this.mesh.geometry.attributes.iUv.needsUpdate = this.mesh.geometry.attributes.iInk.needsUpdate = true
    return out
  }
  erase(ids: number[]) { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (const i of ids) { this.mesh.setMatrixAt(i, z); this.free.push(i) } this.mesh.instanceMatrix.needsUpdate = true }
}
