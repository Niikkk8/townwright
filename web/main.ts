import * as THREE from 'three'
import { NAME } from '../brand.ts'
import { World } from './world.ts'
import { Crew, paintRGB } from './crew.ts'
import { Job, Strokes } from './job.ts'
import { Eye } from './eye.ts'
import { live, Tape, tapeIn } from './feed.ts'
import { Hud } from './hud.ts'
import { Sound } from './sound.ts'
import type { Act } from './types.ts'
import type { AgentMessage, EditMessage, LiveMessage, Message, TownMessage } from '../types/protocol.ts'
import type { Painter } from './crew.ts'

const q = new URLSearchParams(location.search), manual = q.has('manual')
const canvas = document.getElementById('view') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: manual })
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
await Promise.all(['600 40px "JetBrains Mono"', '40px "Bowlby One"', '600 16px "Familjen Grotesk"'].map((f) => document.fonts.load(f, 'Aa{}')))

const cam = new THREE.PerspectiveCamera(44, 1, 0.12, 4000), world = new World(renderer), strokes = new Strokes(world.pages.uniforms.strokes.value, paintRGB), crew = new Crew(world, strokes), eye = new Eye(cam, world), sound = new Sound(cam)
world.cam = cam
let now = 0, tape: Tape | null = null, ready = false, ratio = Math.min(devicePixelRatio, 1.5), picked: string | null = null, asked = q.get('go')
const state = { missed: 0 }
eye.onstep = () => sound.step(); crew.onland = (p) => sound.land(p.pos)

function build(town: TownMessage) { crew.reset(); strokes.reset(); world.build(town); for (const a of town.agents ?? []) apply({ type: 'agent', ...a }, true); eye.wall = null }
function apply(m: Message, instant = false) {
  if (m.type === 'town') { build(m); start(m); return }
  if (m.type === 'agent') {
    const p = crew.get(m.id, m.kind), h = m.path && world.town.get(m.path)
    p.state = m.state; p.path = m.path ?? m.soon ?? null; p.since = now
    if (m.state === 'read' && h) p.next = { house: h, t: 0 }
    else if (m.state === 'write' && h) p.next = { house: h, t: 0, quiet: true }
    else { p.next = null; if (p.look && p.look.t > 0.7) p.look = null; else if (p.look) p.look.last = true }
    if (instant && p.next && !p.house) p.born = 1
  } else if (m.type === 'leave') { if (instant) { const p = crew.list.get(m.id); if (p) { p.leave(); crew.list.delete(m.id) } } else crew.dismiss(m.id) }
  else if (m.type === 'edit') {
    const h = world.town.get(m.path) ?? world.add(m.path)
    if (!m.hunks.length) return
    const who = m.by && !m.bulk ? crew.list.get(m.by) ?? [...crew.gone].find((p) => p.id === m.by) ?? crew.get(m.by, m.by.includes('/') ? 'subagent' : 'main') : null
    const job = new Job(h, m, who ? who.tint : 0, strokes)
    if (!m.bulk) job.flag = () => { if (!h.flags!.has(job.tint)) { h.flags!.add(job.tint); h.place() } }
    if (instant || m.bulk) { crew.hurry(h, null); job.finish(now - (instant ? 60 : 0)); job.flag?.(); if (instant) { h.grown = h.H; h.place() } if (h.rows.length !== m.total) { state.missed++; console.warn('wall and file disagree', m.path, h.rows.length, m.total) } }
    else { job.total = m.total; crew.add(job, who) }
  } else if (m.type === 'gone') { const h = world.town.get(m.path); if (h) { crew.hurry(h, null); h.gone = true; world.town.delete(m.path); world.leaving.add(h) } }
  hud.people()
}
// who to watch: your pick, else whoever is painting, else whoever moved last
function director(): Painter | null {
  if (picked && crew.list.has(picked)) return crew.list.get(picked)!
  picked = null
  const l = [...crew.list.values(), ...crew.gone], cur = l.includes(eye.who!) ? eye.who : null
  if (cur && (cur.jobs.length || cur.fly || cur.idle < 1.6 && cur.house)) return cur
  return l.find((p) => p.jobs.length) ?? l.find((p) => p.fly || p.look) ?? cur ?? l[0] ?? null
}
const act: Act = {
  walk() { if (eye.mode !== 'walk') { if (eye.mode === 'follow' && eye.who?.house) eye.visit(eye.who.house, eye.who.job?.row ?? 0); else { eye.p.set(1.5, 0, 38.5); eye.yaw = 0.03; eye.pitch = 0.08; eye.lift = eye.liftTo = 0; eye.set('walk', 2.2) } } hud.enter(); if (!hud.touch) canvas.requestPointerLock?.()?.catch?.(() => {}) },
  follow(p: Painter | null = null) { picked = p?.id ?? null; eye.who = director(); eye.set('follow'); hud.enter(); document.exitPointerLock?.() },
  map() { eye.set('map'); hud.enter(); document.exitPointerLock?.() },
  visit(path, row) { const h = world.town.get(path); if (h) { eye.visit(h, row); hud.enter() } },
  seek(t) { tape!.seek(t, build); eye.who = director(); eye.cut = true }, toggle() { if (tape!.t >= tape!.end) act.seek(0); else tape!.playing = !tape!.playing },
}
const hud = new Hud({ world, crew, eye, act, sound, name: NAME, tape: () => tape, isReplay: !!document.getElementById('tape') })
function start(town: TownMessage) {
  hud.town(town)
  if (ready) return
  ready = true; document.body.classList.add('ready')
  eye.who = director()
  if (tape) { // a shared link should pay off without a click: it starts by itself, or as soon as you do
    tape.playing = false
    const go = () => { if (!document.body.classList.contains('in')) act.follow() }
    if (!asked && !eye.still) { const id = setTimeout(go, 7000); addEventListener('pointerdown', () => clearTimeout(id), { once: true }); addEventListener('keydown', () => clearTimeout(id), { once: true }) }
  }
  if (asked === 'walk') act.walk(); else if (asked === 'follow') act.follow()
}

// ---- input
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).matches('input')) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Slash') { e.preventDefault(); hud.find(true); return }
  if (e.code === 'KeyM') return act.map()
  if (e.code === 'KeyF') return act.follow()
  if (e.code === 'KeyN') return hud.mute()
  if (e.code === 'Space' && tape && !(e.target as HTMLElement).matches('button')) { e.preventDefault(); return act.toggle() }
  if (/^Digit[1-9]$/.test(e.code)) { const p = [...crew.list.values()][+e.code[5] - 1]; if (p) act.follow(p); return }
  if (/^(Key[WASDQE]|Arrow\w+|Shift\w+)$/.test(e.code)) { if (/^(Key[WASD]|Arrow)/.test(e.code) && eye.mode !== 'walk' && !(e.target as HTMLElement).matches('input')) act.walk(); eye.keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault() }
})
addEventListener('keyup', (e) => eye.keys.delete(e.code)); addEventListener('blur', () => eye.keys.clear())
let drag: { x: number; y: number; far: number } | null = null
canvas.addEventListener('pointerdown', (e) => { sound.wake(); drag = { x: e.clientX, y: e.clientY, far: 0 }; try { canvas.setPointerCapture(e.pointerId) } catch {} if (eye.mode === 'walk' && e.pointerType === 'mouse' && !document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {}) })
addEventListener('pointermove', (e) => { if (document.pointerLockElement === canvas) return eye.turn(e.movementX * 0.0021, e.movementY * 0.0021); if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy); eye.turn(dx * 0.0042 * (eye.mode === 'walk' ? -1 : 1), dy * 0.0042 * (eye.mode === 'walk' ? -1 : 1)) })
addEventListener('pointerup', (e) => { if (drag && drag.far < 6 && e.target === canvas && eye.mode === 'map') { const r = ray(e.clientX, e.clientY), h = world.hit(cam.position, r, 4000); if (h) act.visit(h.house.path) } drag = null })
canvas.addEventListener('wheel', (e) => { e.preventDefault(); eye.wheel(e.deltaY) }, { passive: false })
const ray = (x: number, y: number) => new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize()

// ---- frame
function size() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix() }
addEventListener('resize', size); size()
const held = (m: LiveMessage) => { const p = crew.list.get((m as AgentMessage).id ?? (m as EditMessage).by!); return p ? p.jobs.length > 0 || (!!p.fly && m.type !== 'agent') : m.type === 'edit' && !m.by && crew.loose.length > 0 }
let slow = 0, plate = 0
function frame(dt: number) {
  if (!ready) return
  now += dt
  tape?.update(dt, held)
  for (const p of crew.list.values()) if (p.look?.last && p.look.t > 0.7) p.look = null
  crew.hold = eye.mode === 'follow' && eye.from && eye.from.t < 0.85 ? eye.who : null // paint waits for the viewer to get there
  crew.update(dt, now); world.update(dt, now)
  if (eye.mode === 'follow') { const w = director(); if (w !== eye.who) { eye.who = w; if (!w || eye.fp.distanceTo(w.pos) > 60) eye.blend(1.5), (eye.cut = true) } }
  eye.update(dt); sound.update(dt, crew)
  if ((plate -= dt) < 0) { plate = 0.1; hud.tick() }
  renderer.render(world.scene, cam)
}
let last = performance.now()
function loop(t: number) {
  const ms = t - last; last = t
  frame(Math.min(0.05, ms / 1000))
  // drop resolution before dropping frames
  if (ready && ms < 200) { slow = slow * 0.97 + ms * 0.03; if (now > 4 && slow > 21 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.2); slow = 12; size() } }
  requestAnimationFrame(loop)
}
if (!manual) requestAnimationFrame(loop)
;(window as unknown as { town: object }).town = { frame, world, crew, eye, act, apply, state, renderer, cam, hud, get now() { return now }, get tape() { return tape }, get ratio() { return ratio } }

const t = await tapeIn(document).catch((e: unknown) => (hud.trouble('This recording is damaged.'), console.error(e), null))
if (t) { tape = new Tape(t, apply); document.body.classList.add('replay'); build(t.town); start(t.town) } else if (!document.getElementById('tape')) live({ message: (m) => apply(m), lost: () => hud.trouble('The local server stopped. Start it again and this page reconnects.'), found: () => hud.trouble('') })
