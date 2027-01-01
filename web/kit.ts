// Low-poly parts, all made here. One instanced mesh per shape, so a whole town is a handful of draw calls.
import * as THREE from 'three'
import type { Part, Shapes } from './types.ts'
const shade = (g: THREE.BufferGeometry, lo = 0.8) => { // darker towards the ground: cheap ambient occlusion
  g = g.index ? g.toNonIndexed() : g
  g.computeVertexNormals()
  const p = g.attributes.position, c = new Float32Array(p.count * 3)
  let a = Infinity, b = -Infinity
  for (let i = 0; i < p.count; i++) { a = Math.min(a, p.getY(i)); b = Math.max(b, p.getY(i)) }
  for (let i = 0; i < p.count; i++) c.fill(lo + (1 - lo) * ((p.getY(i) - a) / (b - a || 1)), i * 3, i * 3 + 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}
const up = (g: THREE.BufferGeometry) => g.translate(0, 0.5, 0)
const prism = () => { const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5) }
const blob = (seed: number) => { const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 8 + p.getY(i) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } return g }
export const SHAPES: Record<'box' | 'slab' | 'prism' | 'cyl' | 'cone' | 'blob' | 'pyr', () => THREE.BufferGeometry> = {
  box: () => shade(up(new THREE.BoxGeometry(1, 1, 1)), 0.86), slab: () => shade(up(new THREE.BoxGeometry(1, 1, 1)), 1), prism: () => shade(prism(), 0.9),
  cyl: () => shade(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 8)), 0.86), cone: () => shade(up(new THREE.ConeGeometry(0.5, 1, 8)), 0.85), blob: () => shade(blob(1), 0.72), pyr: () => shade(up(new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4)), 0.9),
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color()
export class Kit {
  object: THREE.Group
  pool: Record<string, Shapes>
  constructor(material: THREE.Material, cap: Partial<Record<keyof typeof SHAPES, number>> = { box: 6000, slab: 1500, prism: 600, cyl: 3000, cone: 800, blob: 1600, pyr: 500 }) {
    this.object = new THREE.Group(); this.pool = {}
    for (const [k, n] of Object.entries(cap) as [keyof typeof SHAPES, number][]) {
      const m = new THREE.InstancedMesh(SHAPES[k](), material, n)
      m.count = 0; m.frustumCulled = false; m.castShadow = k !== 'slab'; m.receiveShadow = true
      m.setColorAt(0, C.set(0xffffff)); this.object.add(m); this.pool[k] = { m, n, used: 0, free: [] }
    }
  }
  // Returns a handle [shape, id]. Pass it back as `at` to move the same part.
  put(shape: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, colour: number | null, ry = 0, at: Part | null = null): Part {
    const p = this.pool[shape], id = at ? at[1] : p.free.pop() ?? p.used++
    if (id >= p.n) this.grow(p)
    p.m.setMatrixAt(id, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, ry), S.set(sx, sy, sz)))
    if (colour !== null) { p.m.setColorAt(id, C.set(colour)); p.m.instanceColor!.needsUpdate = true }
    p.m.count = Math.min(p.n, p.used); p.m.instanceMatrix.needsUpdate = true
    return at ?? [shape, id]
  }
  grow(p: Shapes) { // more parts than planned: twice the room, same mesh object swapped in place
    const old = p.m, m = new THREE.InstancedMesh(old.geometry, old.material, p.n * 2)
    m.setColorAt(0, C.set(0xffffff)); m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor!.array.set(old.instanceColor!.array)
    m.count = old.count; m.frustumCulled = false; m.castShadow = old.castShadow; m.receiveShadow = true
    this.object.add(m); old.removeFromParent(); old.dispose(); p.m = m; p.n *= 2
  }
  drop([shape, id]: Part) { const p = this.pool[shape]; p.m.setMatrixAt(id, M.makeScale(0, 0, 0)); p.m.instanceMatrix.needsUpdate = true; p.free.push(id) }
  reset() { for (const p of Object.values(this.pool)) { p.used = 0; p.free = []; p.m.count = 0 } }
}
// Houses: plain boxes, but the shader cuts windows into every side except the painted front.
export function houseMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vLN; varying float vSeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * sc; vLN = normal; vSeed = fract(instanceMatrix[3].x * .137 + instanceMatrix[3].z * .291);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; varying vec3 vLN; varying float vSeed;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float px = length(fwidth(vL));
      if (abs(vLN.y) < .5 && vLN.z < .5) {
        vec2 w = vec2(abs(vLN.x) > .5 ? vL.z : vL.x, vL.y - 1.1), g = vec2(1.7, 2.45);
        vec2 id = floor(w / g + vec2(.5, 0.)), q = (fract(w / g + vec2(.5, 0.)) - .5) * g;
        float r = hh(id + vSeed * 31.);
        if (r > .22 && w.y > 0.) {
          vec2 a = abs(q - vec2(0., .1));
          float frame = max(a.x - .46, a.y - .72), hole = max(a.x - .36, a.y - .62), sh = step(.46, a.x) * step(a.x, .74) * step(a.y, .66);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.52, .66, .74), (1. - smoothstep(0., px + .01, max(a.x - .72, a.y - .66))) * step(.46, a.x) * step(.5, vSeed));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.96, .92, .84), 1. - smoothstep(0., px + .01, frame));
          vec3 glass = mix(vec3(.10, .24, .33), vec3(.28, .52, .62), clamp(q.y * .6 + .5, 0., 1.));
          if (r > .9) glass = vec3(.98, .72, .34);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, (1. - smoothstep(0., px + .01, hole)) * step(.025, abs(q.x) + px));
        }
      }`)
  }
  return m
}
