// Who imports whom. Faint lines on the floor, and the list of files a change can reach.
import * as THREE from 'three'

const IMPORT = /(?:\bfrom\s*|\brequire\(\s*|\bimport\(\s*|^\s*import\s+)['"](\.{1,2}\/[^'"]+)['"]/gm
const ENDS = ['', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.cjs', '/index.js', '/index.mjs', '/index.ts', '/index.tsx']

const join = (from, rel) => {
  const out = from.split('/').slice(0, -1)
  for (const part of rel.split('/')) if (part === '..') out.pop(); else if (part !== '.') out.push(part)
  return out.join('/')
}
export function graph(files) {
  const users = new Map() // path -> set of paths that import it
  for (const f of files.values()) {
    for (const m of f.lines.join('\n').matchAll(IMPORT)) {
      const base = join(f.path, m[1]), hit = ENDS.map((e) => base + e).find((p) => files.has(p))
      if (hit && hit !== f.path) (users.get(hit) ?? users.set(hit, new Set()).get(hit)).add(f.path)
    }
  }
  return users
}

export class Links {
  constructor(scene) { this.scene = scene; this.lines = null; this.users = new Map() }
  update(world) {
    if (world.imports) return
    this.users = world.imports = graph(world.files)
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose() }
    const p = [], c = []
    for (const [used, by] of this.users) {
      const a = world.files.get(used), tint = new THREE.Color(a.accent)
      for (const u of by) {
        const b = world.files.get(u)
        p.push(a.pos.x, 0.03, a.pos.z + 0.6, b.pos.x, 0.03, b.pos.z + 0.6)
        c.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b)
      }
    }
    this.material ??= new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3)), this.material)
    this.scene.add(this.lines)
  }
}
