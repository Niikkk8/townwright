// The builder: a worker in a hard hat (scripts/models.py), standing on a lift made from the factory kit.
import * as THREE from 'three'
import { bones, material, piece, pose, solid } from './kit.ts'

// what each builder's overalls are painted: Claude first, then helpers
export const KITS = ['#e0784f', '#4f86c6', '#57a36b', '#9a78c4']
const WORKER = 'chr/character-worker', TALL = 0.6, SIZE = 1.35, M = new THREE.Matrix4()
const YELLOW = { '5,3': '#aab4bd', '1,3': '#d99a1c', '7,3': '#353f49', '12,3': '#f0b323', '3,3': '#f0b323', '13,3': '#f0b323' }, DARK = { all: '#353f49' }

export function figure(kit) {
  const root = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(SIZE); root.add(body)
  const paint = { vest: KITS[kit % KITS.length], shirt: KITS[kit % KITS.length] }, mat = material({ moving: true })
  const parts = bones(WORKER, paint).map(([k, g]) => { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; body.add(m); return [k, m] })
  return {
    root,
    // what the person is doing: flying over, working on the wall, or waiting
    pose(now, work, flying) {
      const clip = work ? 'interact-right' : flying ? 'sit' : 'idle'
      for (const [k, m] of parts) { pose(WORKER, clip, work ? now * 1.6 : now, k, M); m.matrix.copy(M); m.matrixWorldNeedsUpdate = true }
    },
  }
}
// The platform, the frame under it and its base. The frame is stacked to the ground while somebody works.
export function lift() {
  const basket = new THREE.Group(), under = new THREE.Group()
  solid([piece('fac/catwalk-straight', { y: -0.2, w: 1.4, h: 0.62, d: 1, paint: YELLOW })], basket)
  const tower = [-0.3, 0.3].map((x) => piece('fac/structure-yellow-medium', { x, w: 0.17, h: 1, d: 0.62, paint: YELLOW }))
  const stack = Array.from({ length: 12 }, () => solid(tower, under))
  const base = solid([piece('fac/box-large', { w: 1.25, h: 0.3, d: 0.9, paint: DARK }), piece('fac/box-large', { y: 0.3, w: 1, h: 0.08, d: 0.72, paint: YELLOW })], under)
  return {
    basket, under,
    // height: how far the basket floor is above the ground. out: 0 folded away, 1 standing
    reach(x, floor, z, height, out) {
      under.visible = out > 0.01 && height > 0.3
      if (!under.visible) return
      under.position.set(x, floor - height, z)
      const room = Math.max(0.05, (height - 0.4) * out), n = Math.min(stack.length, Math.max(1, Math.ceil(room / TALL)))
      stack.forEach((a, i) => { a.visible = i < n; a.position.y = 0.3 + i * (room / n); a.scale.y = room / n })
      base.scale.setScalar(Math.min(1, out * 2))
    },
  }
}
