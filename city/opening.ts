// The first six seconds. The city comes up out of the ground in a ring that spreads from the middle, while the camera lifts off the river.
// Everything that uses three's own vertex code is scaled by one number, GROW, so walls, roofs, trees and shadows all rise together.
// GROW is how far the ring has got; 0 means there is no opening, and the shaders skip all of it.
import * as THREE from 'three'
import type { CityFile, Thing, View } from './types.ts'
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `if (GROW > 0.) { vec4 g_ = modelMatrix * mvPosition; float r_ = length(g_.xz);
#ifdef USE_INSTANCING
r_ = length((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz);
#endif
#ifdef ON_PLOT
if (mid > 0.) r_ = mid;
#endif

float k_ = clamp((GROW - r_) / (70. + GROW * .16), 0., 1.), q_ = k_ - 1.; if (g_.y > .05) g_.y *= max(.0, 1. + 2.1 * q_ * q_ * q_ + 1.1 * q_ * q_); mvPosition = viewMatrix * g_; } else mvPosition = modelViewMatrix * mvPosition;`)
THREE.ShaderChunk.common = 'uniform float GROW;\n' + THREE.ShaderChunk.common
THREE.ShaderChunk.clipping_planes_pars_vertex = '#define ON_PLOT\nattribute float mid;\n' + THREE.ShaderChunk.clipping_planes_pars_vertex
const LONG = 6, clamp = (v: number) => Math.min(1, Math.max(0, v)), soft = (u: number) => u * u * u * (u * (u * 6 - 15) + 10)

// A building goes up in one piece, so everything standing on a plot carries the distance of that plot from the middle (mid).
// What has none (trees, lamps, the far city) goes by where it stands itself.
interface Plot {
  x0: number
  x1: number
  z0: number
  z1: number
  cx: number
  cz: number
  r: number // from the middle
}
function middles(scene: THREE.Scene, lots: CityFile[]) {
  const C = 16, grid = new Map<string, Plot[]>(), M = 1.6, done = new Map<unknown, THREE.BufferAttribute>(), uses = new Map<THREE.BufferGeometry, number>(), put: THREE.BufferGeometry[] = [], v = new THREE.Vector3(), m = new THREE.Matrix4()
  for (const f of lots) { const l = f.lot, e = { x0: l.x - M, x1: l.x + l.w + M, z0: l.z - M, z1: l.z + l.d + M, cx: l.x + l.w / 2, cz: l.z + l.d / 2, r: Math.max(0.01, Math.hypot(l.x + l.w / 2, l.z + l.d / 2)) }; for (let x = Math.floor(e.x0 / C); x <= Math.floor(e.x1 / C); x++) for (let z = Math.floor(e.z0 / C); z <= Math.floor(e.z1 / C); z++) { const k = x + ',' + z; grid.has(k) ? grid.get(k)!.push(e) : grid.set(k, [e]) } }
  const at = (x: number, z: number) => { let best = 0, far = 1e9; for (const e of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? []) if (x > e.x0 && x < e.x1 && z > e.z0 && z < e.z1) { const d = Math.max(e.x0 - x, x - e.x1, e.z0 - z, z - e.z1); if (d < far) { far = d; best = e.r } } return best }
  scene.updateMatrixWorld(); scene.traverse((o: Thing) => { if (o.isMesh) uses.set(o.geometry!, (uses.get(o.geometry!) ?? 0) + 1) })
  scene.traverse((o: Thing) => {
    if (!o.isMesh || !o.geometry!.attributes.position || (uses.get(o.geometry!)! > 1)) return; const g = o.geometry, p = g!.attributes.position
    if (o.isInstancedMesh) { const a = new Float32Array(o.instanceMatrix!.count); for (let i = 0; i < a.length; i++) { o.getMatrixAt!(i, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); a[i] = at(v.x, v.z) } g!.setAttribute('mid', new THREE.InstancedBufferAttribute(a, 1)) }
    else {
      // by triangle, from just behind its face: two buildings that touch share the line between them
      let a = done.get(p); if (!a) done.set(p, (a = new THREE.BufferAttribute(new Float32Array(p.count), 1))); const ix = g!.index?.array, n = ix?.length ?? p.count, A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3()
      for (let i = 0; i + 2 < n; i += 3) { const x = ix ? ix[i] : i, y = ix ? ix[i + 1] : i + 1, z = ix ? ix[i + 2] : i + 2; A.fromBufferAttribute(p, x).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(p, y).applyMatrix4(o.matrixWorld); D.fromBufferAttribute(p, z).applyMatrix4(o.matrixWorld); N.subVectors(B, A).cross(E.subVectors(D, A)).normalize().multiplyScalar(0.4); a.array[x] = a.array[y] = a.array[z] = at((A.x + B.x + D.x) / 3 - N.x, (A.z + B.z + D.z) / 3 - N.z) }
      g!.setAttribute('mid', a)
    }
    put.push(g!)
  })
  return () => put.forEach((g) => g.deleteAttribute('mid'))
}

export function opening({ R, scene, lots, home, wide, deep, steer, done }: { R: THREE.WebGLRenderer; scene: THREE.Scene; lots: CityFile[]; home: { p: THREE.Vector3; look: THREE.Vector3 }; wide: number; deep: number; steer: { place(v: View): void }; done: () => void }) {
  const gl = R.getContext(), spots = new Map<WebGLProgram, WebGLUniformLocation | null>(), signs: THREE.Object3D[] = [], V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); let t = 0, on = true, tick = 0; performance.mark('rise0'); const clear = middles(scene, lots); performance.mark('rise1')
  scene.traverse((o: Thing) => { if (o.isSprite && o.visible) signs.push(o) }); signs.forEach((o) => (o.visible = false))
  const grow = (v: number) => { for (const { program } of R.info.programs as unknown as { program: WebGLProgram }[]) { if (!spots.has(program)) spots.set(program, gl.getUniformLocation(program, 'GROW')); const at = spots.get(program); if (at) { gl.useProgram(program); gl.uniform1f(at, v) } } R.resetState() }
  // round the front of the city, low over the water, up to the usual view
  const c = V(0, 0, 0), a0 = Math.atan2(wide * 0.62, deep + 150), a1 = Math.atan2(home.p.x, home.p.z), r0 = Math.hypot(wide * 0.62, deep + 96), r1 = Math.hypot(home.p.x, home.p.z), look = V(0, 0, 0)
  const finish = () => { if (!on) return; on = false; grow(0); clear(); signs.forEach((o) => (o.visible = true)); R.shadowMap.needsUpdate = true; done() }
  return {
    get on() { return on }, finish, stop: (say?: () => void) => { on = false; grow(0); clear(); signs.forEach((o) => (o.visible = true)); R.shadowMap.needsUpdate = true; say?.() },
    step(dt: number) {
      if (!on) return; t += dt; const u = clamp(t / LONG), m = soft(u), a = a0 + (a1 - a0) * m, r = r0 + (r1 - r0) * m
      c.set(Math.sin(a) * r, 9 + (home.p.y - 9) * m ** 1.35, Math.cos(a) * r); look.set(home.look.x * m, 26 + (home.look.y - 26) * m, home.look.z * m); steer.place({ p: c, look })
      grow(1 + 1500 * clamp((t - 0.35) / 4.4) ** 2.1)
      if (tick++ % 2 === 0) R.shadowMap.needsUpdate = true
      if (u >= 1) finish()
    },
  }
}
