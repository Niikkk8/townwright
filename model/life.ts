import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Folk } from './folk.ts'
import { HUES, white } from './light.ts'
import { CELL, LH, hash } from './plan.ts'
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }, out = (x) => 1 - (1 - clamp(x)) ** 3
const back = (x) => { x = clamp(x); const c = 1.25; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2 }
const DARK = 0x27323a, V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
const FLAT = new THREE.Quaternion()
const far = (o) => { o.traverse((m) => m.layers.set(1)); return o }
const person = () => { const at = (g, x, y, z) => g.toNonIndexed().translate(x, y, z), coat = new THREE.LatheGeometry([[0, 0.55], [0.23, 0.55], [0.2, 0.95], [0.21, 1.24], [0.19, 1.36], [0.07, 1.47], [0, 1.5]].map((p) => new THREE.Vector2(...p)), 18).scale(1.1, 1, 0.8)
  return mergeGeometries([at(coat, 0, 0, 0), at(new THREE.SphereGeometry(0.12, 14, 10), 0, 1.63, 0), at(new THREE.CapsuleGeometry(0.065, 0.55, 3, 8), -0.09, 0.36, 0), at(new THREE.CapsuleGeometry(0.065, 0.55, 3, 8), 0.09, 0.36, 0)]) }

// An edit as a sequence: old lines slide out, new lines push in one after another and lift the storeys above.
class Job {
  constructor(b, m) { this.b = b; this.m = m; this.i = 0; this.t = 0; this.phase = 'cut'; this.done = false; this.live = []; this.at = m.hunks[0].at; const n = m.hunks.reduce((s, h) => s + h.add.length, 0); this.step = Math.min(0.34, Math.max(0.05, 7.5 / Math.max(8, n))); this.k = 0 }
  update(dt, town, now) {
    const b = this.b; let left = dt
    for (const r of this.live) { r.age += dt; const T = Math.max(0.5, this.step * 2.2); r.k = back(r.age / (T * 0.62)); r.w = out((r.age - T * 0.12) / T); r.pop = (1 - out(r.age / T)) * 0.5 }
    this.live = this.live.filter((r) => r.w < 1 || r.k !== 1)
    while (left > 0 && !this.done) {
      const h = this.m.hunks[this.i]; if (!h) { if (!this.live.length) this.done = true; break }
      if (this.phase === 'cut') { this.at = Math.min(h.at, b.rows.length); if (!h.del) { this.phase = 'add'; continue } this.t += left; left = 0; const f = clamp(this.t / 0.7); for (let i = 0; i < h.del; i++) { const r = b.rows[h.at + i]; if (r) { r.pop = io(f * 1.6) * 0.8; r.w = 1 - io(f * 1.3 - 0.3); r.k = Math.max(0.001, 1 - io(f * 1.6 - 0.6)) } } if (f >= 1) { town.splice(b, h.at, h.del, [], now); this.t = 0; this.phase = 'add' } continue }
      if (this.k >= h.add.length) { this.i++; this.k = 0; this.phase = 'cut'; this.t = 0; continue }
      this.t += left; left = 0; while (this.t >= this.step && this.k < h.add.length) { this.t -= this.step; const [r] = town.splice(b, h.at + this.k, 0, [h.add[this.k]], now); r.k = 0.001; r.w = 0; r.age = 0; this.live.push(r); this.at = h.at + this.k; this.k++ }
    }
  }
  finish(town, now) { for (const h of this.m.hunks.slice(this.i)) town.splice(this.b, h.at + this.k, this.phase === 'add' ? 0 : h.del, h.add.slice(this.k), now), (this.k = 0), (this.phase = 'cut'); for (const r of this.b.rows) { r.k = r.w = 1; r.pop = 0 } this.done = true }
}
class Agent { // stands on a small lift. dark figure, one green lamp, a name.
  constructor(id, kind, life) {
    this.id = id; this.kind = kind; this.life = life; this.jobs = []; this.state = 'think'; this.path = null; this.since = 0; this.n = life.count++
    const o = (this.o = new THREE.Group()), pale = white({ color: 0xf6f5f1, moving: true }), dark = white({ color: DARK, moving: true }), add = (g, m, x, y, z) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; o.add(k); return k }
    add(new THREE.CylinderGeometry(0.78, 0.62, 0.16, 36), pale, 0, 0, 0); add(new THREE.TorusGeometry(0.72, 0.026, 8, 40).rotateX(Math.PI / 2), pale, 0, 0.86, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; add(new THREE.CylinderGeometry(0.018, 0.018, 0.82, 6), pale, Math.cos(a) * 0.72, 0.45, Math.sin(a) * 0.72) }
    this.lamp = add(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: 0x18a35f }), 0, -0.16, 0); this.man = add(person(), dark, 0, 0.08, 0); this.arm = new THREE.Group(); const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.5, 4, 10), dark); a.position.y = -0.27; a.castShadow = true; this.arm.add(a); this.arm.position.set(-0.22, 1.36, 0.02); o.add(this.arm)
    this.spot0 = new THREE.Mesh(life.spots.geometry, life.spotMat); this.spot0.layers.set(1); life.scene.add(this.spot0)
    far(o); life.scene.add(o); this.p = life.home(this.n); this.v = new THREE.Vector3(); this.yaw = 0; o.position.copy(this.p); this.tag = document.createElement('div'); this.tag.className = 'tag'; this.tag.textContent = life.nameOf(this); document.getElementById('tags').append(this.tag)
  }
  get job() { return this.jobs[0] }
  spot(target = V) { // where to stand for the line being worked on
    const j = this.job; if (j) { this.last0 = j.b; this.row0 = j.at } else if (this.house && this.house !== this.last0) { this.last0 = this.house; this.row0 = 6 }
    const b = this.last0; if (!b || b.gone) return target.copy(this.life.home(this.n)) // between jobs it waits where it last worked
    const r = b.rows[Math.min(this.row0, b.rows.length - 1)], L = b.lot, len = r ? r.end : 20
    return target.set(L.x + (r?.x ?? 0.3) + clamp(len + 14, 54, 104) * CELL + 0.75, L.y + (r?.y ?? 1) - 1.3, L.z + (r?.z ?? 0) + 0.95)
  }
  update(dt, now) {
    const want = this.spot(new THREE.Vector3()), key = this.last0 ?? null
    if (key !== this.at) { this.at = key; const d = this.p.distanceTo(want), hi = this.life.peak(this.p, want); this.fly = { a: this.p.clone(), t: 0, T: clamp(d / 19, 1.5, 4.6), hi: Math.max(hi + 1.4, Math.max(this.p.y, want.y) + 1.2) } }
    const was = V.copy(this.p).clone()
    if (this.fly) { const f = this.fly; f.t += dt / f.T; const k = io(f.t), up = Math.sin(Math.PI * clamp(f.t)) ** 0.8, base = f.a.y + (want.y - f.a.y) * k; this.p.lerpVectors(f.a, want, k); this.p.y = base + Math.max(0, f.hi - (f.a.y + want.y) / 2) * up; this.p.z += up * 1.5; if (f.t >= 1) this.fly = null }
    else this.p.lerp(want, 1 - Math.exp(-dt * 5))
    this.v.lerp(V.copy(this.p).sub(was).divideScalar(Math.max(dt, 1e-4)), 1 - Math.exp(-dt * 6))
    const work = !this.fly && !!this.at, face = this.fly && this.v.length() > 2 ? Math.atan2(this.v.x, this.v.z) : work ? -2.5 : 0.4, dy = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)); this.yaw += dy * (1 - Math.exp(-dt * 4))
    const gy = this.life.town.groundAt(this.p.x, this.p.z), up = this.p.y - gy; this.spot0.position.set(this.p.x + up * 0.3, gy + 0.03, this.p.z - up * 0.24); this.spot0.visible = up < 5; this.spot0.scale.setScalar(1.5 + up * 0.2)
    this.o.position.copy(this.p); this.o.position.y += Math.sin(now * 1.7 + this.n) * 0.05; this.o.rotation.set(clamp(this.v.z * 0.018, -0.22, 0.22), 0, clamp(-this.v.x * 0.018, -0.22, 0.22)); this.man.rotation.y = this.yaw; this.arm.rotation.set(0, this.yaw, 0, 'YXZ'); this.arm.rotateX(work && this.job ? -1.35 - Math.sin(now * 9) * 0.12 : -0.08); this.arm.position.set(Math.cos(this.yaw) * -0.23, 1.38, Math.sin(this.yaw) * 0.23)
    if (this.gone) { this.gone += dt; this.p.y += dt * dt; this.o.scale.setScalar(Math.max(0.001, 1 - io(this.gone / 1.1))) }
    if (work && this.job && !this.job.done && !(this.hold > 0)) this.job.update(dt, this.life.town, now)
    if (this.house && !this.job) { this.scan += dt * 1.0; this.life.town.busy.add(this.house); this.house.scan = work ? this.scan : -1; if (this.scan > 1.5 && this.last) { this.house.scan = -1; this.house = null; this.last = false } }
  }
}
export class Life {
  constructor(scene, town) { this.scene = scene; this.town = town; this.list = new Map(); this.gone = new Set(); this.loose = []; this.count = 0 }
  build() {
    const { town: { plan: P }, scene } = this; for (const a of [...this.list.values(), ...this.gone]) this.kill(a); this.list.clear(); this.gone.clear(); this.loose = []; this.count = 0
    if (this.set) scene.remove(this.set); this.set = new THREE.Group(); scene.add(this.set)
    const spot = new THREE.PlaneGeometry(1.7, 1.1).rotateX(-Math.PI / 2).translate(0.32, 0, -0.2); const sm = (inst) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * modelMatrix * ' + (inst ? 'instanceMatrix * ' : '') + 'vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor = vec4(.16, .21, .30, .42 * smoothstep(1., .1, length(u))); }' }); this.spotMat = sm(false); this.spots = { geometry: spot }; this.folk = new Folk(this.set, this.town, { g: spot, m: sm(true) }); this.sky()
    const sail = white({ color: 0xf4f3ef, moving: true, side: THREE.DoubleSide }), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.6, 0.1, 0, 5, 0.1, 0, 0.6, 2.1, 0, 0.6, -0.1, 0, 3.9, -0.1, 0, 0.6, -1.5], 3)); tri.computeVertexNormals()
    this.boats = Array.from({ length: 11 }, (_, i) => { const cloth = white({ color: new THREE.Color(i % 3 ? '#f6f1e6' : HUES[i % 10]), moving: true, side: THREE.DoubleSide }), o = new THREE.Group(), hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, 7, Math.PI / 2, Math.PI / 2).scale(0.62, 0.55, 2), sail), s = new THREE.Mesh(tri, cloth); o.scale.setScalar(1.5 + hash('s' + i) * 0.8); hull.position.y = 0.42; s.castShadow = true; o.add(hull, s); far(o); this.set.add(o); return { o, r: Math.max(P.w, P.d) * 0.66 + 16 + hash('b' + i) * 40, a: (i / 11) * 6.3 + hash('q' + i), v: 0.006 + hash('v' + i) * 0.006 } })
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0.75, 0, -0.1, 0, 0, -0.18, 0, 0, 0.18, 0, 0, -0.18, -0.75, 0, -0.1], 3)); wing.computeVertexNormals(); this.birds = new THREE.InstancedMesh(wing, white({ color: 0xffffff, moving: true, side: THREE.DoubleSide, vert: 'attribute float iF;', begin: 'transformed.y += abs(position.x) * sin(now * 7. + iF) * .7;' }), 16); wing.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(16).map((_, i) => i * 1.7), 1)); this.birds.frustumCulled = false; this.birds.layers.set(1); this.set.add(this.birds)
  }
  sky() { // clouds round the edge of the picture, two balloons
    const P = this.town.plan, R = Math.max(P.w, P.d) * 0.5, g = new THREE.IcosahedronGeometry(1, 2), n = 13; this.clouds = Array.from({ length: n }, (_, i) => ({ x: (hash('cx' + i) - 0.5) * R * 4.2, y: 26 + hash('cy' + i) * 30, z: i % 4 === 3 ? R * (1.15 + hash('cz' + i) * 0.5) : -R * (0.95 + hash('cz' + i) * 1.1), s: 5 + hash('cs' + i) * 7, v: 0.8 + hash('cv' + i) })); this.puffs = new THREE.InstancedMesh(g, white({ color: 0xffffff, moving: true }), n * 6); this.puffs.frustumCulled = false; this.puffs.layers.set(1); this.set.add(this.puffs)
    const stripe = (a, b) => { const e = new THREE.SphereGeometry(3, 20, 14).toNonIndexed(), p = e.attributes.position, c = new Float32Array(p.count * 3), A = new THREE.Color(a), B = new THREE.Color(b); for (let i = 0; i < p.count; i += 3) { const t = Math.floor(((Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) + 3.15) / 6.3) * 10) % 2 ? A : B; for (let k = 0; k < 3; k++) t.toArray(c, (i + k) * 3) } for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const k = 1 + p.getY(i) * 0.24; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, p.getY(i) * 1.25) } e.setAttribute('color', new THREE.BufferAttribute(c, 3)); e.computeVertexNormals(); const m = white({ moving: true }); m.vertexColors = true; return new THREE.Mesh(e, m) }
    this.balloons = [['#e39a7c', '#fbf3e4'], ['#7fa9c9', '#fbf3e4']].map((c, i) => { const o = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), white({ color: 0xa87f55, moving: true })); b.position.y = -5.2; o.add(stripe(...c), b); for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.05), b.material); l.position.set(x, -4.2, z); o.add(l) } far(o); o.scale.setScalar(1.5); this.set.add(o); return { o, r: R * (0.8 + i * 0.25), a: 2 + i * 2.4 } })
  }
  drift(dt, now) {
    const R = Math.max(this.town.plan.w, this.town.plan.d) * 0.5 * 4.4; this.clouds.forEach((c, i) => { const x = ((((c.x + now * c.v + R / 2) % R) + R) % R) - R / 2, edge = clamp((R / 2 - Math.abs(x)) / 30); for (let k = 0; k < 6; k++) { const q = hash('k' + i + k), s = c.s * (0.45 + q * 0.55) * edge * (k ? 0.85 : 1.2); M.compose(V.set(x + (k - 2.5) * c.s * 0.55, c.y + q * c.s * 0.3 + Math.sin(now * 0.3 + i) * 0.4, c.z + (q - 0.5) * c.s * 1.1), FLAT, S.set(s * 1.25, s * 0.62, s)); this.puffs.setMatrixAt(i * 6 + k, M) } }); this.puffs.instanceMatrix.needsUpdate = true
    for (const b of this.balloons) { const a = b.a + now * 0.008; b.o.position.set(Math.cos(a) * b.r, 44 + Math.sin(now * 0.35 + b.a) * 2.5, Math.sin(a) * b.r * 0.8); b.o.rotation.y = now * 0.05 }
  }
  home(n) { const P = this.town.plan; return new THREE.Vector3(P.root.x + P.root.w * 0.4 + (n % 5) * 3.4, 1.4, P.root.z + 2) }
  peak(a, b) { let y = 0; for (let i = 1; i < 12; i++) y = Math.max(y, this.town.roofAt(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12, 0.4)); return y }
  nameOf(a) { if (a.kind === 'main') return 'Claude'; const k = String(a.kind ?? 'helper'); return k === 'general-purpose' || k === 'subagent' ? `Helper ${[...this.list.values()].filter((x) => x.kind === a.kind).length + 1}` : k.replace(/[-_]/g, ' ') }
  get(id, kind) { let a = this.list.get(id); if (!a) { a = new Agent(id, kind ?? (id.includes('/') ? 'subagent' : 'main'), this); this.list.set(id, a) } return a }
  kill(a) { a.o.removeFromParent(); a.spot0.removeFromParent(); a.tag.remove(); this.gone.delete(a) }
  leave(id, now) { const a = this.list.get(id); if (!a) return; this.list.delete(id); if (now) { this.kill(a); return } this.gone.add(a) }
  job(b, m, who) { const j = new Job(b, m); if (who) { who.jobs.push(j); if (who.house) { who.house.scan = -1; who.house = null } } else this.loose.push(j); this.town.busy.add(b); return j }
  hurry(b, now) { for (const a of [...this.list.values(), ...this.gone]) for (const j of a.jobs) if (j.b === b && !j.done) j.finish(this.town, now); for (const j of this.loose) if (j.b === b && !j.done) j.finish(this.town, now) }
  update(dt, now) {
    const town = this.town, active = new Set()
    for (const j of this.loose) if (this.loose.find((k) => k.b === j.b) === j) j.update(dt, town, now)
    for (const j of this.loose.filter((j) => j.done)) j.b.settle = 1; this.loose = this.loose.filter((j) => !j.done); for (const j of this.loose) active.add(j.b)
    for (const a of [...this.list.values(), ...this.gone]) { a.update(dt, now); if (a.job) active.add(a.job.b); if (a.job?.done) { a.after = (a.after ?? 0) + dt; if (a.after > 1.1 || a.jobs.length > 1) { a.jobs.shift(); a.after = 0 } } if (this.gone.has(a) && !a.jobs.length) { a.gone ||= 0.001; if (a.gone > 1.1) this.kill(a) } }
    for (const b of town.busy) { // redraw only buildings that move
      if (b.trees) { for (const t of b.trees) { t.k = Math.max(0, t.k - dt * 2); town.plant(t) } if (b.trees[0].k === 0) b.trees = null }
      const was = b.grown; if (active.has(b) || b.grown < 1) b.grown = Math.min(1, b.grown + dt * 0.8)
      if (b.scan >= 0) { const c = b.scan * 42 - 6; b.rows.forEach((r, i) => { if (i < 90) r.pop = 0.13 * Math.exp(-((i - c) ** 2) / 14) }) } else if (b.scan === -1) { for (const r of b.rows) if (r.pop < 0.14) r.pop = 0; b.scan = undefined }
      town.shape(b); town.lit = true; if (!active.has(b) && was === 1 && !(b.scan >= 0)) town.busy.delete(b)
    }
    if (town.sink) { for (const b of town.sink) { b.grown = Math.max(0.001, b.grown - dt); b.rows = []; town.shape(b); if (b.grown <= 0.001) { for (const i of b.boxes) town.box.drop(i); for (const [s, i] of Object.values(b.parts)) town.kit[s].drop(i); b.parts = {}; b.boxes = []; b.pool.a.fill(0, b.start * 16, (b.start + b.size) * 16); b.pool.touch(b.start, b.size); b.gone = 2 } } town.sink = town.sink.filter((b) => b.gone < 2); town.lit = true }
    this.busyNow = active.size > 0; this.folk.update(dt, now, active, this.lens); this.drift(dt, now)
    for (const b of this.boats) { const a = b.a + now * b.v; b.o.position.set(Math.cos(a) * b.r, -0.75 + Math.sin(now * 0.8 + b.a) * 0.06, Math.sin(a) * b.r * 0.92); b.o.rotation.set(Math.sin(now * 0.7 + b.a) * 0.03, Math.atan2(-Math.sin(a), Math.cos(a) * 0.92), 0.06) }
    for (let i = 0; i < 16; i++) { const f = i < 9 ? 0 : 1, a = now * 0.055 + f * 2.6 - (i % 9) * 0.02 - hash('i' + i) * 0.05, r = 34 + f * 22 + hash('r' + i) * 5; Q.setFromAxisAngle(UP, -a); M.compose(V.set(Math.cos(a) * r, 34 + f * 6 + hash('y' + i) * 4, Math.sin(a) * r), Q, S.setScalar(1.15 + (this.lens ? clamp((this.lens.y - 40) / 250) * 1.6 : 0))); this.birds.setMatrixAt(i, M) } this.birds.instanceMatrix.needsUpdate = true
  }
}
export { clamp, io }
