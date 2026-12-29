// The first six seconds. The city comes up out of the ground in a ring that spreads from the middle, while the camera lifts off the river.
// Everything that uses three's own vertex code is scaled by one number, GROW, so walls, roofs, trees and shadows all rise together.
// GROW is how far the ring has got; 0 means there is no opening, and the shaders skip all of it.
import * as THREE from 'three'
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `if (GROW > 0.) { vec4 g_ = modelMatrix * mvPosition; float k_ = clamp((GROW - length(g_.xz)) / (70. + GROW * .16), 0., 1.), q_ = k_ - 1.; if (g_.y > .05) g_.y *= max(.0, 1. + 2.1 * q_ * q_ * q_ + 1.1 * q_ * q_); mvPosition = viewMatrix * g_; } else mvPosition = modelViewMatrix * mvPosition;`)
THREE.ShaderChunk.common = 'uniform float GROW;\n' + THREE.ShaderChunk.common
const LONG = 6, clamp = (v) => Math.min(1, Math.max(0, v)), soft = (u) => u * u * u * (u * (u * 6 - 15) + 10)

export function opening({ R, scene, home, wide, deep, steer, done }) {
  const gl = R.getContext(), spots = new Map(), signs = [], V = (x, y, z) => new THREE.Vector3(x, y, z); let t = 0, on = true, tick = 0
  scene.traverse((o) => { if (o.isSprite && o.visible) signs.push(o) }); signs.forEach((o) => (o.visible = false))
  const grow = (v) => { for (const { program } of R.info.programs) { if (!spots.has(program)) spots.set(program, gl.getUniformLocation(program, 'GROW')); const at = spots.get(program); if (at) { gl.useProgram(program); gl.uniform1f(at, v) } } R.resetState() }
  // round the front of the city, low over the water, up to the usual view
  const c = V(0, 0, 0), a0 = Math.atan2(wide * 0.62, deep + 150), a1 = Math.atan2(home.p.x, home.p.z), r0 = Math.hypot(wide * 0.62, deep + 96), r1 = Math.hypot(home.p.x, home.p.z), look = V(0, 0, 0)
  const finish = () => { if (!on) return; on = false; grow(0); signs.forEach((o) => (o.visible = true)); R.shadowMap.needsUpdate = true; done() }
  return {
    get on() { return on }, finish, stop: (say) => { on = false; grow(0); signs.forEach((o) => (o.visible = true)); R.shadowMap.needsUpdate = true; say?.() },
    step(dt) {
      if (!on) return; t += dt; const u = clamp(t / LONG), m = soft(u), a = a0 + (a1 - a0) * m, r = r0 + (r1 - r0) * m
      c.set(Math.sin(a) * r, 9 + (home.p.y - 9) * m ** 1.35, Math.cos(a) * r); look.set(home.look.x * m, 26 + (home.look.y - 26) * m, home.look.z * m); steer.place({ p: c, look })
      grow(1 + 1500 * clamp((t - 0.35) / 4.4) ** 2.1)
      if (tick++ % 2 === 0) R.shadowMap.needsUpdate = true
      if (u >= 1) finish()
    },
  }
}
