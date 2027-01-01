// The stage: watch your agents write, and read the code while they do.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { LOOK } from './look.ts'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { live, Tape, tapeIn } from '../web/feed.ts'
import { Bot, COLOURS, loadBot } from './bots.ts'
import { Camera } from './camera.ts'
import { hud } from './hud.ts'
import { Fx } from './fx.ts'
import { Links } from './links.ts'
import { Traffic, Workers, ground, sky } from './life.ts'
import { WIDE } from './screens.ts'
import { title } from './blocks.ts'
import { sounds } from './sound.ts'
import { Drawing, Typing, World } from './world.ts'
import { Ink } from './ink.ts'
import { Fill } from './fill.ts'
import { Letters } from './letters.ts'
import { Paper } from './paper.ts'
import * as facts from './facts.ts'
import { Dividers } from './dividers.ts'
import { Works } from './works.ts'
import { Entourage } from './entourage.ts'
import { Idle } from './idle.ts'
import { Wreck } from './wreck.ts'
import type { Actor, ActorBody, Building, Crew, Ctx, Floor, Listeners, News, OnStage, Reach, Shelf, Tell } from './types.ts'
import type { Agent, AgentMessage, EditMessage, Message, TownMessage } from '../types/protocol.ts'
import type { Kit } from './world.ts'

const view = document.getElementById('view') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color(LOOK.fog)
scene.fog = LOOK.draft ? null : new THREE.Fog(LOOK.fog, 60, 190) // the sheet has edges, and beyond them is the desk
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = LOOK.env
renderer.toneMappingExposure = LOOK.exposure
scene.add(new THREE.HemisphereLight(LOOK.hemi[0], LOOK.hemi[1], LOOK.hemi[2]))
const key = new THREE.DirectionalLight(LOOK.key[0], LOOK.key[1]); key.position.set(...LOOK.key[2]).multiplyScalar(6); scene.add(key)
if (LOOK.shadows) { // one still sun, one shadow map over the whole floor
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0004
  Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 220 })
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: LOOK.shadows, depthWrite: false }))
  catcher.position.y = 0.006; catcher.receiveShadow = true; scene.add(catcher)
}
const rim = new THREE.DirectionalLight('#6d8dff', 1.1); rim.position.set(5, 3, -8); scene.add(rim)
const eye = new THREE.PerspectiveCamera(42, 1, 0.1, 600)
let glow: EffectComposer | null = null
if (LOOK.bloom) {
  glow = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }))
  glow.addPass(new RenderPass(scene, eye)); glow.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), LOOK.bloom, 0.55, 0.62)); glow.addPass(new OutputPass())
}

const old = LOOK.draft ? null : { sky: sky(scene), ground: ground(scene), traffic: new Traffic(scene), workers: new Workers(scene) }
let clock = 0

await Promise.all(['600 24px "JetBrains Mono"', '400 24px "Familjen Grotesk"', '700 24px "Familjen Grotesk"', ...(LOOK.draft ? [`400 24px "${LOOK.face}"`] : [])].map((f) => document.fonts.load(f)))
const robot = LOOK.draft ? null : await loadBot()
// the drawing: three batches that hold every line, wash and letter, and the sheet they are on
const ink = LOOK.draft ? new Ink(scene) : null, fill = ink && new Fill(scene, ink), letters = ink && new Letters(scene, ink), paper = ink && new Paper(scene, ink, letters!)
if (LOOK.draft) document.body.classList.add('draft')
const fx = new Fx(scene), links = new Links(scene, ink, letters), sound = sounds()
document.getElementById('sound')!.addEventListener('click', (e) => (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(sound.toggle())))
const above = (v: THREE.Vector3, y = 1) => v.clone().setY(v.y + y)
const short = (p: string) => p.slice(p.lastIndexOf('/') + 1)
let lastWriter: Actor | null = null
const changed = new Map<string, number>() // path -> lines added since the page opened

let world: Drawing | null = null
const agents = new Map<string, Actor>() // by id
const ui = hud({ pick: (id) => cam.follow(id), mode: (m) => (m === 'walk' ? cam.walkTo(cam.at.x, cam.at.z, cam.file ?? (cam.mode === 'overview' ? cam.main() : null)) : cam.set(m)), goto: (f: Building) => cam.focus(f), at: (x, z) => cam.walkTo(x, z) })
const cam = new Camera(eye, view, () => world, agents, ui)
cam.fog = scene.fog
// what works, walks and idles on the drawing. They hear of everything that happens through on[name](data).
const ctx = { scene, eye, renderer, ink, fill, letters, paper, links, agents, cam, ui, fx, sound, facts, world: () => world, busy: () => [...agents.values()].some((a) => !a.gone && a.state !== 'done') } as Ctx // only the drawing has a crew, and only there is all of this made
const crew: Crew[] = LOOK.draft ? [new Works(ctx), new Entourage(ctx), new Idle(ctx)] : []
ctx.works = crew[0] as Works
const wreck = LOOK.draft ? new Wreck(ctx) : null
if (wreck) crew.push(wreck)
// X: knock down what is pointed at, stood in front of or being read, or else the file most others lean on. X again: put it back
function knock() {
  if (!wreck || !world || world.now < 5) return
  if (wreck.active) return wreck.stop()
  if ([...world.files.values()].some((f) => f.typing)) return ui.say('Wait for the writing to finish', '#ffb020')
  const f = cam.over ?? (cam.mode === 'read' ? cam.file : cam.mode === 'walk' ? cam.facing : null) ?? cam.main()
  if (cam.mode === 'read') cam.walkTo(0, 0, f)
  wreck.start(f!)
}
cam.knock = knock; for (const id of ['knock', 'mend']) document.getElementById(id)!.addEventListener('click', (e) => { knock(); (e.currentTarget as HTMLElement).blur() })
const tell: Tell = <K extends keyof News>(name: K, data: News[K]) => { if (LOOK.draft) for (const c of [...crew, ui]) (c.on as Listeners | undefined)?.[name]?.(data) }
const Body = (LOOK.draft ? Dividers : Bot) as new (source: THREE.Object3D | null, scene: THREE.Scene, colour: string, start: THREE.Vector3, parent?: { root: { position: THREE.Vector3 } } | null) => ActorBody
const show = LOOK.draft ? null : fx // the beams, rings and shards of the other looks
const edits = new Map<string, { n: number; plus: number; minus: number }>() // path -> what was written there since the page opened

const NAMES: Record<string, string> = { main: 'Claude', 'general-purpose': 'Helper' }
const nameOf = (kind: string) => {
  const base = NAMES[kind] ?? kind, same = [...agents.values()].filter((a) => a.kind === kind).length
  return same ? `${base} ${same + 1}` : base
}
function agent(m: Agent) {
  if (!world) return
  let a = agents.get(m.id)
  if (!a) {
    const colour = COLOURS[agents.size % COLOURS.length]
    const boss = m.id.includes('/') ? agents.get(m.id.split('/')[0]) : null
    const start = boss ? boss.bot.root.position.clone() : new THREE.Vector3((agents.size % 4) * 1.6 - 2.4, 0.35, world.bounds.max.z + 2)
    a = { id: m.id, kind: m.kind, name: nameOf(m.kind), colour, bot: new Body(robot, scene, colour, start, boss?.bot ?? null) }
    a.bot.sweep = (at: THREE.Vector3, c: string) => show?.ring(at, c, 5.5, 1.3)
    a.bot.slot = [...agents.keys()].filter((k) => k.includes('/')).length
    agents.set(m.id, a)
    if (boss) { // the split
      fx.burst(above(start, 0.6), colour, 110, 5); show?.ring(start, colour, 4.5, 1.2); sound.split(); tell('split', { agent: a, boss })
      if (cam.mode === 'overview' && !cam.touched) cam.set('follow')
      cam.shot([above(start, 0.8)], 1.6, { pitch: 0.16, least: 6.5, yaw: 0.05 })
      ui.say(`${boss.gone ? 'Claude' : agents.get(m.id.split('/')[0])!.name} sent out ${a.name}`, colour)
    }
  }
  // a file it is about to create shows as an empty panel until it is written
  if (m.soon && !world.files.has(m.soon)) world.add(m.soon, [''], true)
  const path = m.path ?? m.soon ?? null
  if (m.state === 'done' && a.state !== 'done') {
    a.bot.spin = 1; fx.burst(above(a.bot.root.position, 0.8), a.colour, 50, 2.5); sound.home()
    const files = a.id.includes('/') ? [] : [...changed.keys()].map((p) => world!.files.get(p)).filter(Boolean)
    if (files.length) {
      const lines = [...changed.values()].reduce((s, n) => s + n, 0)
      for (const f of files) { show?.beam(f!.pos.x, f!.pos.z, a.colour, 4.5, 2.2); show?.ring(f!.pos, a.colour, 5, 1.6) }
      if (show) ui.mark(files.map((f) => ({ at: f!.pos.clone().setY(world!.top(f!) + 1.3), text: `${short(f!.path)}  +${changed.get(f!.path)}` })), a.colour, 5)
      cam.shot(files.map((f) => f!.pos.clone().setY(1.5)), 5, { pitch: 0.7, least: 22 })
      ui.say(`Done: ${files.length} file${files.length > 1 ? 's' : ''} changed, ${lines} new line${lines === 1 ? '' : 's'}`, a.colour)
    }
  }
  const before = a.state
  a.state = a.bot.state = m.state; a.path = path
  if (before !== m.state && m.state === 'wait') { sound.bell(); cam.needs(a.id) }
  if (before !== m.state) {
    if (m.state === 'done') tell('done', { agent: a, files: a.id.includes('/') ? [] : [...edits].map(([p, e]) => ({ f: world!.files.get(p), plus: e.plus, minus: e.minus })).filter((q) => q.f) as News['done']['files'] })
    if (m.state === 'run') tell('command', { agent: a })
  }
  tell('agent', { agent: a }); ui.waiting([...agents.values()].filter((q) => q.state === 'wait' && !q.gone).length)
  if (path && world.files.has(path)) { a.bot.file = world.files.get(path)!; a.since = world.now }
  if (m.state === 'write' || (m.state === 'read' && a.bot.file)) cam.busy(a.id)
}

function edit(m: EditMessage) {
  if (!world) return
  const fresh = !world.files.has(m.path) || world.files.get(m.path)!.soon
  const f = world.add(m.path, [])
  f.soon = false; f.touchedAt = world.now
  if (!world.laid) world.layout()
  if (fresh && !m.bulk) {
    const colour = agents.get(m.by!)?.colour ?? f.accent
    show?.beam(f.pos.x, f.pos.z, colour, 2.2, 2.3); show?.assemble(f.pos.clone().setY(1.3), WIDE - 0.6, 2.2, colour); show?.ring(f.pos, colour, 6, 1.4); sound.create()
    cam.shot([f.pos.clone().setY(1.2)], 1.9, { pitch: 0.55, least: 12, yaw: 0.12, of: f })
    ui.say(`New file: ${f.path}`, colour)
  }
  const added: number[] = []
  let gone: number | null = null
  const lines = f.lines.slice()
  if (fresh) lines.length = 0
  for (const h of m.hunks) {
    lines.splice(h.at, h.del, ...h.add)
    for (let i = 0; i < h.add.length; i++) added.push(h.at + i)
    if (h.del && !h.add.length) gone = h.at
  }
  changed.set(f.path, (changed.get(f.path) ?? 0) + added.length)
  const lost: string[] = []
  if (!fresh && !m.bulk) { const was = f.lines.slice(); for (const h of m.hunks) lost.push(...was.splice(h.at, h.del, ...h.add)) }
  let fell: THREE.Vector3 | null = null
  if (lost.length) { const first = m.hunks.find((h) => h.del), from = world.at(f, Math.min(first!.at, f.lines.length - 1)).add(new THREE.Vector3(0, 0, 0.4)); fell = from.setY(Math.max(1.2, from.y)); if (show) setTimeout(() => fx.shards(lost, fell!), 800) }
  // taking code out types nothing, so look on purpose
  const cutting = lost.length > 2 && lost.length > m.hunks.reduce((s, h) => s + h.add.length, 0)
  f.lines = lines; f.states = null; world.build(f); f.grow = fresh && !LOOK.draft ? 0.01 : 1
  f.touched = new Set(f.tower.floors.filter((q) => added.some((i) => i >= q.from && i < q.to) && q.kind !== 'imports').map((q) => q.name)); f.marks.clear(); f.gone = gone === null ? null : { line: gone }
  for (const i of added) f.marks.set(i, world.now)
  if (gone !== null) f.marks.set(Math.max(0, gone - 1), world.now)
  // a formatter or a branch switch changes everything at once: show it, do not type it
  f.typing = !m.bulk && added.length && added.length <= 400 ? new Typing(added, lines) : null
  if (f.typing) f.typing.rising = fresh
  f.dirty = true
  if (!m.bulk) world.scrollTo(f, added[0] ?? gone ?? 0)
  if (cutting) { cam.shot([fell!.clone().setY(Math.max(1.6, fell!.y - 0.6))], 2.8, { pitch: 0.14, least: 6.5, yaw: 0.2, of: f }); ui.say(`${lost.length} lines cut from ${short(f.path)}`, '#fb7185') }
  f.heat ??= new Set()
  if (m.by) { for (const n of f.touched) f.heat.add(n); for (const q of f.tower.floors) q.hot = f.heat.has(q.name); world.mould(f) }
  const who = m.by && agents.get(m.by)
  lastWriter = who || null
  f.by = who || null
  const e = edits.get(f.path) ?? { n: 0, plus: 0, minus: 0 }
  e.n++; for (const h of m.hunks) { e.plus += h.add.length; e.minus += h.del }
  if (!m.bulk || edits.has(f.path)) edits.set(f.path, e)
  tell('edit', { f, agent: who || null, added, lost, fresh, bulk: !!m.bulk, n: e.n })
  if (who) { who.path = m.path; who.bot.file = f; who.state = who.bot.state = 'write'; cam.busy(who.id) }
  else if (!m.bulk) cam.changed(f)
  ui.tree()
}

const TEST = /(\.(test|spec)\.|(^|\/)(tests?|__tests__)\/)/
// which things a test file that imports this one actually names
function cover(f: Building) {
  links.update(world!)
  const tests = [...(links.users.get(f.path) ?? [])].filter((p) => TEST.test(p)).map((p) => world!.files.get(p)!.lines.join('\n'))
  const covered = new Map<string, number>()
  for (const q of f.tower.floors) {
    if (!/^[A-Za-z_][\w$]{2,}$/.test(q.name)) continue
    const n = tests.filter((t) => new RegExp('\\b' + q.name + '\\b').test(t)).length
    if (n) covered.set(q.name, n)
  }
  const changedSet = covered.size !== (f.covered?.size ?? 0)
  f.covered = covered
  if (changedSet) { for (const q of f.tower.floors) q.tested = covered.has(q.name); world!.mould(f) }
}

const anyTest = (name: string) => [...world!.files.values()].some((f) => TEST.test(f.path) && f.lines.some((l) => new RegExp('(?<![\\w$])' + name.replaceAll('$', '\\$') + '(?![\\w$])').test(l)))
// an edit has landed: show who uses the thing that changed, floor to floor
function uses(f: Building): { found: Reach[]; by: string[] } {
  links.update(world!)
  const users = [...(links.users.get(f.path) ?? [])].map((p) => world!.files.get(p)).filter((u) => u?.built) as Building[]
  const names = [...(f.touched ?? [])].filter((n) => /^[A-Za-z_$][\w$]{2,}$/.test(n))
  const found: Reach[] = []
  if (names.length) {
    const re = new RegExp('(?<![\\w$.])(' + names.map((n) => n.replaceAll('$', '\\$')).join('|') + ')(?![\\w$])')
    for (const u of [f, ...users]) for (const q of u.tower.floors) {
      if (q.kind === 'imports' || (u === f && f.touched!.has(q.name))) continue
      const at = u.lines.slice(q.from, q.to).findIndex((l) => re.test(l))
      if (at >= 0) found.push({ u, q, name: re.exec(u.lines[q.from + at])![1] })
    }
  }
  return found.length ? { found, by: names } : { found: users.map((u) => ({ u, q: u.tower.floors[0] })), by: [] }
}
function landed(f: Building) {
  const colour = f.by?.colour ?? lastWriter?.colour ?? f.accent
  show?.ring(f.pos, colour, 4, 1)
  cover(f)
  const { found, by } = uses(f), reached = found.slice(0, 24)
  const edited = f.tower.floors.filter((q) => f.touched?.has(q.name) && q.kind === 'function')
  const bare = TEST.test(f.path) ? null : edited.find((q) => !f.covered!.has(q.name) && !(LOOK.draft && anyTest(q.name)))
  if (bare) ui.say(`No test mentions ${bare.name}()`, '#ffb020')
  tell('landed', { f, agent: f.by, reached: by.length ? found.map(({ u, q, name }) => ({ u, q, name })) : [], users: links.users.get(f.path)?.size ?? 0, total: by.length ? found.length : 0, by, bare: bare ?? null })
  if (!reached.length) return
  sound.pulse()
  const mine = f.tower.floors.find((q) => f.touched?.has(q.name)) ?? f.tower.floors[0]
  const spot = (file: Building, q: Floor) => new THREE.Vector3(file.pos.x, q.y + q.h / 2, file.pos.z + 0.2)
  if (show) for (const { u, q } of reached) {
    fx.arc(spot(f, mine), spot(u, q), colour, 1.1, 3.4)
    setTimeout(() => { fx.ring(u.pos, colour, 3.2, 1.1); fx.beam(u.pos.x, u.pos.z, colour, 1.3, 1.7) }, 1100)
  }
  if (show) ui.mark(reached.map(({ u, q }) => ({ at: spot(u, q).setY(q.y + q.h + 0.25), text: `${short(u.path)}  ${title(q)}` })), colour, 4.4)
  if (![...world!.files.values()].some((q) => q.typing)) cam.shot([f.pos, ...reached.map((r) => r.u.pos)].map((p) => p.clone().setY(2)), 4.2, { pitch: 0.55, least: 16 })
  const where = `${reached.length} place${reached.length > 1 ? 's' : ''}`
  const tail = bare ? ', and no test mentions it' : edited.length ? (LOOK.draft ? ', and a test file names it' : ', and it has a test') : ''
  ui.say(by.length ? `${by.slice(0, 2).map((n) => n + '()').join(', ')} is ${LOOK.draft ? 'named' : 'used'} in ${where}${tail}` : `${short(f.path)} is imported by ${where}`, bare ? '#ffb020' : colour)
}

function town(m: TownMessage) {
  if (world) { (world as { clear?(): void }).clear?.(); scene.remove(world.group); for (const a of agents.values()) a.bot.dispose(); agents.clear(); fx.clear() }
  if (old) { old.workers.seen = null; old.workers.list = []; old.workers.bodies.count = old.workers.eyes.count = 0 }
  world = LOOK.draft ? new Drawing(scene, renderer, m.name, { ink, fill, letters, paper, links, tell } as Kit) : new World(scene, renderer, m.name) as Drawing // what only the drawing has is asked for with ?. below
  world.typed = landed; world.typingNow = () => sound.key()
  for (const f of m.files) world.add(f.path, f.lines).born = f.born
  world.history?.()
  world.layout()
  for (const f of world.files.values()) f.rise = 0.15 + (f.pos.x - world.bounds.min.x) / (world.bounds.max.x - world.bounds.min.x) * 1.4 + Math.random() * 0.25
  changed.clear(); edits.clear()
  ui.title(m.name)
  cam.set('overview', true)
  setTimeout(() => { for (const f of world!.files.values()) if (f.built) cover(f); paper?.title(world!) }, 2600)
  for (const a of m.agents) agent(a)
  if (m.agents.length) cam.set('follow')
  document.body.classList.add('ready')
  tell('town', { world })
}

function apply(m: Message) {
  if (m.type === 'town') town(m)
  else if (m.type === 'edit') edit(m)
  else if (m.type === 'agent') agent(m)
  else if (m.type === 'gone') { const g = world?.files.get(m.path); if (g?.built) { tell('gone', { f: g, by: agents.get(m.by!) ?? null }); show?.collapse(g.tower.floors, g.node.position); g.node.visible = false; edits.delete(g.path); ui.say(`Deleted: ${g.path}`, '#fb7185') }; world?.remove(m.path); for (const a of agents.values()) if (a.path === m.path) a.bot.file = a.path = null }
  else if (m.type === 'leave') {
    const a = agents.get(m.id)
    if (!a) return
    a.bot.leaving = 0.001; a.gone = true; ui.waiting([...agents.values()].filter((q) => q.state === 'wait' && !q.gone).length)
    tell('leave', { agent: a, boss: (a.bot.parent && agents.get(m.id.split('/')[0])) || null })
    const boss = a.bot.parent && agents.get(m.id.split('/')[0])
    if (boss && !boss.gone) fx.orb(above(a.bot.root.position, 0.6), () => above(boss.bot.root.position, 0.8), a.colour, 1.2, () => { fx.burst(above(boss.bot.root.position, 0.8), a.colour, 60, 2.5); sound.home(); ui.say(`${a.name} reported back`, a.colour) })
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  eye.aspect = innerWidth / innerHeight; eye.updateProjectionMatrix()
  glow?.setPixelRatio(renderer.getPixelRatio()); glow?.setSize(innerWidth, innerHeight)
}
addEventListener('resize', resize); resize()

const facing = new THREE.Vector3()
let placed: Shelf[] | null = null
function draw(dt: number) {
  if (placed !== world!.shelves) { placed = world!.shelves; tell('layout', { world: world! }); if (cam.mode === 'overview' && !cam.touched) cam.overview() }
  for (const c of crew) c.update(dt, clock)
  // one building at a time carries its dimensions: the one pointed at, read, worked on, or stood next to
  let near = cam.over ?? (cam.mode === 'read' ? cam.file : cam.mode === 'follow' ? agents.get(cam.who!)?.bot.file : null)
  if (!near && cam.mode === 'walk') near = cam.facing
  world!.hover = cam.over ?? null
  if (wreck!.active) near = null
  world!.measure(near?.tower && !near.soon && !(near.fresh && near.typing) && world!.files.has(near.path) && world!.now > 5 ? near : null)
  ink!.update(dt, eye, { width: innerWidth, height: innerHeight, ratio: renderer.getPixelRatio() })
  fill!.update(); letters!.update(dt, Math.asin(Math.max(-1, Math.min(1, -eye.getWorldDirection(facing).y))), ink!)
}

function frame(dt: number) {
  if (!world) return
  play(dt)
  cam.update(dt)
  world.update(dt, eye)
  links.update(world)
  fx.update(dt)
  clock += dt
  if (old) { old.sky.update(clock, eye); old.ground.update(clock, agents); old.traffic.update(dt, links); old.workers.update(dt) }
  else draw(dt)
  // the workers start once the buildings are up, and again when the folders change
  if (old && world.now > 2.6 && old.workers.seen !== world.districts.size + ':' + world.files.size) { old.workers.seen = world.districts.size + ':' + world.files.size; old.workers.staff(world) }
  for (const [id, a] of agents) {
    // an empty panel for a file that was never written goes away when its agent moves on
    a.bot.update(dt, world, eye)
    if (a.bot.leaving > 1.4) { a.bot.dispose(); agents.delete(id) }
  }
  for (const f of world.files.values()) if (f.soon && ![...agents.values()].some((a) => a.path === f.path)) world.remove(f.path)
  if (glow) glow.render(); else renderer.render(scene, eye)
  ui.update(world, agents, eye, cam)
}

function warmUp() {
  const far = new THREE.Vector3(0, -60, 0), before = new Set(scene.children)
  new Body(robot, scene, COLOURS[0], far, { root: { position: far } })
  fx.burst(far, '#fff', 4); fx.ring(far, '#fff'); fx.beam(0, 0, '#fff', 0.01); fx.arc(far, far.clone().setY(-50), '#fff', 0.01, 0.01); fx.assemble(far, 1, 1, '#fff'); fx.orb(far, () => far, '#fff', 0.01)
  renderer.compile(scene, eye)
  fx.live.length = 0; document.getElementById('tags')!.querySelectorAll('.tag').forEach((n) => n.remove())
  for (const o of scene.children) if (!before.has(o)) o.visible = false
}
warmUp()

// a recording inside the page plays by itself, waits for whoever is still typing, and starts again when it is over
const tape = await tapeIn(document)
let player: Tape | null = null, rest = 0
const typing = () => [...world!.files.values()].some((f) => f.typing)
function play(dt: number) {
  if (!player || world!.now < 6 || wreck?.active) return
  player.update(dt, (m) => (m.type === 'edit' || m.type === 'leave' || (m as AgentMessage).state === 'done' || (m.type === 'agent' && [...world!.files.values()].some((f) => f.typing && f.by?.id === m.id))) && typing())
  if (!player.playing && (rest += dt) > 9) begin()
}
function begin() { rest = 0; player = new Tape(tape!, apply); apply(tape!.town) }
if (tape) { document.body.classList.add('taped'); begin() } else live({ message: apply, lost: () => ui.lost(true), found: () => ui.lost(false) })
let last = performance.now()
const manual = new URLSearchParams(location.search).has('manual')
if (!manual) renderer.setAnimationLoop((t) => { frame(Math.min(0.05, Math.max(0, (t - last) / 1000))); last = t })
;(window as unknown as OnStage).town = { frame, apply, cam, agents, scene, eye, renderer, ctx, crew, get world() { return world } } as unknown as OnStage['town']
