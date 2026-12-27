// The stage: watch your agents write, and read the code while they do.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { live } from '../web/feed.ts'
import { Bot, COLOURS, loadBot } from './bots.ts'
import { Camera } from './camera.ts'
import { hud } from './hud.ts'
import { Typing, World } from './world.ts'

const view = document.getElementById('view')
const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color('#070b15')
scene.fog = new THREE.Fog('#070b15', 60, 190)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.55
const key = new THREE.DirectionalLight('#dbe6ff', 1.6); key.position.set(-4, 9, 7); scene.add(key)
const rim = new THREE.DirectionalLight('#6d8dff', 1.1); rim.position.set(5, 3, -8); scene.add(rim)
const eye = new THREE.PerspectiveCamera(42, 1, 0.1, 600)

const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#080d19', toneMapped: false }))
floor.position.y = -0.02
const grid = new THREE.GridHelper(600, 400, '#16213a', '#111a2e')
const stars = (() => {
  const a = new Float32Array(900 * 3)
  for (let i = 0; i < 900; i++) { const h = Math.random() * Math.PI * 2, up = 0.04 + Math.random() * 0.9, r = 260; a.set([Math.cos(h) * r * Math.sqrt(1 - up * up), up * r, Math.sin(h) * r * Math.sqrt(1 - up * up)], i * 3) }
  return new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)), new THREE.PointsMaterial({ color: '#8fa3c8', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.55, fog: false }))
})()
scene.add(floor, grid, stars)

await Promise.all(['600 24px "JetBrains Mono"', '400 24px "Familjen Grotesk"', '700 24px "Familjen Grotesk"'].map((f) => document.fonts.load(f)))
const robot = await loadBot()

let world = null
const agents = new Map() // id -> { id, kind, state, path, bot, name, line }
const ui = hud({ pick: (id) => cam.follow(id), mode: (m) => cam.set(m), goto: (f) => cam.focus(f), at: (x, z) => cam.walkTo(x, z) })
const cam = new Camera(eye, view, () => world, agents, ui)
cam.fog = scene.fog

const NAMES = { main: 'Claude' }
const nameOf = (kind) => {
  const base = NAMES[kind] ?? kind, same = [...agents.values()].filter((a) => a.kind === kind).length
  return same ? `${base} ${same + 1}` : base
}
function agent(m) {
  if (!world) return
  let a = agents.get(m.id)
  if (!a) {
    const colour = COLOURS[agents.size % COLOURS.length]
    const start = new THREE.Vector3((agents.size % 4) * 1.6 - 2.4, 0.35, world.bounds.max.z + 2)
    a = { id: m.id, kind: m.kind, name: nameOf(m.kind), colour, bot: new Bot(robot, scene, colour, start) }
    agents.set(m.id, a)
  }
  // a file it is about to create shows as an empty panel until it is written
  if (m.soon && !world.files.has(m.soon)) world.add(m.soon, [''], true)
  const path = m.path ?? m.soon ?? null
  a.state = a.bot.state = m.state; a.path = path
  if (path && world.files.has(path)) { a.bot.file = world.files.get(path); a.since = world.now }
  if (m.state === 'write' || (m.state === 'read' && a.bot.file)) cam.busy(a.id)
}

function edit(m) {
  if (!world) return
  const fresh = !world.files.has(m.path) || world.files.get(m.path).soon
  const f = world.add(m.path, [])
  f.soon = false
  const added = []
  let gone = null
  const lines = f.lines.slice()
  if (fresh) lines.length = 0
  for (const h of m.hunks) {
    lines.splice(h.at, h.del, ...h.add)
    for (let i = 0; i < h.add.length; i++) added.push(h.at + i)
    if (h.del && !h.add.length) gone = h.at
  }
  f.lines = lines; f.states = null; f.marks.clear(); f.gone = gone === null ? null : { line: gone }
  for (const i of added) f.marks.set(i, world.now)
  if (gone !== null) f.marks.set(Math.max(0, gone - 1), world.now)
  // a formatter or a branch switch changes everything at once: show it, do not type it
  f.typing = !m.bulk && added.length && added.length <= 400 ? new Typing(added, lines) : null
  f.dirty = f.sketchDirty = true
  world.scrollTo(f, added[0] ?? gone ?? 0)
  const who = m.by && agents.get(m.by)
  if (who) { who.path = m.path; who.bot.file = f; who.state = who.bot.state = 'write'; cam.busy(who.id) }
  else if (!m.bulk) cam.changed(f)
  ui.tree()
}

function town(m) {
  if (world) { scene.remove(world.group); for (const a of agents.values()) a.bot.dispose(); agents.clear() }
  world = new World(scene, renderer, m.name)
  for (const f of m.files) world.add(f.path, f.lines)
  world.layout()
  ui.title(m.name)
  cam.set('overview', true)
  for (const a of m.agents) agent(a)
  if (m.agents.length) cam.set('follow')
  document.body.classList.add('ready')
}

function apply(m) {
  if (m.type === 'town') town(m)
  else if (m.type === 'edit') edit(m)
  else if (m.type === 'agent') agent(m)
  else if (m.type === 'gone') { world?.remove(m.path); for (const a of agents.values()) if (a.path === m.path) a.bot.file = a.path = null }
  else if (m.type === 'leave') { const a = agents.get(m.id); if (a) { a.bot.leaving = 0.001; a.gone = true } }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  eye.aspect = innerWidth / innerHeight; eye.updateProjectionMatrix()
}
addEventListener('resize', resize); resize()

function frame(dt) {
  if (!world) return
  cam.update(dt)
  const wanted = new Set([...agents.values()].map((a) => a.bot.file).filter(Boolean))
  if (cam.file) wanted.add(cam.file)
  world.update(dt, eye, wanted)
  for (const [id, a] of agents) {
    // an empty panel for a file that was never written goes away when its agent moves on
    a.bot.update(dt, world)
    if (a.bot.leaving > 1.4) { a.bot.dispose(); agents.delete(id) }
  }
  for (const f of world.files.values()) if (f.soon && ![...agents.values()].some((a) => a.path === f.path)) world.remove(f.path)
  renderer.render(scene, eye)
  ui.update(world, agents, eye, cam)
}

live({ message: apply, lost: () => ui.lost(true), found: () => ui.lost(false) })
let last = performance.now()
const manual = new URLSearchParams(location.search).has('manual')
if (!manual) renderer.setAnimationLoop((t) => { frame(Math.min(0.05, Math.max(0, (t - last) / 1000))); last = t })
window.town = { frame, apply, cam, agents, scene, eye, renderer, get world() { return world } }
