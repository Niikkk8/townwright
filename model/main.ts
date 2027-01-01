import * as THREE from 'three'
import { NAME, SLUG } from '../brand.ts'
import { live, Tape, tapeIn } from '../web/feed.ts'
import { Cam } from './cam.ts'
import { Guide } from './guide.ts'
import { Life } from './life.ts'
import { post } from './post.ts'
import { Light, SKY, uni, white } from './light.ts'
import { Share } from './share.ts'
import { Sound } from './sound.ts'
import { Town } from './town.ts'
import type { Agent } from './life.ts'
import type { Folder, House } from './types.ts'
import type { AgentMessage, EditMessage, LiveMessage, Message, TownMessage } from '../types/protocol.ts'
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, q = new URLSearchParams(location.search), manual = q.has('manual'), canvas = $<HTMLCanvasElement>('view'), count = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`
await Promise.all(['600 40px "JetBrains Mono"', '600 16px "Familjen Grotesk"'].map((f) => document.fonts.load(f, 'Aa{}')))
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: manual }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.98
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(37, 1, 0.3, 900), light = new Light(renderer, scene), town = new Town(renderer, scene), life = new Life(scene, town), eye = new Cam(cam, town), lens = post(renderer, scene, cam), paint = () => lens.draw(); cam.layers.enable(1); cam.layers.enable(2); light.sun.shadow.camera.layers.enable(2)
// sea: paler and foaming at the shore, moving ripples further out, the sun caught on their faces
const SEA = `float sh = max(hmap(2, vP.xz), hmap(1, vP.xz)), nzz = texture2D(nz, vP.xz * .018 + now * vec2(.006, .003)).g, shore = smoothstep(-1., -.1, sh);
  vec3 w = mix(deep * .84, shoal, shore * .85 + (nzz - .5) * .22);
  vec2 a = vP.xz * .045 + now * vec2(.011, .007), b = vP.xz * .11 - now * vec2(.009, .016);
  float h = texture2D(nz, a).g + texture2D(nz, b).g * .6, hx = texture2D(nz, a + vec2(.012, 0.)).g + texture2D(nz, b + vec2(.012, 0.)).g * .6, hz = texture2D(nz, a + vec2(0., .012)).g + texture2D(nz, b + vec2(0., .012)).g * .6;
  vec3 up = normalize(vec3((h - hx) * 2.4, 1., (h - hz) * 2.4)), eyeDir = normalize(cameraPosition - vP);
  float calm = smoothstep(.15, 1.6, fwidth(vP.x)); wn = normalize(mix(up, vec3(0., 1., 0.), calm * .85)); rough = mix(.09, .34, calm); // the sky and the sun show in it
  float ring = fract(shore * 2.6 - now * .11 + nzz * .7), foam = smoothstep(.80, .93, ring) * smoothstep(.02, .2, shore) * (1. - shore * .45);
  diffuseColor.rgb = mix(w * .62, vec3(.93), foam * .75); rough = mix(rough, .9, foam);`
const sea = new THREE.Mesh(new THREE.CircleGeometry(2600, 64).rotateX(-Math.PI / 2), white({ color: 0xffffff, common: '', front: SEA })); sea.position.y = -1; sea.receiveShadow = true; scene.add(sea)
const live0 = !$('tape'), slot = () => SLUG + ':' + town.name, keep = () => { try { return live0 ? localStorage.getItem(slot()) : null } catch { return null } }, store = () => { try { localStorage.setItem(slot(), town.save()) } catch {} }
let now = 0, tape: Tape | null = null, guide: Guide | null = null, dusk = 0, when = 0, sound = new Sound(), ready = false, ratio = Math.min(devicePixelRatio, 1.5), picked: string | null = null
let stale = false
const state = { missed: 0 }, born = new Map<string, number>()
function build(t: TownMessage) { share?.reset(); born.clear(); for (const f of t.files) if (f.born) born.set(f.path, f.born); town.name = t.name; now = 0; uni.now.value = 0; town.build(t, keep()); life.build(); guide!.build(); if (live0) store(); life.lens = cam.position; light.area(town.plan.w + 20, town.plan.d + 20); light.half = 0; light.fine = (on) => { for (const p of town.lines.values()) p.m.castShadow = on; for (const t of town.trim.values()) t.deco.m.castShadow = on }; const far = Math.max(town.plan.w, town.plan.d); const tall = Math.max(1, 1.5 / (innerWidth / innerHeight)); (scene.fog as THREE.Fog).near = far * 1.2 * tall; (scene.fog as THREE.Fog).far = far * 5 * tall; cam.far = Math.max(900, far * 5 * tall); size(); for (const a of t.agents ?? []) apply({ type: 'agent', ...a }, true); eye.who = null }
function apply(m: Message, instant = false) {
  if (m.type === 'town') { build(m); start(m); return }
  if (m.type === 'agent') { const a = life.get(m.id, m.kind), b = m.path && town.houses.get(m.path); a.state = m.state; a.path = m.path ?? m.soon ?? null; a.since = now; if (m.state === 'read' && b && !a.jobs.length) { if (a.house && a.house !== b) a.house.scan = -1; a.house = b; a.scan = 0; a.last = false } else if (a.house) a.last = true }
  else if (m.type === 'leave') life.leave(m.id, instant)
  else if (m.type === 'edit') { stale = true;
    if (!m.hunks.length) return; if (!m.bulk) share.edit(m.path, m.hunks, m.by ? life.list.get(m.by)?.tag.textContent ?? 'an agent' : 'you or a tool'); if (!born.has(m.path)) born.set(m.path, Date.now() / 1000 | 0); const had = town.houses.has(m.path), b = town.houses.get(m.path) ?? town.add(m.path, m.total); if (!had && live0) store(); if (!b) return state.missed++
    if (!m.bulk) b.changed = true; const who = m.by && !m.bulk ? life.list.get(m.by) ?? [...life.gone].find((a) => a.id === m.by) ?? life.get(m.by) : null; if (instant || m.bulk) life.hurry(b, now)
    const j = life.job(b, m, who); if (instant || m.bulk) { j.finish(town, now - (instant ? 30 : 0)); b.grown = instant ? 1 : b.grown; if (b.rows.length !== m.total) { state.missed++; console.warn('town and file disagree', m.path) } if (who) who.jobs.pop(); else life.loose.pop() } else j.total = m.total
  } else if (m.type === 'gone') { stale = true; share.gone(m.path); const b = town.houses.get(m.path); if (b) { life.hurry(b, now); for (const a of life.list.values()) { a.jobs = a.jobs.filter((j) => j.b !== b); if (a.house === b) a.house = null } town.remove(m.path) } }
}
const share = new Share({ town, born, eye, canvas, renderer, scene, cam, draw: paint, size: () => size(), visit: (path) => { const b = town.houses.get(path); if (b) act.visit(b, b.high) } })
guide = new Guide(town, cam, { map: () => act.map(), folder: (n: Folder) => act.folder(n), visit: (b: House, y: number) => act.visit(b, y) })
function time(t: number, snap?: boolean) { when = t; document.body.classList.toggle('night', t === 2); $('night').textContent = ['Day', 'Dusk', 'Night'][t]; if (snap) light.sky((dusk = t)) }
function director() { // who to watch: your pick, else whoever is building, else whoever is reading
  if (picked && life.list.has(picked)) return life.list.get(picked); picked = null
  const l = [...life.list.values(), ...life.gone], c = l.includes(eye.who!) ? eye.who : null; if (c?.jobs.length || (c && eye.age < 5)) return c
  return l.find((a) => a.jobs.length) ?? (c?.fly || c?.house ? c : null) ?? l.find((a) => a.house) ?? c ?? l[0] ?? null
}
const act = {
  follow(a?: Agent) { share.stop(); picked = a?.id ?? null; eye.set('follow'); eye.visit = null; enter() }, map() { share.stop(); eye.set('map'); eye.visit = null; enter() },
  free() { share.stop(); eye.set('free'); enter() }, folder(n: Folder) { share.stop(); if (!n.depth && !n.files.length) return act.map(); eye.set('map'); eye.visit = { n }; enter() }, visit(b: House, y: number) { share.stop(); eye.set('map'); eye.visit = { b, y: Math.min(b.high - 1.5, Math.max(1.4, y)) }; enter() },
  seek(t: number) { share.stop(); tape!.seek(t, build); eye.who = director()! }, toggle() { if (tape!.t >= tape!.end) act.seek(0); else tape!.playing = !tape!.playing },
}
const enter = () => { document.body.classList.add('in'); if (tape && tape.t === 0) tape.playing = true }
function start(t: TownMessage) {
  $('name').textContent = t.name; document.title = `${t.name} in ${NAME}`; $('lead').textContent = tally()
  if (tape) { $<HTMLInputElement>('bar').max = String(tape.end); $('ticks').replaceChildren(...tape.events.filter((e) => e.m.type === 'edit').map((e) => { const i = document.createElement('i'); i.style.left = (e.at / tape!.end) * 100 + '%'; return i })) }
  if (ready) return; ready = true; document.body.classList.add('ready'); eye.cut = true
  if (tape) { tape.playing = false; if (!manual) setTimeout(() => document.body.classList.contains('in') || act.follow(), 5500) }
}
const SAY: Record<string, string> = { read: 'reading', write: 'writing', run: 'running a command', think: 'thinking', done: 'finished' }, rows = new Map<Agent, HTMLButtonElement>()
const tally = () => `${count(town.houses.size, 'file')}, ${count([...town.houses.values()].reduce((s, b) => s + b.rows.length, 0), 'line')} of code`
function caption() { // who is doing what, large enough to read in a small video
  const a = eye.mode === 'follow' && !eye.visit ? eye.who : null, j = a?.job, e = $('say'), was = a?.said && now - a.said.at < 4 ? a.said : null, b = j?.b ?? a?.house ?? was?.b; e.hidden = !b; if (!b) return
  const done = !j && !a!.house, n = j ? j.m.hunks.slice(0, j.i).reduce((s, h) => s + h.add.length, 0) + j.k : done ? was!.n : 0; if (j) a.said = { b: j.b, n, at: now }
  e.children[0].textContent = a!.tag.textContent; e.children[1].textContent = j ? (j.m.created ? 'is creating' : 'is writing') : done ? 'wrote' : 'is reading'; e.children[2].textContent = b.path.split('/').pop()!; e.children[3].textContent = n ? `+${count(n, 'line')}` : ''
}
function hud() {
  if (stale || $('lead').textContent === '') { stale = life.busyNow; $('lead').textContent = tally(); const n = guide!.tally(); $('fresh').hidden = !!tape || !n; $('fresh').textContent = `${n} new ${n === 1 ? 'folder' : 'folders'}. Rebuild the town` }
  const mode = eye.visit ? 'visit' : eye.mode; if (document.body.dataset.mode !== mode) { document.body.dataset.mode = mode; size() } caption(); for (const b of document.querySelectorAll<HTMLElement>('[data-do]')) b.setAttribute('aria-pressed', String(b.dataset.do === eye.mode && !eye.visit))
  for (const [a, r] of rows) if (life.list.get(a.id) !== a) { r.remove(); rows.delete(a) }
  for (const a of life.list.values()) { let r = rows.get(a); if (!r) { r = document.createElement('button'); r.append(document.createElement('b'), document.createElement('span')); r.firstChild!.textContent = a.tag.textContent; r.onclick = () => act.follow(a); $('crew').append(r); rows.set(a, r) } const f = (a.job?.b.path ?? a.house?.path ?? '').split('/').pop(), s = a.job ? `writing ${f}` : a.house ? `reading ${f}` : a.state === 'write' ? 'thinking' : SAY[a.state] ?? a.state; if (r.lastChild!.textContent !== s) r.lastChild!.textContent = s; r.classList.toggle('on', eye.mode === 'follow' && eye.who === a) }
  share.list(); guide!.tick({ who: eye.mode === 'follow' ? eye.who : null, visit: eye.visit, agents: [...life.list.values()] })
  if (tape) { if (document.activeElement !== $('bar') || tape.playing) $<HTMLInputElement>('bar').value = String(tape.t); $('play').textContent = tape.playing ? 'Pause' : tape.t >= tape.end ? 'Again' : 'Play' }
}
const V = new THREE.Vector3(), tags = () => { for (const a of [...life.list.values(), ...life.gone]) { V.copy(a.o.position); V.y += 2.25; const d = V.distanceTo(cam.position); V.project(cam); const on = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1 && !a.gone; a.tag.style.opacity = String(on ? 1 : 0); if (on) a.tag.style.transform = `translate(-50%, -100%) translate(${((V.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - V.y) / 2 * innerHeight).toFixed(1)}px) scale(${Math.min(1, Math.max(0.72, 26 / d)).toFixed(3)})` } }

for (const b of document.querySelectorAll<HTMLElement>('[data-do]')) b.onclick = () => act[b.dataset.do as 'follow' | 'map' | 'free']()
$('grow').onclick = () => (share.grow ? share.stop() : share.start()); $('film').onclick = () => share.start(true); $('card').onclick = () => share.postcard()
$('night').onclick = () => time((when + 1) % 3); $('sound').onclick = () => { const on = sound.toggle(); $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? 'Sound on' : 'Sound' }; $('sideb').onclick = () => { document.body.classList.toggle('showside'); guide.draw() }; canvas.addEventListener('pointerleave', () => { point = null; guide.hover(null) })
const lamps = () => { const L = uni.lamps.value, a = [...life.list.values()].slice(0, 4), y = cam.position.y - town.groundAt(cam.position.x, cam.position.z); for (let i = 0; i < 4; i++) a[i] ? L[i].set(a[i].o.position.x - 1.2, a[i].o.position.y + 2.2, a[i].o.position.z + 2.4, 13) : L[i].set(0, -99, 0, 0); L[4].set(cam.position.x, cam.position.y + 1.5, cam.position.z, y < 40 ? 17 : 0) }
$('fresh').onclick = () => location.reload(); $('play').onclick = () => act.toggle(); $('bar').oninput = (e) => act.seek(+(e.target as HTMLInputElement).value)
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyG') return share.grow ? share.stop() : share.start(); if (e.code === 'KeyP') return share.postcard(); if (e.code === 'Escape') return share.stop(); if (e.code === 'KeyF') return act.follow(); if (e.code === 'KeyM') return act.map(); if (e.code === 'KeyN') return time((when + 1) % 3); if (e.code === 'Space' && tape && !(e.target as HTMLElement).matches('button')) { e.preventDefault(); return act.toggle() } if (/^(Key[WASDQE]|Arrow\w+|Shift\w+)$/.test(e.code) && !(e.target as HTMLElement).matches('input')) { if (!e.code.startsWith('Shift')) { if (eye.mode !== 'free' || eye.visit) act.free(); e.preventDefault() } eye.keys.add(e.code) } })
addEventListener('keyup', (e) => (e.key === 'Meta' ? eye.keys.clear() : eye.keys.delete(e.code))); addEventListener('blur', () => eye.keys.clear())
const ray = (e: { clientX: number; clientY: number }) => V.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize(), touch = new Map<number, PointerEvent>(); let point: PointerEvent | null = null, drag: { far: number } | null = null, pinch = 0
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, e); drag = { far: 0 }; pinch = 0 })
canvas.addEventListener('pointermove', (e) => { const o = touch.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') point = e; return } const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; touch.set(e.pointerId, e); drag!.far += Math.abs(dx) + Math.abs(dy); if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) wheel((pinch - d) * 4); pinch = d; return } if (drag!.far < 6) return
  if (eye.mode === 'map' && !eye.visit) { eye.az -= dx * 0.005; eye.el = Math.min(1.35, Math.max(0.12, eye.el + dy * 0.004)) } else { if (eye.mode !== 'free' || eye.visit) act.free(); eye.yaw += dx * 0.0032; eye.pitch = Math.min(1.4, Math.max(-1.4, eye.pitch + dy * 0.0032)) } })
canvas.addEventListener('pointerup', (e) => { touch.delete(e.pointerId); if (drag?.far! < 6) { const h = town.hit(cam.position, ray(e).clone()); const o = town.folderOn(cam.position, ray(e).clone()); if (h) act.visit(h.b, h.p.y - h.b.lot.y); else if (o && o.n.depth) act.folder(o.n) } }); canvas.addEventListener('pointercancel', (e) => touch.delete(e.pointerId))
const wheel = (d: number) => { if (eye.mode === 'map' && !eye.visit) eye.zoom = Math.min(1.7, Math.max(0.28, eye.zoom * Math.exp(d * 0.001))); else { if (eye.mode !== 'free' || eye.visit) act.free(); cam.getWorldDirection(V); eye.pv.addScaledVector(V, -d * 0.12 * (0.4 + Math.min(4, eye.p.y / 20))); eye.boost = 0 } }
canvas.addEventListener('wheel', (e) => { e.preventDefault(); wheel(e.deltaY) }, { passive: false })
function size() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); lens.size(innerWidth, innerHeight, ratio); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 50 : 37; const r = guide?.room() ?? 0; eye.room = (innerWidth - r) / innerHeight; if (r) cam.setViewOffset(innerWidth, innerHeight, r / 2, 0, innerWidth, innerHeight); else cam.clearViewOffset(); cam.updateProjectionMatrix() }
addEventListener('resize', size); size()
const held = (m: LiveMessage) => { const a = life.list.get((m as AgentMessage).id ?? (m as EditMessage).by); return a ? a.jobs.length > 0 || (!!a.fly && m.type !== 'agent') || (m.type === 'edit' && !!a.fly) || (m.type === 'agent' && m.state === 'read' && !!m.path && !!a.house && a.scan < 0.9) : m.type === 'edit' && !m.by && life.loose.length > 0 }
let slow = 12, tick = 0
function frame(dt: number, draw = true) {
  if (!ready) return; now += dt; uni.now.value = now; if (!share.grow) tape?.update(dt, held); share.update(dt)
  if (eye.mode === 'follow') { const w = director(); if (w !== eye.who) { eye.who = w!; eye.age = 0 } const a = eye.who; if (a) a.wait = a.job && !a.fly && !a.job.i && !a.job.k ? (a.wait ?? 0) + dt : 0; if (a) a.hold = a.wait! < 6 && a.job && !a.fly && !a.job.i && !a.job.k && eye.p.distanceTo(a.p) > 9 ? 1 : 0 } else for (const a of life.list.values()) a.hold = 0
  town.lit = false; life.update(dt, now); eye.update(dt); town.flush(); if (town.lit) light.dirty = true
  light.update(cam, eye.t, true); if ((tick += dt) > 0.12) { tick = 0; if (point) { const r = ray(point).clone(), h = town.hit(cam.position, r), o = h ? { n: town.folderOf(h.b.path) } : town.folderOn(cam.position, r), low = cam.position.y - town.groundAt(cam.position.x, cam.position.z) < 13; guide!.hover(low ? null : o?.n ?? null, 'town', h?.b ?? null); point = null } hud() }
  if (dusk !== when) { dusk += Math.sign(when - dusk) * Math.min(Math.abs(when - dusk), dt / 2.2); light.sky(dusk) } if (dusk) lamps(); sound.tick(now, life.busyNow, dusk / 2)
 if (draw) { town.detail(cam, (innerHeight * ratio) / (2 * Math.tan((cam.fov * Math.PI) / 360))); guide!.frame(dt); paint(); share.drawn(); tags() }
}
let last = performance.now()
const loop = (t: number) => { const ms = t - last; last = t; frame(Math.min(0.05, ms / 1000)); if (ready && ms < 70 && now > 3) { slow = slow * 0.98 + ms * 0.02; if (now > 6 && slow > 21 && ratio > 0.75) { ratio = Math.max(0.75, ratio - 0.15); slow = 12; size() } } requestAnimationFrame(loop) }
if (!manual) requestAnimationFrame(loop)
light.sky(0)
// for the tests, and for looking around in the console
;(window as unknown as { town: object }).town = { share, born, guide, time, sound, store, frame, town, life, eye, act, apply, state, light, renderer, cam, scene, get now() { return now }, get tape() { return tape }, get ratio() { return ratio } }
const t = await tapeIn(document)
if (t) { tape = new Tape(t, apply); document.body.classList.add('replay'); build(t.town); start(t.town) } else live({ message: (m) => apply(m), lost: () => { $('trouble').hidden = false }, found: () => { $('trouble').hidden = true } })
