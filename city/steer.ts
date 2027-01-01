// The camera. In the air it hangs off a point in the city, the way 3D tools do it: drag to turn round what is under the
// pointer, zoom to the pointer, W A S D to move. On the street it is a first-person walk. Input moves a goal and the camera follows it, so nothing snaps,
// and any input takes over from a flight straight away.
import * as THREE from 'three'
import type { Hit, View } from './types.ts'
const PI = Math.PI, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10), near = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
const KEYS: Record<string, string> = { KeyW: 'w', KeyS: 's', KeyA: 'a', KeyD: 'd', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'q', ArrowRight: 'e', KeyQ: 'q', KeyE: 'e', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump' }
const EYE = 1.7, CLOSE = 12, calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the camera hangs: d away from a point, turned by yaw and pitch. */
interface Rig {
  x: number
  y: number
  z: number
  d: number
  yaw: number
  pitch: number
}
/** From one rig to another, or (c) along an arc between the street and the air. */
type Flight = { c?: undefined; a: Rig; b: Rig; dy: number; t: number; T: number; hump: number } | { b?: undefined; c: THREE.QuadraticBezierCurve3; a: { yaw: number; pitch: number }; t: number; T: number; y0: number; p0: number; down: boolean; v: View }
interface Drag {
  x: number
  y: number
  id: number
  turn: boolean
  deep: number
  p: THREE.Vector3
  vx: number
  vz: number
  t: number
}
interface Steered {
  cvs: HTMLCanvasElement
  cam: THREE.PerspectiveCamera
  me: { p: THREE.Vector3; yaw: number; pitch: number }
  hit(x: number, y: number): Hit | null // what is under this point of the window
  roof(x: number, z: number): number // how high a camera has to be there
  free(x: number, z: number): boolean
  walkable(x: number, z: number): boolean
  edge(): { x: number; z: number; zFar?: number }
  touched(k: 'turn' | 'move' | 'zoom'): void
  click(at: [number, number] | null, street: boolean): boolean
  open?: unknown
}

export function steering({ cvs, cam, me, hit, roof, open, free, edge, touched, click, walkable }: Steered) {
  const cur: Rig = { x: 0, y: 0, z: 0, d: 100, yaw: 0, pitch: -0.5 }, goal = { ...cur }, keys = new Set<string | undefined>(), go = { x: 0, z: 0, q: 0 }, toss = { x: 0, z: 0 }, foot = { x: 0, z: 0, y: 0, vy: 0, bob: 0 }
  let walk = false, flight: Flight | null = null, lift = 0, drag: Drag | null = null, moved = 0, hop = false, still: number = 0, tip = 0
  const copy = (a: Rig, b: Rig) => { for (const k in cur) a[k as keyof Rig] = b[k as keyof Rig] }
  // where a rig puts the camera
  const spot = (r: Rig, out: THREE.Vector3) => { const c = Math.cos(r.pitch); return out.set(r.x + Math.sin(r.yaw) * c * r.d, r.y - Math.sin(r.pitch) * r.d, r.z + Math.cos(r.yaw) * c * r.d) }
  const facing = (a: THREE.Vector3, b: THREE.Vector3) => ({ yaw: Math.atan2(a.x - b.x, a.z - b.z), pitch: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) })
  const rigOf = (v: View): Rig => { const a = v.look ? facing(v.p, v.look) : { yaw: v.yaw, pitch: v.pitch }, d = v.look ? v.p.distanceTo(v.look) : clamp(v.p.y / Math.max(0.08, -Math.sin(a.pitch)), 30, 300), c = Math.cos(a.pitch); return { d, yaw: a.yaw, pitch: a.pitch, x: v.p.x - Math.sin(a.yaw) * c * d, y: v.p.y + Math.sin(a.pitch) * d, z: v.p.z - Math.cos(a.yaw) * c * d } }
  const low = (v: View) => v.p.y < 4, rest = () => { go.x = go.z = go.q = toss.x = toss.z = 0; foot.x = foot.z = foot.vy = foot.y = 0; lift = 0 }
  const settle = () => { rest(); if (walk) return; copy(cur, rigOf({ p: me.p, yaw: me.yaw, pitch: Math.min(-0.06, me.pitch) })); copy(goal, cur) }
  function place(v: View) { flight = null; walk = low(v); const a = v.look ? facing(v.p, v.look) : v; me.p.copy(v.p); me.yaw = a.yaw; me.pitch = a.pitch; rest(); if (!walk) { copy(cur, rigOf(v)); copy(goal, cur) } }
  function fly(v: View) {
    if (walk || low(v)) { // between street and air: one arc of the whole camera
      const a = v.look ? facing(v.p, v.look) : v, from = me.p.clone(), top = Math.max(from.y, v.p.y), mid = from.clone().lerp(v.p, 0.55).setY(top * 0.72 + 6)
      flight = { c: new THREE.QuadraticBezierCurve3(from, mid, v.p.clone()), t: 0, T: clamp(0.8 + from.distanceTo(v.p) * 0.003, 0.9, 1.7), y0: me.yaw, p0: me.pitch, a, down: low(v), v }; if (!low(v)) walk = false; rest(); return
    }
    const b = rigOf(v), a = { ...cur }, way = Math.hypot(b.x - a.x, b.z - a.z), dy = turn(b.yaw - a.yaw)
    flight = { a, b, dy, t: 0, T: clamp(0.55 + way * 0.0035 + Math.abs(dy) * 0.22, 0.6, 1.5), hump: clamp(Math.log((way + 1) / (1.6 * Math.max(a.d, b.d))), 0, 0.8) }; go.x = go.z = go.q = toss.x = toss.z = 0
  }
  const grab = () => { if (flight?.c) return false; if (flight) { flight = null; copy(goal, cur) } still = 0; return true } // take over
  const spin = (dyaw: number, dpitch: number, p: THREE.Vector3) => { const c = Math.cos(dyaw), s = Math.sin(dyaw), x = goal.x - p.x, z = goal.z - p.z; goal.x = p.x + x * c + z * s; goal.z = p.z + z * c - x * s; goal.yaw += dyaw; goal.pitch = clamp(goal.pitch + dpitch, -1.5, -0.1) }
  const inside = () => { const e = edge(); goal.x = clamp(goal.x, -e.x, e.x); goal.z = clamp(goal.z, -e.z, e.zFar ?? e.z) }
  const look = (dx: number, dy: number, k: number) => { me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k, -1.35, 1.4) }
  const lock = () => { try { cvs.requestPointerLock?.()?.catch?.(() => {}) } catch { /* the page works without it: drag to look */ } }

  const above = () => { if (walk || !grab()) return; touched('turn'); if (goal.pitch < -1.3) goal.pitch = -0.55; else { goal.pitch = -1.5; goal.yaw -= turn(goal.yaw) } }

  cvs.addEventListener('contextmenu', (e) => e.preventDefault())
  cvs.addEventListener('pointerdown', (e) => {
    if (document.pointerLockElement === cvs) return; cvs.setPointerCapture(e.pointerId); moved = 0; const h = hit(e.clientX, e.clientY), deep = clamp(h ? h.d : 260, 14, 420)
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, turn: e.button === 0 && !e.shiftKey, // a plain drag turns, the way every 3D viewer does it. Right or Shift moves
       deep, p: h && h.d < 420 ? h.p.clone() : new THREE.Vector3(goal.x, goal.y, goal.z), vx: 0, vz: 0, t: e.timeStamp }; toss.x = toss.z = 0
  })
  cvs.addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === cvs) { if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) look(e.movementX, e.movementY, 0.0021); return }
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; drag.x = e.clientX; drag.y = e.clientY; if (!grab()) return
    if (walk) return look(-dx, -dy, 0.0034)
    touched(drag.turn ? 'turn' : 'move'); cvs.style.cursor = drag.turn ? 'grabbing' : 'move'
    if (drag.turn) return spin(-dx * 0.0052, -dy * 0.0042, drag.p)
    const s = (2 * Math.tan((cam.fov * PI) / 360) * drag.deep) / innerHeight, up = s / clamp(-Math.sin(goal.pitch), 0.32, 1), sn = Math.sin(goal.yaw), cs = Math.cos(goal.yaw), mx = -cs * dx * s - sn * dy * up, mz = sn * dx * s - cs * dy * up
    goal.x += mx; goal.z += mz; inside(); const dt = Math.max(4, e.timeStamp - drag.t) / 1000, k = near(18, dt); drag.t = e.timeStamp; drag.vx += (mx / dt - drag.vx) * k; drag.vz += (mz / dt - drag.vz) * k
  })
  const drop = (e: PointerEvent) => { if (!drag) return; const d = drag; drag = null; cvs.style.cursor = ''; if (moved < 5) return; if (!d.turn && !walk && e.timeStamp - d.t < 70 && !calm) { const v = Math.hypot(d.vx, d.vz), m = Math.min(1, (goal.d * 2.2) / (v || 1)); toss.x = d.vx * m; toss.z = d.vz * m } }
  cvs.addEventListener('pointerup', (e) => { const c = moved < 5; if (document.pointerLockElement === cvs) return click(null, true); if (!drag) return; drop(e); if (!c || e.button !== 0) return; if (walk && !flight) { if (!click([e.clientX, e.clientY], true)) lock() } else click([e.clientX, e.clientY], false) })
  cvs.addEventListener('pointercancel', drop)
  cvs.addEventListener('dblclick', (e) => { if (walk) return; const h = hit(e.clientX, e.clientY); if (h && !h.f && walkable(h.p.x, h.p.z)) { touched('move'); fly({ p: new THREE.Vector3(h.p.x, EYE, h.p.z), yaw: cur.yaw, pitch: 0.06 }) } })
  cvs.addEventListener('wheel', (e) => {
    e.preventDefault(); if (flight?.c) return; const n = clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -240, 240); if (walk) { if (n > 20) rise(); return }
    if (!grab()) return; touched('zoom'); const h = hit(e.clientX, e.clientY), d = clamp(goal.d * Math.exp(n * (e.ctrlKey ? 0.009 : 0.0016)), CLOSE, 620), k = d / goal.d; goal.d = d; if (h && h.d < 900) { goal.x = h.p.x + (goal.x - h.p.x) * k; goal.y = Math.max(0, h.p.y + (goal.y - h.p.y) * k); goal.z = h.p.z + (goal.z - h.p.z) * k } inside()
  }, { passive: false })
  const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA)$/.test((e.target as Element).tagName)
  addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (!k || e.ctrlKey || e.metaKey || typing(e) || (e.code.startsWith('Arrow') && (e.target as Element).closest?.('#page'))) return; if (e.code === 'Space') { if (!walk) return; e.preventDefault(); if (!e.repeat) hop = true } if (walk && e.code === 'KeyE') { if (!e.repeat) click(null, true); return } keys.add(k); if (k !== 'run' && k !== 'jump' && grab()) touched('wasd'.includes(k) ? 'move' : 'turn') })
  addEventListener('keyup', (e) => keys.delete(KEYS[e.code])); addEventListener('blur', () => keys.clear())
  const rise = () => { document.exitPointerLock?.(); const y = me.yaw; fly({ p: new THREE.Vector3(me.p.x + Math.sin(y) * 48, Math.max(46, roof(me.p.x + Math.sin(y) * 48, me.p.z + Math.cos(y) * 48) + 12), me.p.z + Math.cos(y) * 48), look: new THREE.Vector3(me.p.x, 4, me.p.z) }) }

  function step(dt: number) {
    const ax = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), az = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), n = ax && az ? Math.SQRT1_2 : 1, qe = ((keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0)) * 1.5, ud = ((keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0)) * 0.9; go.q += (qe - go.q) * near(8, dt); tip += (ud - tip) * near(8, dt); still = drag || keys.size || flight ? 0 : still + dt
    if (flight) {
      const f = flight; f.t = Math.min(1, f.t + dt / f.T); const u = ease(f.t)
      if (f.c) { f.c.getPoint(u, me.p); me.yaw = f.y0 + turn(f.a.yaw - f.y0) * u; me.pitch = f.p0 + (f.a.pitch - f.p0) * u; if (f.t >= 1) { flight = null; walk = f.down; if (walk) rest(); else { copy(cur, rigOf(f.v)); cur.yaw = me.yaw + turn(cur.yaw - me.yaw); copy(goal, cur); rest() } } return }
      for (const k of ['x', 'y', 'z', 'pitch'] as const) cur[k] = f.a[k] + (f.b[k] - f.a[k]) * u
      cur.yaw = f.a.yaw + f.dy * u; cur.d = Math.exp(Math.log(f.a.d) + Math.log(f.b.d / f.a.d) * u + Math.sin(u * PI) * f.hump); copy(goal, cur); if (f.t >= 1) flight = null
    } else if (walk) {
      me.yaw += go.q * dt; me.pitch = clamp(me.pitch + tip * dt, -1.35, 1.4)
      const sp = (keys.has('run') ? 12 : 6) * n, s = Math.sin(me.yaw), c = Math.cos(me.yaw), k = near(ax || az ? 9 : 12, dt); foot.x += ((-s * az + c * ax) * sp - foot.x) * k; foot.z += ((-c * az - s * ax) * sp - foot.z) * k
      const nx = me.p.x + foot.x * dt, nz = me.p.z + foot.z * dt; if (free(nx, me.p.z)) me.p.x = nx; else foot.x = 0; if (free(me.p.x, nz)) me.p.z = nz; else foot.z = 0
      if ((hop || keys.has('jump')) && foot.y <= 0) foot.vy = 6.4; hop = false; foot.vy -= 19 * dt; foot.y = Math.max(0, foot.y + foot.vy * dt); if (foot.y === 0) foot.vy = Math.max(0, foot.vy); const v = Math.hypot(foot.x, foot.z); foot.bob += v * dt * 1.55; me.p.y = EYE + foot.y + (calm || foot.y ? 0 : Math.sin(foot.bob) * 0.035 * Math.min(1, v / 5)); return
    } else {
      const sp = clamp(goal.d * 0.85, 26, 190) * (keys.has('run') ? 2.1 : 1) * n, s = Math.sin(goal.yaw), c = Math.cos(goal.yaw), k = near(ax || az ? 7 : 6, dt); go.x += ((-s * az + c * ax) * sp - go.x) * k; go.z += ((-c * az - s * ax) * sp - go.z) * k;
      goal.x += (go.x + toss.x) * dt; goal.z += (go.z + toss.z) * dt; goal.yaw += go.q * dt; goal.pitch = clamp(goal.pitch + tip * dt, -1.5, Math.max(-0.1, goal.pitch)); const f = Math.exp(-3.6 * dt); toss.x *= f; toss.z *= f; inside()
      const r = near(drag ? 26 : 13, dt); for (const i of ['x', 'y', 'z', 'yaw', 'pitch'] as const) cur[i] += (goal[i] - cur[i]) * r; cur.d *= Math.exp(Math.log(goal.d / cur.d) * near(11, dt))
    }
    // over the roofs, not through them: it starts to climb before it gets there
    const p = spot(cur, me.p), vx = go.x + toss.x, vz = go.z + toss.z; let want = 5; for (const t of [0, 0.22, 0.45]) want = Math.max(want, roof(p.x + vx * t, p.z + vz * t)); const up = Math.max(0, want - p.y); lift += (up - lift) * near(up > lift ? 9 : 2.6, dt); p.y += lift; me.yaw = cur.yaw; me.pitch = cur.pitch
  }
  const pan = (x: number, z: number) => { if (walk) return rise(); if (!grab()) return; goal.x = x; goal.z = z; goal.y = Math.min(goal.y, 6); inside() }, zoom = (k: number) => { if (walk) return k > 1 ? rise() : null; if (grab()) goal.d = clamp(goal.d * k, CLOSE, 620) }
  return { pan, zoom, above, get pivot() { return drag?.turn && moved > 4 && !walk ? drag.p : null }, at: () => (walk ? me.p : cur), place, fly, step, rise, lock, settle, // keeps looking at something that moves up or down, also while flying to it
    ride: (y: number, dt: number) => { if (walk || drag) return; if (flight) { if (flight.b) flight.b.y = y } else goal.y += (y - goal.y) * near(3, dt) }, drift: (a: number) => { if (!drag && !flight) { goal.yaw -= a; cur.yaw -= a } }, get walk() { return walk }, get flying() { return !!flight }, get dragging() { return !!drag && moved > 4 }, get still() { return still }, get running() { return walk && keys.has('run') && Math.hypot(foot.x, foot.z) > 8 } }
}
