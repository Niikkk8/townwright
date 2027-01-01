// What is written over the picture: where you are, who is doing what, a map, and a label on each agent.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { day } from './facts.ts'
import type { Actor, Building, News, OnStage } from './types.ts'
import type { Callers } from './works.ts'
import type { Camera, Mode } from './camera.ts'
import type { World } from './world.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const short = (s: string, n = 38) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** What a click in the panels asks for. */
interface Wishes { pick(id: string): void; mode(m: Mode): void; goto(f: Building): void; at(x: number, z: number): void }
/** The map: pixels to a metre, and the place in its corner. */
interface MapBox { k: number; x: number; z: number }
/** What a building falling would take with it, see wreck.ts. */
export interface Damage { name: string; down: number; all: number; of: number; why: string; done: boolean; back: boolean }
export type Hud = ReturnType<typeof hud>

function doing(a: Actor, brief: boolean, fit = (p: string) => p) {
  const f = a.bot.file, name = a.path ? (brief ? base(a.path) : fit(a.path)) : ''
  if (a.state === 'write' && f?.typing) return brief ? `+ line ${f.typing.line + 1}: ${short(f.lines[f.typing.line].trim() || '…', 34)}` : `writing ${name}`
  if (a.state === 'write') return `writing ${name}`
  if (a.state === 'read') return name ? `reading ${name}` : 'searching'
  if (a.state === 'run') return 'running a command'
  if (a.state === 'wait') return 'needs your answer'
  if (a.state === 'done') return 'finished'
  return 'thinking'
}

// ---- the drawing's title block: the same facts, ruled into one cotton panel in the corner where a drawing keeps them
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Node[]) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const LAST = 6 // revisions listed
interface Change { path: string; plus?: number; minus?: number; who?: string; colour?: string; void?: boolean }
type Revision = Change & { n: number; time: string }
interface TitleBlock {
  files: string
  lines: string
  past: { when: string; files?: number } | null // the redraw shows how it was then
  revs: Revision[]
  n: number
  listed: Callers | null
  room: number
  plan: HTMLCanvasElement | null
  drawn: string
  most?: number
}
function titleBlock() {
  const row = (id: string, name: string, ...kids: Node[]) => el('section', { id }, el('h2', { textContent: name }), ...kids), cell = (id: string, name: string) => el('p', {}, el('span', { textContent: name }), el('b', { id }))
  const map = $<HTMLCanvasElement>('map'), agents = $('agents'); agents.className = ''
  map.width = 612; map.height = 220
  const block = el('section', { id: 'block', className: 'card' }, el('header', {}, $('name'), el('div', { id: 'cells' }, cell('n-files', 'Files'), cell('n-lines', 'Lines'), cell('n-date', 'As of'), cell('n-scale', 'Scale'))),
    row('by', 'Drawn by', agents, el('p', { className: 'none', textContent: 'No agent on the sheet' })), row('revs', 'Revisions', el('ol'), el('p', { className: 'none', textContent: 'None since this sheet was opened' })), row('plan', 'Key plan', map))
  $('head').id = 'spot'; $('count').remove(); $('mapbox').remove()
  document.body.append(block, el('aside', { id: 'parts', className: 'card', hidden: true }))
  $('n-scale').textContent = 'N.T.S.'; $('n-scale').title = 'Not to scale: tall floors are cut short'
  // a path that is too long loses its beginning: its end says which file it is
  const pen = document.createElement('canvas').getContext('2d')!, fits = new Map<string, string>()
  const fit = (text: string, px: number, size: number) => {
    const k = `${size} ${px} ${text}`
    if (fits.has(k)) return fits.get(k)!
    pen.font = `${size}px "${LOOK.face}"`
    let t = text; while (t.length > 6 && pen.measureText(t).width > px) t = '…' + t.slice(2)
    if (fits.size > 400) fits.clear()
    fits.set(k, t); return t
  }
  const d: TitleBlock = { files: '', lines: '', past: null, revs: [], n: 0, listed: null, room: 0, plan: null, drawn: '' }
  const put = (id: string, text: string) => { const n = $(id); if (n.textContent !== text) n.textContent = text }
  const cells = () => { const p = d.past; put('n-files', p ? String(p.files) : d.files); put('n-lines', p ? '' : d.lines); put('n-date', p ? p.when : day(Date.now() / 1000)); block.classList.toggle('past', !!p) }
  const now = () => { const t = new Date(); return `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}` }
  const sum = (r: Change) => (r.void ? 'void' : [r.plus && `+${r.plus}`, r.minus && `−${r.minus}`].filter(Boolean).join(' ') || '±0')
  // the block is never taller than its corner: the key plan makes way first, then the oldest revisions
  const tall = () => (innerHeight < 800 ? 270 : 300), left = () => tall() - 112 - 18 * Math.max(1, $('agents').childElementCount)
  const list = () => {
    const wide = $('revs').clientWidth, most = Math.max(1, Math.floor(left() / 17)); pen.font = `14px "${LOOK.face}"`; d.most = most
    ;($('revs').lastChild as HTMLElement).hidden = d.revs.length > 0
    $('revs').querySelector('ol')!.replaceChildren(...d.revs.slice(0, most).map((r) => {
      const n = el('li', { title: `${r.path}, ${r.who ? 'by ' + r.who : 'outside an agent'}` }, el('i', { textContent: String(r.n) }), el('time', { textContent: r.time }), el('span', { textContent: fit(base(r.path), wide - 156 - pen.measureText(sum(r)).width, 14) }), el('em', { textContent: sum(r) }), el('u', { textContent: r.who ? fit(r.who, 58, 14) : 'no agent' }))
      if (r.colour) n.style.setProperty('--c', r.colour); if (r.void) n.className = 'void'
      return n
    }))
    room()
  }
  const revise = (r: Change) => { d.revs = [{ ...r, n: ++d.n, time: now() }, ...d.revs].slice(0, LAST); list() }
  const room = () => { if (Math.max(1, Math.floor(left() / 17)) !== d.most) return list(); block.classList.toggle('full', left() - 17 * Math.min(d.most, Math.max(1, d.revs.length)) < 92) }
  addEventListener('resize', () => { fits.clear(); list() })
  return {
    room, cells,
    // what an agent is doing, in the room its name leaves: the whole path, or the end of it, or only the file
    told(a: Actor) { pen.font = `14px "${LOOK.face}"`; const px = $('by').clientWidth - 114 - pen.measureText(a.name + '  reading ').width, whole = (p: string) => pen.measureText(p).width <= px; return doing(a, false, (p) => (whole(p) ? p : fit(whole(base(p)) ? p : base(p), px, 14))) },
    count(files: number, lines: number) { d.files = files.toLocaleString('en-US'); d.lines = lines.toLocaleString('en-US'); cells() },
    asof(when: string | null, files?: number) { d.past = when ? { when, files } : null; cells() },
    on: {
      town() { d.revs = []; d.n = 0; d.plan = null; list() }, layout() { d.plan = null },
      edit({ f, agent, added, lost, bulk }: News['edit']) { if (!bulk) revise({ path: f.path, plus: added.length, minus: lost.length, who: agent?.name, colour: agent?.colour }) },
      gone({ f, by }: News['gone']) { revise({ path: f.path, who: by?.name, colour: by?.colour, void: true }) },
    },
    // the numbers on the balloons, and what they point at. works.ts keeps the list while its leaders are up
    parts() {
      const c: Callers | null = (globalThis as OnStage).town?.crew?.[0]?.callers ?? null
      if (c === d.listed) return
      d.listed = c; const n = $('parts'); n.hidden = !c
      if (!c) return
      const total = c.list.length + c.more
      n.replaceChildren(el('h2', { textContent: `${c.by.slice(0, 2).join(', ')} is named in ${total} place${total > 1 ? 's' : ''}` }), el('ol', {}, ...c.list.map((q) => el('li', { title: q.path }, el('i', { textContent: String(q.n) }), el('span', { textContent: fit(base(q.path), 130, 14) }), el('em', { textContent: fit(q.floor, 118, 14) })))), ...(c.more ? [el('p', { textContent: `and ${c.more} more` })] : []))
    },
    // the key plan: folders and files are drawn once; you and the agents go on top, when they have moved
    plan(world: World, agents: Map<string, Actor>, eye: THREE.PerspectiveCamera): MapBox | null {
      if (!map.clientHeight) return null
      const b = world.bounds, W = map.width, H = Math.round((map.clientHeight / map.clientWidth) * W)
      if (map.height !== H) { map.height = H; d.plan = null }
      const k = Math.min(W / (b.max.x - b.min.x + 8), H / (b.max.z - b.min.z + 8)), box = { k, x: (b.min.x + b.max.x) / 2 - W / k / 2, z: (b.min.z + b.max.z) / 2 - H / k / 2 }, X = (x: number) => (x - box.x) * k, Z = (z: number) => (z - box.z) * k
      const sig = [eye.position.x, eye.position.z, eye.rotation.y * 20, ...[...agents.values()].flatMap((a) => [a.bot.root.position.x, a.bot.root.position.z])].map((v) => v.toFixed(0)).join() + world.files.size
      if (d.plan && sig === d.drawn) return box
      d.drawn = sig
      if (!d.plan) {
        const g = (d.plan = el('canvas', { width: W, height: H })).getContext('2d')!
        g.strokeStyle = g.fillStyle = LOOK.navy; g.lineWidth = 2
        for (const q of world.districts.values()) g.strokeRect(X(q.x), Z(q.z), q.w * k, q.d * k)
        for (const f of world.files.values()) if (f.pos) { g.globalAlpha = 0.72; g.fillRect(X(f.pos.x - 1.9), Z(f.pos.z - 2.2), 3.8 * k, Math.max(2, 2.2 * k)) }
      }
      const g = map.getContext('2d')!, e = eye.position, dir = new THREE.Vector3(); eye.getWorldDirection(dir)
      g.clearRect(0, 0, W, H)
      // what you see from where you are
      const a = Math.atan2(dir.x, -dir.z), x = Math.max(8, Math.min(W - 8, X(e.x))), z = Math.max(8, Math.min(H - 8, Z(e.z))), half = Math.atan(Math.tan((eye.fov * Math.PI) / 360) * eye.aspect), far = Math.min(W, 60 * k)
      g.fillStyle = '#1550a826'; g.beginPath(); g.moveTo(x, z); for (const s of [-1, 1]) g.lineTo(x + Math.sin(a + s * half) * far, z - Math.cos(a + s * half) * far); g.closePath(); g.fill()
      g.drawImage(d.plan, 0, 0)
      g.save(); g.translate(x, z); g.rotate(a); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 3); g.lineTo(-8, 8); g.closePath(); g.fillStyle = LOOK.navy; g.fill(); g.restore()
      for (const q of agents.values()) if (!q.gone) { g.fillStyle = q.colour; g.strokeStyle = LOOK.navy; g.lineWidth = 2.5; g.beginPath(); g.arc(X(q.bot.root.position.x), Z(q.bot.root.position.z), 8, 0, 7); g.fill(); g.stroke() }
      return box
    },
  }
}

export function hud(on: Wishes) {
  const block = LOOK.draft ? titleBlock() : null
  const map = $<HTMLCanvasElement>('map'), g = map.getContext('2d')!, V = new THREE.Vector3()
  let listed = '', counted = '', last = 0, stale = true, box: MapBox | null = null, list = $('agents').getBoundingClientRect(), told = ''
  const signs = new Map<string, HTMLElement>()
  $('keys').addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b?.dataset.mode) on.mode(b.dataset.mode as Mode) })
  $('agents').addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b) on.pick(b.dataset.id!) })
  map.addEventListener('click', (e) => {
    if (!box) return
    const r = map.getBoundingClientRect()
    on.at((e.clientX - r.left) / r.width * map.width / box.k + box.x, (e.clientY - r.top) / r.height * map.height / box.k + box.z)
  })
  let said: ReturnType<typeof setTimeout> | number = 0, named = ''
  let marks: { at: THREE.Vector3; node: HTMLElement; until: number }[] = []
  const clearMarks = () => { for (const k of marks) k.node.remove(); marks = [] }
  return {
    on: block?.on, asof: block?.asof,
    // names pinned over files for a few seconds
    mark(list: { at: THREE.Vector3; text: string }[], colour: string, seconds: number) {
      clearMarks()
      marks = list.map(({ at, text }) => { const node = Object.assign(document.createElement('div'), { className: 'mark', textContent: text }); node.style.setProperty('--c', colour); $('tags').append(node); return { at, node, until: performance.now() + seconds * 1000 } })
    },
    say(text: string, colour: string) { const n = $('say'); n.textContent = text; n.style.setProperty('--c', colour); n.classList.add('on'); clearTimeout(said); said = setTimeout(() => n.classList.remove('on'), 3200) },
    title(name: string) { $('name').textContent = name; document.title = named = `${name} · Townwright`; stale = true },
    waiting(n: number) { const w = $('needs'); if (w.hidden === !n) return; w.hidden = !n; document.title = n ? `(!) ${named}` : named },
    wreck(w: Damage | null) { // the count goes up as they fall
      const n = $('wreck'); n.hidden = !w; $('knock').setAttribute('aria-pressed', String(!!w))
      if (!w) return
      const put = (id: string, t: string) => { if ($(id).textContent !== t) $(id).textContent = t }
      put('without', `Without ${w.name}`); put('count_', w.all ? `${w.down} of the other ${w.of - 1} files come${w.down === 1 ? 's' : ''} down` : 'Nothing else comes down'); put('why', w.why); $('why').style.opacity = String(w.done || !w.all ? 1 : 0); put('mend', w.back ? 'Putting it back' : 'Put it back (X)')
    },
    tree() { stale = true },
    // anything that is said beside the pointer. null: nothing
    tip(text: string | null, x?: number, y?: number) {
      const t = $('tip'); t.hidden = !text
      if (!text) return
      if (t.textContent !== text) t.textContent = text
      t.style.transform = `translate(${Math.max(8, Math.min(x! + 14, innerWidth - t.offsetWidth - 8))}px, ${Math.min(y! + 16, innerHeight - t.offsetHeight - 8)}px)`
    },
    lost(v: boolean) { $('lost').hidden = !v },
    hover(f: Building | null, x?: number, y?: number) {
      const t = $('tip'); t.hidden = !f
      if (f) { t.textContent = `${f.path}  ·  ${f.lines.length} lines`; t.style.transform = `translate(${Math.min(x! + 14, innerWidth - t.offsetWidth - 8)}px, ${y! + 16}px)` }
    },
    mode(m: Mode) { for (const b of $('keys').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === m)); $('hint').textContent = m === 'walk' ? 'W A S D to walk, drag to look round, E to read' : m === 'read' ? 'Scroll to read on, Esc to go back' : 'Click a file to read it.' },
    update(world: World, agents: Map<string, Actor>, eye: THREE.PerspectiveCamera, cam: Camera) {
      // folder names, big enough to read from high up
      const far = cam.dist > 20
      if (!block) for (const d of world.districts.values()) {
        let n = signs.get(d.folder)
        if (!n) { n = Object.assign(document.createElement('div'), { className: 'sign', textContent: (d.folder || world.name) + '/' }); n.style.color = d.accent; $('tags').append(n); signs.set(d.folder, n) }
        V.set(d.x + d.w / 2, 0, d.z + d.d).project(eye)
        const seen = far && V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1
        n.style.opacity = String(seen ? 1 : 0)
        if (seen) n.style.transform = `translate(${(V.x * 0.5 + 0.5) * innerWidth}px, ${(-V.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, 2px)`
      }
      for (const [k, n] of signs) if (!world.districts.has(k)) { n.remove(); signs.delete(k) }
      if (marks[0] && performance.now() > marks[0].until) clearMarks()
      const pinned: { x: number; y: number }[] = []
      for (const k of marks) {
        V.copy(k.at).project(eye)
        const x = (V.x * 0.5 + 0.5) * innerWidth
        let y = (-V.y * 0.5 + 0.5) * innerHeight
        for (const o of pinned) if (Math.abs(o.x - x) < 90 && Math.abs(o.y - y) < 26) y = o.y - 27
        pinned.push({ x, y })
        k.node.style.opacity = String(V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05 ? 1 : 0)
        k.node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      }
      // labels follow their robot every frame, and move up rather than cover one another
      const taken = pinned.map((o) => ({ x: o.x, y: o.y, half: 60, tall: 24 }))
      for (const a of agents.values()) {
        const t = a.bot.tag
        V.copy(a.bot.root.position); V.y += 1.55; V.project(eye)
        const seen = V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.1 && !a.gone
        if (a.seen !== seen) { a.seen = seen; t.style.opacity = String(seen ? 1 : 0) }
        const name = a.name, line = doing(a, true)
        if (t.firstChild!.textContent !== name) { t.firstChild!.textContent = name; a.size = null }
        if (t.lastChild!.textContent !== line) { t.lastChild!.textContent = line; a.size = null }
        if (seen) {
          a.size ??= [t.offsetWidth, t.offsetHeight] // measured only when the words change
          const half = a.size[0] / 2, x = Math.max(half + 8, Math.min(innerWidth - half - 8, (V.x * 0.5 + 0.5) * innerWidth))
          const top = !block && list.width && x + half > list.left - 8 ? list.bottom + 10 : 8 // never under the list
          const tall = a.size[1]
          let y = Math.max(top + tall, (-V.y * 0.5 + 0.5) * innerHeight)
          for (const o of [...taken].sort((p, q) => q.y - p.y)) if (Math.abs(o.x - x) < o.half + half && y > o.y - o.tall - 6 && y - tall < o.y + 6) y = o.y - o.tall - 6
          taken.push({ x, y, half, tall })
          t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
        }
      }
      if (performance.now() - last < 120) return
      last = performance.now()
      const rows = [...agents.values()].filter((a) => !a.gone).map((a): [id: string, name: string, line: string, colour: string, here: boolean] => [a.id, a.name, block ? block.told(a) : doing(a, false), a.colour, cam.mode === 'follow' && cam.who === a.id])
      const sig = JSON.stringify(rows)
      if (sig !== listed) {
        listed = sig
        $('agents').replaceChildren(...rows.map(([id, name, line, colour, here]) => {
          const b = document.createElement('button'); b.dataset.id = id; if (block) b.title = agents.get(id)?.path ?? ''; b.style.setProperty('--c', colour); b.className = [here && 'here', agents.get(id)?.state === 'wait' && 'wait'].filter(Boolean).join(' ')
          b.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: line }))
          return b
        }))
        block?.room(); stale = true
      }
      if (stale) {
        stale = false
        let n = 0; for (const f of world.files.values()) n += f.lines.length
        const count = `${world.files.size} files · ${n.toLocaleString('en-US')} lines` + (rows.length ? ` · ${rows.length} agent${rows.length > 1 ? 's' : ''}` : '')
        if (block) block.count(world.files.size, n)
        else if (count !== counted) $('count').textContent = counted = count
      }
      if (!block) list = $('agents').getBoundingClientRect()
      const where = cam.mode === 'read' && cam.file ? cam.file.path + ' · scroll to read, Esc to go back' : cam.mode === 'walk' && cam.facing ? cam.facing.path + ' · E to read' : cam.mode === 'follow' && !block && agents.get(cam.who!)?.path ? agents.get(cam.who!)!.path : ''
      if (where !== told) $('where').textContent = told = where!
      if (block) { block.parts(); box = block.plan(world, agents, eye); return }
      // the map
      const b = world.bounds, k = Math.min(map.width / (b.max.x - b.min.x + 4), map.height / (b.max.z - b.min.z + 4))
      box = { k, x: (b.min.x + b.max.x) / 2 - map.width / k / 2, z: (b.min.z + b.max.z) / 2 - map.height / k / 2 }
      const X = (x: number) => (x - box!.x) * k, Z = (z: number) => (z - box!.z) * k
      g.clearRect(0, 0, map.width, map.height)
      for (const d of world.districts.values()) { g.strokeStyle = d.accent + '99'; g.lineWidth = 2; g.strokeRect(X(d.x), Z(d.z), d.w * k, d.d * k) }
      for (const f of world.files.values()) { g.fillStyle = f.accent; g.fillRect(X(f.node.position.x - 2), Z(f.node.position.z) - 2, 4 * k, 4) }
      for (const a of agents.values()) { g.fillStyle = a.colour; g.beginPath(); g.arc(X(a.bot.root.position.x), Z(a.bot.root.position.z), 7, 0, 7); g.fill() }
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(eye.position.x), Z(eye.position.z), 6, 0, 7); g.stroke()
    },
  }
}
