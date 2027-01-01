// One building site: the scaffold, the net, the deck, the crane and the crew.
// Every part is placed from the site's own state, never from a random wobble, so nothing jumps when Claude edits the same file again.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { wall } from './wall.ts'
import type { CityFile, Crane, Cv, Hook, Lam, Parts, Puffs, Side, Site, Solo, Tex, Thing } from './types.ts'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u) }, near = (v: number, to: number, dt: number, k = 5, most = 9) => v + clamp((to - v) * (1 - Math.exp(-dt * k)), -dt * most, dt * most), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color()
export const SETUP = 0.9, CLEAR = 2.4, CREW = 10

export interface Yard {
  scene: THREE.Scene
  lots: CityFile[]
  lam: Lam
  tex: Tex
  cv: Cv
  lat(L: number, w: number): THREE.BufferGeometry // lattice, for masts
  crewG: THREE.BufferGeometry
  crewM: THREE.Material
  craneM: THREE.Material
  solo(f: CityFile): Solo
  sparks: Puffs
  cloud(f: CityFile, n: number, y?: number, sp?: number): void // dust
  GF: number // the height of the ground floor
  FH: number // and of the others
  NIGHT: boolean
  TOY: boolean
  redraw(): void // the shadows
}
export function builder({ scene, lots, lam, tex, cv, lat, crewG, crewM, craneM, solo, sparks, cloud, GF, FH, NIGHT, TOY, redraw }: Yard) {
  const box = (a: number, b: number, c: number, x: number, y: number, z: number) => new THREE.BoxGeometry(a, b, c).translate(x, y, z)
  // draws only what is between two heights
  const between = (r: { value: THREE.Vector2 }) => { const h: Hook = (q) => { q.uniforms.cR = r; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 cR;').replace('#include <color_fragment>', '#include <color_fragment>\nif (wq.y < cR.x || wq.y > cR.y) discard;') }; h.k = 'clip'; return h }
  let mesh: THREE.Texture | null = null; const netting = () => (mesh ??= (() => { const t = tex(cv(256, 256, (g) => { g.fillStyle = '#ffffffc4'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#ffffff'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke() } g.fillStyle = '#00000050'; g.fillRect(0, 0, 5, 256); g.fillRect(0, 0, 256, 5) })); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t })())
  // the free strip on each side: the next building may be close, and then nothing is put there
  const SIDES: Side['n'][] = [[0, 1], [1, 0], [-1, 0], [0, -1]], room = (f: CityFile, [x, z]: Side['n']) => { const a = f.lot; let g = 20; for (const o of lots) { if (o === f || o.plot) continue; const q = o.lot, across = x ? Math.abs(a.cz - q.cz) < (a.d + q.d) / 2 + 1 : Math.abs(a.cx - q.cx) < (a.w + q.w) / 2 + 1, k = x ? (q.cx - a.cx) * x - (a.w + q.w) / 2 : (q.cz - a.cz) * z - (a.d + q.d) / 2; if (across && k > -1) g = Math.min(g, Math.max(0, k)) } return g }

  function crane(st: Site, w: number, d: number, sides: Side[]): Crane {
    const { cx, cz } = st.f.lot, side = sides.find((q) => q.room > 4.4), [nx, nz] = side?.n ?? [0, 0], along = side ? (nx ? d : w) * 0.36 : 0
    const at = side ? [cx + nx * (w / 2 + 2.5) + nz * along, cz + nz * (d / 2 + 2.5) - nx * along] : [cx + w * 0.22, cz - d * 0.2], pick = side ? [cx + nx * (w / 2 + 2.9) - nz * along, cz + nz * (d / 2 + 2.9) + nx * along] : [cx - w * 0.3, cz + d * 0.3]
    const to = ([x, z]: number[]) => ({ a: Math.atan2(x - at[0], z - at[1]), r: Math.max(2.6, Math.hypot(x - at[0], z - at[1])) }), A = to(pick), B = to([cx, cz]), reach = Math.max(A.r, B.r) + 2.5
    // it only ever swings between the street and its own roof, so it need not clear the neighbours
    const H = st.peak! + 6
    const g = new THREE.Group(), top = new THREE.Group(), arm = new THREE.Group(); g.position.set(at[0], 0, at[1]); top.position.y = H
    arm.add(new THREE.Mesh(mergeGeometries([lat(reach, 1).rotateX(Math.PI / 2), lat(5, 1).rotateX(-Math.PI / 2), box(1.9, 1.7, 1.8, 0, -1, -4.4)]), craneM)); const cab = new THREE.Mesh(box(1.5, 1.7, 1.5, 1.1, -0.9, 0.5), craneM), rope = new THREE.Mesh(box(0.1, 1, 0.1, 0, -0.5, 0), lam({ color: '#222' })), load = new THREE.Mesh(box(2.6, 0.7, 1.7, 0, -0.35, 0), lam({ color: NIGHT ? '#a9a49a' : '#c9b391' }))
    top.add(arm, cab, rope, load); g.add(new THREE.Mesh(lat(H, 1.3), craneM), top); return { g, top, arm, rope, load, A, B, H, n: side?.n, free: !side }
  }
  // one round of the crane: take a load off the street, swing it over, set it down, swing back
  const lift = (c: Crane, u: number, deck: number) => {
    const over = ease((u - 0.3) / 0.2) - ease((u - 0.78) / 0.2), a = c.A.a + turn(c.B.a - c.A.a) * over, r = c.A.r + (c.B.r - c.A.r) * over, up = 3.4, low = c.H - 0.9, set = Math.max(up, c.H - deck - 0.9)
    const len = u < 0.12 ? up + (low - up) * ease(u / 0.12) : u < 0.3 ? low + (up - low) * ease((u - 0.14) / 0.16) : u < 0.52 ? up : u < 0.66 ? up + (set - up) * ease((u - 0.52) / 0.12) : set + (up - set) * ease((u - 0.68) / 0.1); return { a, r, len, full: u > 0.12 && u < 0.66 }
  }

  function site(st: Site) {
    const { f } = st, { cx, cz } = f.lot, sm = TOY ? 1.1 : 0, w = f.lot.w - sm * 2, d = f.lot.d - sm * 2, g = new THREE.Group(), v = { g, w, d, net: { value: new THREE.Vector2(0, 0) }, sc: { value: new THREE.Vector2(0, 0) } } as Parts; st.v = v; st.in ??= 0; st.clock ??= 0; st.grow = st.H1 > st.H0 + 0.1; scene.add(g)
    if (st.grow) {
      const o = (v.o = solo(f)); o.m.castShadow = false; o.names.visible = false; o.m.geometry.computeBoundingBox(); st.peak = Math.max(st.H1, o.m.geometry.boundingBox!.max.y); o.cut.value = Math.max(0.01, st.H0); st.y ??= st.H0
      const posts: THREE.BufferGeometry[] = []; for (const a of [-1, -0.33, 0.33, 1]) for (const b of [-1, 1]) posts.push(box(0.4, FH * 0.75, 0.4, a * (w / 2 - 0.7), FH * 0.375, b * (d / 2 - 0.7))); v.deck = new THREE.Group(); v.posts = new THREE.Mesh(mergeGeometries(posts), lam({ color: TOY ? '#d9b47c' : '#9c958a', roughness: 0.9 })); v.deck.add(new THREE.Mesh(box(w - 0.3, 0.4, d - 0.3, 0, -0.2, 0), lam({ color: TOY ? '#d9b47c' : '#a39c90', roughness: 0.95 })), v.posts); v.deck.position.set(cx, st.y, cz); v.deck.children.forEach((m) => (m.receiveShadow = true)); g.add(v.deck)
    } else st.peak = Math.max(st.H1, f.sy)
    const sides = SIDES.map((n) => ({ n, room: room(f, n) })), open = sides.filter((q) => q.room > 1.1); v.open = open
    const tall = st.peak + 3, planks: THREE.BufferGeometry[] = [], tubes: THREE.BufferGeometry[] = [], nets: THREE.BufferGeometry[] = []
    for (const { n: [x, z], room: r } of open) {
      const o = Math.min(1.2, r * 0.6), l = (x ? d : w) + 1.6, put = (q: THREE.BufferGeometry, y: number, k: number) => { const m = q.rotateY(x ? Math.PI / 2 : 0); return m.translate(cx + x * (w / 2 + k), y, cz + z * (d / 2 + k)) }, n = Math.max(2, Math.round(l / 3))
      for (let y = 2; y <= tall; y += FH / 2) planks.push(put(new THREE.BoxGeometry(l, 0.1, o * 0.75), y, o * 0.55)); for (let i = 0; i <= n; i++) tubes.push(put(new THREE.BoxGeometry(0.11, tall, 0.11).translate((i / n - 0.5) * l, 0, 0), tall / 2, o)); const p = new THREE.PlaneGeometry(l, tall), uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * l) / 3, (uv.getY(i) * tall) / 3); nets.push(put(p, tall / 2, o + 0.1))
    }
    if (open.length) { const ck = between(v.sc); g.add(new THREE.Mesh(mergeGeometries(planks), lam({ color: TOY ? '#b98d5c' : '#8f7146', hook: ck })), new THREE.Mesh(mergeGeometries(tubes), lam({ color: TOY ? '#c99c62' : '#8d9194', metalness: TOY ? 0 : 0.5, hook: ck }))); const nt = new THREE.Mesh(mergeGeometries(nets), lam({ color: st.c, map: netting(), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, roughness: 0.95, emissive: st.c, emissiveIntensity: NIGHT ? 0.22 : 0.06, hook: between(v.net) })); nt.renderOrder = 4; g.add(nt) }
    v.wall = wall({ cv, tex, NIGHT, TOY }, st, open.map(({ n: [x, z], room: r }) => ({ l: (x ? d : w) + 1.6, at: (q) => q.rotateY(x ? (x * Math.PI) / 2 : z > 0 ? 0 : Math.PI).translate(cx + x * (w / 2 + Math.min(1.2, r * 0.6) + 0.25), 0, cz + z * (d / 2 + Math.min(1.2, r * 0.6) + 0.25)) })), 0.4); if (v.wall) g.add(v.wall.mesh)
    if (st.H1 - st.H0 > FH * 1.8 || st.crane) { st.crane = true; v.c = crane(st, w, d, sides); g.add(v.c.g) }
    if (st.kind === 'new') { const fc = tex(cv(1024, 64, (q) => { q.fillStyle = st.c; q.fillRect(0, 0, 1024, 64); q.fillStyle = '#ffffffd9'; for (let i = 0; i < 16; i++) { q.beginPath(); q.moveTo(i * 64, 64); q.lineTo(i * 64 + 22, 64); q.lineTo(i * 64 + 46, 0); q.lineTo(i * 64 + 24, 0); q.fill() } })), fm = lam({ map: fc, side: THREE.DoubleSide }), l = open.filter((q) => q.room > 2).map(({ n: [x, z] }) => new THREE.PlaneGeometry((x ? d : w) + 3, 1.7).translate(0, 0.85, 0).rotateY(x ? (x * Math.PI) / 2 : z > 0 ? 0 : Math.PI).translate(cx + x * (w / 2 + 1.5), 0, cz + z * (d / 2 + 1.5))); if (l.length) { v.fence = new THREE.Mesh(mergeGeometries(l), fm); g.add(v.fence) } }
    v.crew = new THREE.InstancedMesh(crewG, crewM, CREW); for (let i = 0; i < CREW; i++) v.crew.setColorAt(i, C.set(st.c)); v.crew.frustumCulled = false; g.add(v.crew); if (!st.quiet) cloud(f, st.kind === 'new' ? 26 : 6, 0.5, 5)
    work(st, 0)
  }

  function work(st: Site, dt: number) {
    const { f, v } = st as Site & { v: Parts }, { cx, cz } = f.lot, { w, d } = v; st.clock! += dt; if (!st.done) st.in = Math.min(1, st.in! + dt / SETUP); const k = ease(st.in!) * (1 - ease(st.out / CLEAR))
    let lo: number, hi: number, deck: number
    if (st.grow) {
      // floor by floor, with a rest after each one. It ends above the chimneys, so the roof is built and does not pop in
      const end = st.peak! + 5, n = Math.max(1, Math.round((end - st.H0) / FH)), u = clamp((st.t - 0.7) / (st.T - 0.9), 0, 1) * n, i = Math.min(n - 1, Math.floor(u)); st.y = st.done ? end : st.H0 + ((end - st.H0) * (i + ease((u - i) / 0.7))) / n
      if (!st.done) v.o!.cut.value = Math.max(0.01, st.y); deck = Math.min(st.y, st.H1); v.deck!.position.y = deck; v.deck!.visible = !st.done && st.y < st.H1 - 0.2; v.posts!.scale.y = clamp((st.H1 - st.y) / FH, 0.01, 1) * k; if (st.done) v.o!.names.position.y = -5 * (1 - ease(st.out / 0.8)); lo = Math.max(0, deck - FH * 1.6); hi = Math.min(st.peak! + 2, deck + 2.2)
    } else { const m = st.up ? st.peak : (st.y0 + st.y1) / 2, h = Math.max(FH * 1.3, (st.y1 - st.y0) / 2 + 1); deck = lo = clamp(m! - h, GF * 0.5, Math.max(GF * 0.5, st.H1 - h * 2 + 1)); hi = Math.min(st.peak! + 2, lo + h * 2) }
    // the net and the scaffold slide to a new place
    st.lo = st.lo === undefined ? lo : near(st.lo, lo, dt); st.hi = st.hi === undefined ? hi : near(st.hi, hi, dt); v.sc.value.set(0, (st.hi + 0.9) * k); const nk = st.done ? 1 - ease(st.out / (CLEAR * 0.7)) : ease(st.in! * 2 - 1); v.net.value.set(st.lo, st.lo + (st.hi - st.lo) * (v.wall ? 0 : nk))
    if (v.wall) { const top = Math.max(st.hi + 0.6, Math.min(v.wall.tall + 0.6, st.peak! + 2)); v.wall.set(top, nk, st.done ? 1 : clamp((st.t - 0.7) / ((st.T - 0.7) * 0.72), 0, 1)) }
    if (v.fence) { v.fence.scale.y = Math.max(0.001, k); v.fence.visible = k > 0.01 }
    if (v.c) { const c = v.c; st.mast = clamp((st.mast ?? 0) + (st.done ? -dt / 2.2 : dt / 2.4), 0, 1); if (!st.done) st.turn = (st.turn ?? 0) + (st.mast >= 1 ? dt / 9 : 0); const up = ease(st.mast / 0.75), out = ease((st.mast - 0.72) / 0.28), q = lift(c, (st.turn ?? 0) % 1, deck); c.g.position.y = -(c.H + 3) * (1 - up); c.top.rotation.y = q.a; c.arm.scale.z = Math.max(0.02, out); c.rope.visible = out > 0.95; c.load.visible = c.rope.visible && q.full && !st.done; c.rope.position.z = c.load.position.z = q.r; c.rope.scale.y = q.len; c.load.position.y = -q.len }
    if (!st.done && st.in! >= 1 && Math.random() < dt * 2.2) { const e = v.open[Math.floor(Math.random() * v.open.length)]?.n; if (e) { const a = Math.random() - 0.5, x = cx + (e[0] ? (e[0] * w) / 2 : a * w), z = cz + (e[1] ? (e[1] * d) / 2 : a * d), y = st.grow ? deck + 0.4 : st.lo + (st.hi - st.lo) * Math.random(); for (let i = 0; i < 7; i++) sparks.emit(x, y, z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, i ? 0.28 : 1.5, i ? 0.6 : 0.12, 1.6, 1.15, 0.6, 1) } }
    // some walk a round, some stay at their work. All face the way they go
    const T = st.clock, board = 2 + Math.max(0, Math.floor((st.lo + (st.hi - st.lo) * 0.55 - 2) / (FH / 2))) * (FH / 2); st.board = st.board === undefined ? board : near(st.board, board, dt, 3)
    for (let i = 0; i < CREW; i++) {
      let x = cx, y = 0.05, z = cz, a = 0, on = true; const dir = i % 2 ? 1 : -1
      if (i < 4 && st.grow) { const r = i * 1.571 + T! * 0.16 * dir; x += Math.cos(r) * w * 0.3; z += Math.sin(r) * d * 0.3; y = deck + 0.02; a = Math.atan2(-Math.sin(r) * w * dir, Math.cos(r) * d * dir); on = v.deck!.visible }
      else if (i < 8) { const e = v.open[i % Math.max(1, v.open.length)]; if (!e) on = false; else { const [ex, ez] = e.n, l = (ex ? d : w) * 0.8, o = Math.min(1.2, e.room * 0.6) * 0.55, s = T! * 0.11 + i * 0.37, still = i % 4 > 1, m = still ? (i * 0.39) % 1 : Math.abs((s % 2) - 1), q = (m - 0.5) * l; x += ex ? ex * (w / 2 + o) : q; z += ez ? ez * (d / 2 + o) : q; y = st.board + 0.06; const to = s % 2 < 1 ? -1 : 1; a = still ? Math.atan2(-ex, -ez) + Math.sin(T! * 1.7 + i) * 0.25 : ex ? (to > 0 ? 0 : Math.PI) : (to * Math.PI) / 2 } }
      else { const e = v.open.find((q) => q.room > 3.4); if (!e) on = false; else { const [ex, ez] = e.n, q = (i === 8 ? -0.3 : 0.12) * (ex ? d : w); x += ex ? ex * (w / 2 + 2.6) : q; z += ez ? ez * (d / 2 + 2.6) : q; a = Math.atan2(-ex, -ez) + Math.sin(T! * 0.8 + i) * 0.35 } }
      const q = on ? 1.3 * ease(k * 1.6 - (i % 4) * 0.12) * (i < 4 && st.grow ? ease((st.H1 - st.y!) / 2.5) : 1) : 0; v.crew.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, a), Z.set(q, q, q)))
    }
    v.crew.instanceMatrix.needsUpdate = true
  }
  const topOut = (st: Site) => { const o = st.v!.o; if (!o) return; o.cut.value = 1e5; o.m.castShadow = true; o.names.visible = true; redraw() }
  // the site is gone: what it leaves behind has to be exactly the finished building
  const bin = (v?: Parts) => { if (!v) return; v.wall?.free(); if (v.o) v.o.names.position.y = 0; scene.remove(v.g); v.g.traverse((m: Thing) => { if (!m.geometry) return; if (m.geometry !== crewG) m.geometry.dispose(); if (m.material !== crewM && m.material !== craneM) { if (m.material!.map && m.material!.map !== mesh) m.material!.map.dispose(); m.material!.dispose() } if (m.isInstancedMesh) m.dispose() }) }
  return { site, work, topOut, bin }
}
