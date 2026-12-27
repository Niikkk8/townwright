// What is written over the picture: where you are, who is doing what, a map, and a label on each agent.
import * as THREE from 'three'

const $ = (id) => document.getElementById(id)
const base = (p) => p.slice(p.lastIndexOf('/') + 1)
const short = (s, n = 38) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

function doing(a, brief) {
  const f = a.bot.file, name = a.path ? (brief ? base(a.path) : a.path) : ''
  if (a.state === 'write' && f?.typing) return brief ? `+ line ${f.typing.line + 1}: ${short(f.lines[f.typing.line].trim() || '…', 34)}` : `writing ${name}`
  if (a.state === 'write') return `writing ${name}`
  if (a.state === 'read') return name ? `reading ${name}` : 'searching'
  if (a.state === 'run') return 'running a command'
  if (a.state === 'done') return 'finished'
  return 'thinking'
}

export function hud(on) {
  const map = $('map'), g = map.getContext('2d'), V = new THREE.Vector3()
  let listed = '', counted = '', last = 0, stale = true, box = null
  const signs = new Map()
  $('keys').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) on.mode(b.dataset.mode) })
  $('agents').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) on.pick(b.dataset.id) })
  map.addEventListener('click', (e) => {
    if (!box) return
    const r = map.getBoundingClientRect()
    on.at((e.clientX - r.left) / r.width * map.width / box.k + box.x, (e.clientY - r.top) / r.height * map.height / box.k + box.z)
  })
  let said = 0
  let marks = []
  const clearMarks = () => { for (const k of marks) k.node.remove(); marks = [] }
  return {
    // names pinned over files for a few seconds
    mark(list, colour, seconds) {
      clearMarks()
      marks = list.map(({ at, text }) => { const node = Object.assign(document.createElement('div'), { className: 'mark', textContent: text }); node.style.setProperty('--c', colour); $('tags').append(node); return { at, node, until: performance.now() + seconds * 1000 } })
    },
    say(text, colour) { const n = $('say'); n.textContent = text; n.style.setProperty('--c', colour); n.classList.add('on'); clearTimeout(said); said = setTimeout(() => n.classList.remove('on'), 3200) },
    title(name) { $('name').textContent = name; document.title = `${name} · stage`; stale = true },
    tree() { stale = true },
    lost(v) { $('lost').hidden = !v },
    hover(f, x, y) {
      const t = $('tip'); t.hidden = !f
      if (f) { t.textContent = `${f.path}  ·  ${f.lines.length} lines`; t.style.transform = `translate(${Math.min(x + 14, innerWidth - t.offsetWidth - 8)}px, ${y + 16}px)` }
    },
    mode(m) { for (const b of $('keys').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.mode === m) },
    update(world, agents, eye, cam) {
      // folder names, big enough to read from high up
      const far = cam.dist > 20
      for (const d of world.districts.values()) {
        let n = signs.get(d.folder)
        if (!n) { n = Object.assign(document.createElement('div'), { className: 'sign', textContent: (d.folder || world.name) + '/' }); n.style.color = d.accent; $('tags').append(n); signs.set(d.folder, n) }
        V.set(d.x + d.w / 2, 0, d.z + d.d).project(eye)
        const seen = far && V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1
        n.style.opacity = seen ? 1 : 0
        if (seen) n.style.transform = `translate(${(V.x * 0.5 + 0.5) * innerWidth}px, ${(-V.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, 2px)`
      }
      for (const [k, n] of signs) if (!world.districts.has(k)) { n.remove(); signs.delete(k) }
      const list = $('agents').getBoundingClientRect()
      if (marks[0] && performance.now() > marks[0].until) clearMarks()
      const pinned = []
      for (const k of marks) {
        V.copy(k.at).project(eye)
        const x = (V.x * 0.5 + 0.5) * innerWidth
        let y = (-V.y * 0.5 + 0.5) * innerHeight
        for (const o of pinned) if (Math.abs(o.x - x) < 90 && Math.abs(o.y - y) < 26) y = o.y - 27
        pinned.push({ x, y })
        k.node.style.opacity = V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05 ? 1 : 0
        k.node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      }
      // labels follow their robot every frame, and move up rather than cover one another
      const taken = pinned.map((o) => ({ x: o.x, y: o.y, half: 60, tall: 24 }))
      for (const a of agents.values()) {
        const t = a.bot.tag
        V.copy(a.bot.root.position); V.y += 1.55; V.project(eye)
        const seen = V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.1 && !a.gone
        t.style.opacity = seen ? 1 : 0
        if (seen) {
          const half = t.offsetWidth / 2, x = Math.max(half + 8, Math.min(innerWidth - half - 8, (V.x * 0.5 + 0.5) * innerWidth))
          const top = list.width && x + half > list.left - 8 ? list.bottom + 10 : 8 // never under the list
          const tall = t.offsetHeight
          let y = Math.max(top + tall, (-V.y * 0.5 + 0.5) * innerHeight)
          for (const o of [...taken].sort((p, q) => q.y - p.y)) if (Math.abs(o.x - x) < o.half + half && y > o.y - o.tall - 6 && y - tall < o.y + 6) y = o.y - o.tall - 6
          taken.push({ x, y, half, tall })
          t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
        }
        const name = a.name, line = doing(a, true)
        if (t.firstChild.textContent !== name) t.firstChild.textContent = name
        if (t.lastChild.textContent !== line) t.lastChild.textContent = line
      }
      if (performance.now() - last < 120) return
      last = performance.now()
      const rows = [...agents.values()].filter((a) => !a.gone).map((a) => [a.id, a.name, doing(a, false), a.colour, cam.mode === 'follow' && cam.who === a.id])
      const sig = JSON.stringify(rows)
      if (sig !== listed) {
        listed = sig
        $('agents').replaceChildren(...rows.map(([id, name, line, colour, here]) => {
          const b = document.createElement('button'); b.dataset.id = id; b.style.setProperty('--c', colour); if (here) b.className = 'here'
          b.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: line }))
          return b
        }))
        stale = true
      }
      if (stale) {
        stale = false
        let n = 0; for (const f of world.files.values()) n += f.lines.length
        const count = `${world.files.size} files · ${n.toLocaleString('en-US')} lines` + (rows.length ? ` · ${rows.length} agent${rows.length > 1 ? 's' : ''}` : '')
        if (count !== counted) $('count').textContent = counted = count
      }
      $('where').textContent = cam.mode === 'read' && cam.file ? cam.file.path + ' · scroll to read, Esc to go back' : cam.mode === 'follow' && agents.get(cam.who)?.path ? agents.get(cam.who).path : ''
      // the map
      const b = world.bounds, k = Math.min(map.width / (b.max.x - b.min.x + 4), map.height / (b.max.z - b.min.z + 4))
      box = { k, x: (b.min.x + b.max.x) / 2 - map.width / k / 2, z: (b.min.z + b.max.z) / 2 - map.height / k / 2 }
      const X = (x) => (x - box.x) * k, Z = (z) => (z - box.z) * k
      g.clearRect(0, 0, map.width, map.height)
      for (const d of world.districts.values()) { g.strokeStyle = d.accent + '99'; g.lineWidth = 2; g.strokeRect(X(d.x), Z(d.z), d.w * k, d.d * k) }
      for (const f of world.files.values()) { g.fillStyle = f.accent; g.fillRect(X(f.node.position.x - 2), Z(f.node.position.z) - 2, 4 * k, 4) }
      for (const a of agents.values()) { g.fillStyle = a.colour; g.beginPath(); g.arc(X(a.bot.root.position.x), Z(a.bot.root.position.z), 7, 0, 7); g.fill() }
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(eye.position.x), Z(eye.position.z), 6, 0, 7); g.stroke()
    },
  }
}
