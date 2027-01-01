// Everyone who lives here. Couriers carry a parcel along a real import, from the file that is imported to the file that needs it.
// Strollers walk the streets. When something is being built nearby, people run over to watch, and cheer when it is done.
import * as THREE from 'three'
import { HUES, uni, white } from './light.ts'
import { sites } from './construction.ts'
import { lantern } from './props.ts'
import { WALL, crowd, geometry, material } from './kit.ts'
import { route } from './links.ts'
import { hash } from './plan.ts'
import type { Town } from './town.ts'
import type { Site } from './construction.ts'
import type { Dust, House, Link, Paint, Person, Route, Walker } from './types.ts'
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Quaternion(), C = new THREE.Color()
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const PEOPLE: [name: string, clothes?: Paint][] = [['business-man'], ['woman'], ['farmer'], ['woman', { Shirt: '#d9d3c6', Jacket: '#2f6f62', LightJacket: '#3f8a78', Pants: '#2b3048' }], ['adventurer']], PERSON = 1.25
const inst = (set: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, n: number, layer = 1) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.layers.set(layer); set.add(i); return i }
export class Folk {
  town: Town
  set: THREE.Group
  n: number
  fx: never[]
  busy: Map<House, number>
  cast: Person[]
  iP: THREE.InstancedBufferAttribute
  box: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>
  spots: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>
  lights: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>
  all: Walker[]
  bulb: THREE.MeshBasicMaterial
  puff: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>
  dust: Dust[]
  di: number
  sites: Site[]
  constructor(set: THREE.Group, town: Town, spots: { g: THREE.BufferGeometry; m: THREE.Material }) {
    const P = town.plan, roads = P.roads.filter((r) => r.x1 - r.x0 > 5); this.town = town; this.fx = []; this.set = set; this.busy = new Map()
    const near = town.links.map((l) => [l, route(P, town.houses, town.over, l)] as [Link, Route]).filter(([, r]) => r && r.len < 420).sort((a, b) => hash(a[0].from + a[0].to) - hash(b[0].from + b[0].to)).slice(0, 130), n1 = near.length, n2 = Math.min(90, 6 + roads.length * 3, 2 + town.houses.size * 2), n = n1 + n2; this.n = n
    // one instanced mesh for each kind of person
    this.cast = PEOPLE.map(([name, paint]) => { const m = crowd(name, Math.ceil(n / PEOPLE.length), paint); m.layers.set(1); set.add(m); return m })
    const parcel = geometry('fac/box-small', { all: WALL }); this.iP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); parcel.setAttribute('iP', this.iP)
    this.box = inst(set, parcel, material({ painted: true, moving: true }), n); this.spots = inst(set, spots.g, spots.m, n); this.lights = inst(set, new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), halo(), n)
    this.all = Array.from({ length: n }, (_, i) => { const q = hash('w' + i), w: Walker = { q, s: 0.92 + q * 0.18, v: 1.1 + q * 0.7, t: q * 1000, p: new THREE.Vector3(), yaw: 0, who: i % PEOPLE.length, nth: i / PEOPLE.length | 0 }; if (i < n1) { w.link = near[i][0]; w.r = near[i][1]; w.v += 0.5; this.iP.setX(i, C.set(HUES[town.houses.get(w.link.from)!.hue]).multiplyScalar(0.8).getHex()) } else { w.road = roads[i % roads.length]; w.z = w.road.z + (hash('z' + i) - 0.5) * Math.min(2, w.road.l * 0.4) } return w }); if (!roads.length) this.all.length = n1
    for (const [i, m] of this.cast.entries()) m.count = this.all.filter((w) => w.who === i).length
    this.iP.needsUpdate = true
    // street lamps, dust, building sites
    const L = town.lampAt, post = inst(set, lantern(), material({ moving: true, begin: 'transformed *= step(5.5, distance(iw[3].xyz, cameraPosition));' }), L.length, 0), globe = inst(set, new THREE.BoxGeometry(0.16, 0.05, 0.3).translate(0, 2.58, -0.72), (this.bulb = new THREE.MeshBasicMaterial({ color: 0xf6f1e4 })), L.length), pool = inst(set, new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), halo(), L.length); this.bulb.onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= step(5.5, distance(instanceMatrix[3].xyz, cameraPosition));') }; L.forEach((p, i) => { M.makeTranslation(...p); post.setMatrixAt(i, M); globe.setMatrixAt(i, M); M.makeTranslation(p[0], p[1] + 0.09, p[2] - 0.72); pool.setMatrixAt(i, M) })
    this.puff = inst(set, new THREE.IcosahedronGeometry(0.5, 1), white({ color: 0xffffff, moving: true }), 40); this.dust = Array.from({ length: 40 }, () => ({ t: 9 })); this.di = 0; this.sites = sites(this.set)
  }
  at(w: Walker, now: number, out: THREE.Vector3) { // where the timetable says this person is
    if (w.r) { const { p, at, len } = w.r, T = len / w.v, k = (now + w.t) % (2 * T + 8), back = k > T + 4, d = clamp(back ? (2 * T + 4 - k) * w.v : k * w.v, 0, len); let i = 1; while (i < at.length - 1 && at[i] < d) i++; const u = (d - at[i - 1]) / Math.max(0.01, at[i] - at[i - 1]), a = p[i - 1], b = p[i]; out.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u); w.face = Math.atan2(b[0] - a[0], b[2] - a[2]) + (back ? Math.PI : 0); w.still = d <= 0 || d >= len; w.load = !back; return }
    const r = w.road, L = r!.x1 - r!.x0, d = (w.t * 3 + now * w.v) % (2 * L), go = d < L; out.set(go ? r!.x0 + d : r!.x1 - (d - L), r!.y, w.z); w.face = go ? Math.PI / 2 : -Math.PI / 2; w.still = false; w.load = false
  }
  call(b: House) { // the nearest people come and watch, standing to the sides so the wall stays readable
    const L = b.lot, t = V.set(L.x + b.w / 2, L.y, L.z + 3), c = this.all.filter((w) => !w.go).map((w) => [w, w.p.distanceToSquared(t)] as const).filter((x) => x[1] < 90 * 90).sort((x, y) => x[1] - y[1]).slice(0, 10); c.forEach(([w], i) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = s < 0 ? L.x - 1 - k * 0.8 : L.x + b.w + 3 + k * 0.8, z = L.z + 0.9 + ((k * 1.7) % 2); w.go = { b, to: new THREE.Vector3(x, 0, z) } })
  }
  update(dt: number, now: number, active: Set<House>, cam: THREE.Vector3) {
    const { town } = this, D = cam ? cam.distanceTo(V.set(clamp(cam.x, -town.plan.w / 2, town.plan.w / 2), 0, clamp(cam.z, -town.plan.d / 2, town.plan.d / 2))) : 50, grow = 1 + clamp((D - 45) / 220) * 0.9 // a little larger from far away, so the town never looks empty
    for (const b of active) if (!this.busy.has(b)) { this.busy.set(b, 1); this.call(b); this.sites.find((c) => !c.b)?.start(b) }
    for (const b of [...this.busy.keys()]) if (!active.has(b)) { this.busy.delete(b); for (const w of this.all) if (w.go?.b === b) w.go.cheer = 2.6 }
    this.all.forEach((w, i) => {
      const was = V.copy(w.p).clone(); this.at(w, now, W); let still = w.still, hop = 0
      if (w.go) { const g = w.go, home = g.cheer !== undefined && g.cheer <= 0, to = home ? W : g.to; if (g.cheer! > 0) { g.cheer! -= dt; hop = Math.abs(Math.sin(now * 8 + w.q * 9)) * 0.32 } const dx = to.x - w.p.x, dz = to.z - w.p.z, d = Math.hypot(dx, dz), m = Math.min(d, (home ? 3.4 : 5.2) * dt); if (d > 0.05) { w.p.x += (dx / d) * m; w.p.z += (dz / d) * m; w.yaw = Math.atan2(dx, dz) } else { still = true; w.yaw = Math.atan2(g.b.lot.x + g.b.w / 2 - w.p.x, g.b.lot.z - w.p.z) } w.p.y += (town.groundAt(w.p.x, w.p.z) - w.p.y) * (1 - Math.exp(-dt * 12)); if (home && d < 0.4) w.go = null }
      else { w.p.copy(W); const t = Math.atan2(Math.sin(w.face! - w.yaw), Math.cos(w.face! - w.yaw)); w.yaw += t * (1 - Math.exp(-dt * 9)) }
      const hide = cam && cam.distanceToSquared(w.p) < 30, s = hide ? 0 : w.s * grow; Q.setFromAxisAngle(UP, w.yaw); M.compose(V.copy(w.p).setY(w.p.y + 0.05 + hop), Q, S.setScalar(s * PERSON))
      const who = this.cast[w.who], clip = w.go?.cheer! > 0 ? 'cheer' : still ? 'idle' : 'walk', t = still ? now + w.q * 9 : now * (w.go ? 1.6 : w.v * 0.75) + w.q * 9
      who.setMatrixAt(w.nth, M); who.play(w.nth, clip, t)
      V.set(w.p.x + Math.sin(w.yaw) * 0.42 * s, w.p.y + 0.42 * s + hop, w.p.z + Math.cos(w.yaw) * 0.42 * s); M.compose(V, Q, S.setScalar(w.load ? s * 0.4 : 0)); this.box.setMatrixAt(i, M)
      M.compose(V.copy(w.p).setY(w.p.y + 0.07), FLAT, S.setScalar(1.1 * s)); this.spots.setMatrixAt(i, M); M.compose(V.setY(w.p.y + 0.09), FLAT, S.setScalar(w.link ? s : 0)); this.lights.setMatrixAt(i, M)
    })
    for (const m of [...this.cast, this.box, this.spots, this.lights]) m.instanceMatrix.needsUpdate = true; this.bulb.color.set(0xf6f1e4).lerp(C.set(0xffd28a), uni.night.value)
    // dust where a line goes in
    let k = 0
    for (const b of active) if (b.grown < 1 || Math.random() < dt * 5) { const d = this.dust[this.di++ % 40]; d.t = 0; d.x = b.lot.x + Math.random() * b.w; d.y = b.lot.y + (b.grown < 1 ? 0.2 : b.high * 0.9); d.z = b.lot.z - 0.2 - Math.random() * b.d; d.vx = (Math.random() - 0.5) * 2 } for (const d of this.dust) { d.t += dt * 0.8; const s = d.t < 1 ? (0.3 + d.t) * (1 - d.t) * 0.5 : 0; M.compose(V.set((d.x ?? 0) + (d.vx ?? 0) * d.t, (d.y ?? 0) + d.t * 1.4, d.z ?? 0), FLAT, S.setScalar(s)); this.puff.setMatrixAt(k++, M) } this.puff.instanceMatrix.needsUpdate = true
    for (const c of this.sites) c.update(dt, active.has(c.b!), now)
  }
}
export const halo = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { night: uni.night }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }', fragmentShader: 'uniform float night; varying vec2 u; void main(){ float r = max(0., 1. - length(u)); gl_FragColor = vec4(vec3(1., .66, .30) * r * r * .55 * night, 1.); }' })
