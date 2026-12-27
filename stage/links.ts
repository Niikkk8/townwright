// Who imports whom: faint arcs from each file to the ones that use it, and the roads the traffic runs on.
import * as THREE from 'three'

// relative paths, and the usual aliases for the source root (@/x, ~/x)
const IMPORT = /(?:\bfrom\s*|\brequire\(\s*|\bimport\(\s*|^\s*import\s+)['"]((?:\.{1,2}|@|~)\/[^'"]+)['"]/gm
const ENDS = ['', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.cjs', '/index.js', '/index.mjs', '/index.ts', '/index.tsx']

const join = (from, rel) => {
  const out = from.split('/').slice(0, -1)
  for (const part of rel.split('/')) if (part === '..') out.pop(); else if (part !== '.') out.push(part)
  return out.join('/')
}
// an alias points at the source root of whichever package the file is in: try each folder above it
const alias = (from, rest) => {
  const parts = from.split('/').slice(0, -1), out = []
  for (let i = parts.length; i >= 0; i--) { const at = parts.slice(0, i).join('/'); out.push((at ? at + '/' : '') + rest, (at ? at + '/' : '') + 'src/' + rest) }
  return out
}
export function graph(files) {
  const users = new Map() // path -> set of paths that import it
  for (const f of files.values()) {
    for (const m of f.lines.join('\n').matchAll(IMPORT)) {
      const bases = m[1][0] === '.' ? [join(f.path, m[1])] : alias(f.path, m[1].slice(2))
      let hit = null
      for (const base of bases) if ((hit = ENDS.map((e) => base + e).find((p) => files.has(p)))) break
      if (hit && hit !== f.path) (users.get(hit) ?? users.set(hit, new Set()).get(hit)).add(f.path)
    }
  }
  return users
}

export class Links {
  constructor(scene) { this.scene = scene; this.lines = null; this.users = new Map(); this.curves = [] }
  update(world) {
    if (world.imports) return
    this.users = world.imports = graph(world.files)
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose() }
    const p = [], c = [], curves = []
    for (const [used, by] of this.users) {
      const a = world.files.get(used), tint = new THREE.Color(a.accent)
      for (const u of by) {
        const b = world.files.get(u)
        const from = new THREE.Vector3(a.pos.x, 0.12, a.pos.z + 0.7), to = new THREE.Vector3(b.pos.x, 0.12, b.pos.z + 0.7), far = from.distanceTo(to)
        const mid = from.clone().lerp(to, 0.5); mid.y = Math.min(9, 0.8 + far * 0.2)
        const curve = new THREE.QuadraticBezierCurve3(from, mid, to)
        curves.push({ curve, long: far + 2, colour: tint })
        const pts = curve.getPoints(14)
        for (let i = 0; i < 14; i++) { p.push(...pts[i].toArray(), ...pts[i + 1].toArray()); c.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b) }
      }
    }
    this.curves = curves
    this.material ??= new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3)), this.material)
    this.lines.frustumCulled = false
    this.scene.add(this.lines)
  }
}
