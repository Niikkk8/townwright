// Smoke from some of the chimneys, leaning with the wind.
import * as THREE from 'three'
import { hash } from './plan.ts'
import type { Town } from './town.ts'

const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), EACH = 7, MOST = 40

export function smoke(set: THREE.Group, town: Town) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float iA; varying float a; varying vec3 n; void main(){ a = iA; n = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float a; varying vec3 n; void main(){ gl_FragColor = vec4(vec3(.72, .74, .78), a * pow(max(0., n.z), 2.)); }',
  }), MOST * EACH)
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(MOST * EACH), 1); mesh.geometry.setAttribute('iA', alpha)
  mesh.frustumCulled = false; mesh.layers.set(1); set.add(mesh)
  return (now: number) => {
    let n = 0
    for (const b of town.houses.values()) {
      if (n >= MOST * EACH) break
      if (b.work || !b.high || hash('smoke' + b.path) > 0.3) continue
      const x = b.lot.x + b.w * (0.2 + hash('cx' + b.path) * 0.6), y = b.lot.y + b.high + 0.3, z = b.lot.z - b.d * 0.6
      for (let i = 0; i < EACH; i++, n++) {
        const t = (now * 0.16 + i / EACH + hash(b.path + i)) % 1
        M.compose(V.set(x + t * t * 2.6 + Math.sin(now + i) * 0.08, y + t * 3.2, z - t * 0.7), Q, S.setScalar(0.25 + t * 1.25)); mesh.setMatrixAt(n, M)
        alpha.array[n] = 0.34 * Math.min(1, t * 6) * (1 - t)
      }
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = alpha.needsUpdate = true
  }
}
