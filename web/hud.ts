// Everything drawn over the town. Plates look like enamel street signs; the file plate takes the colour of its wall.
import { PAINT } from './palette.ts'
import type { AgentMessage, EditMessage, TownMessage } from '../types/protocol.ts'
import type { Mode, Page, Vec2 } from './types.ts'
import type * as THREE from 'three'
import type { House } from './world.ts'
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, css = (h: number) => '#' + h.toString(16).padStart(6, '0')
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e } // text only: file names are not trusted
const DOING: Record<string, string> = { read: 'reading', write: 'painting', run: 'running a command', think: 'thinking', done: 'finished, waiting for you', left: 'leaving' }
const count = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`
export interface Hud extends Page {}
export class Hud {
  touch: boolean
  rows: Map<string, HTMLButtonElement>
  at!: number
  dir?: THREE.Vector3
  found?: string[]
  constructor(o: Page) {
    Object.assign(this, o); this.touch = matchMedia('(pointer: coarse)').matches; this.rows = new Map()
    $('walk').onclick = () => this.act.walk(); $('watch').onclick = () => this.act.follow()
    for (const b of document.querySelectorAll<HTMLElement>('[data-mode]')) b.onclick = () => (this.sound.wake(), this.act[b.dataset.mode as Mode]())
    $('findbtn').onclick = () => this.find(true); $('mute').onclick = () => this.mute()
    const f = $('find'), i = $<HTMLInputElement>('q'); i.oninput = () => this.search(); f.onclick = (e) => e.target === f && this.find(false)
    i.onkeydown = (e) => { if (e.key === 'Escape') this.find(false); if (e.key === 'Enter') this.pick(this.at); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.mark(this.at + (e.key === 'ArrowDown' ? 1 : -1)) } }
    if (this.isReplay) { $('play').onclick = () => this.act.toggle(); $('bar').oninput = (e) => this.act.seek(+(e.target as HTMLInputElement).value) }
    if (this.touch) this.pad()
  }
  town(t: TownMessage) {
    document.title = `${t.name} in ${this.name}`; $('repo').textContent = t.name
    const lines = t.files.reduce((s, f) => s + f.lines.length, 0)
    $('lead').textContent = this.isReplay ? `${count(t.files.length, 'file')}, ${count(lines, 'line')}, and the agents that changed them.` : `${count(t.files.length, 'file')} on ${count(this.world.plan.streets.length, 'street')}. Every wall is the real source.`
    $('watch').textContent = this.isReplay ? 'Watch the session' : 'Follow the agents'
    const tp = this.tape()
    if (tp) { $<HTMLInputElement>('bar').max = String(tp.end); const k = $('ticks'); k.replaceChildren(); const tint = new Map<string, number>(); let n = 0; for (const e of tp.events) { const id = (e.m as AgentMessage).id ?? (e.m as EditMessage).by; if (id && !tint.has(id)) tint.set(id, 1 + (n++ % 7)); if (e.m.type === 'edit') { const s = el('i'); s.style.left = (e.at / tp.end) * 100 + '%'; s.style.background = css(PAINT[id ? tint.get(id)! : 0]); k.append(s) } } }
    this.people()
  }
  enter() { const t = this.tape(); if (t && !document.body.classList.contains('in') && t.t === 0) t.playing = true; document.body.classList.add('in'); this.sound.wake(); this.tick() }
  people() {
    const list = [...this.crew.list.values()], box = $('crew')
    for (const [id, r] of this.rows) if (!this.crew.list.has(id)) { r.remove(); this.rows.delete(id) }
    for (const p of list) {
      let r = this.rows.get(p.id)
      if (!r) { r = el('button'); const d = el('i'); d.style.background = css(p.colour); r.append(d, el('b'), el('span')); r.onclick = () => { this.sound.wake(); this.act.follow(this.crew.list.get(p.id)) }; box.append(r); this.rows.set(p.id, r) }
      const [, name, what] = r.children, j = p.job, file = (j ? j.house.path : p.path)?.split('/').pop(), doing = j ? 'painting' : DOING[p.state === 'write' && this.crew.now! - p.since > 6 ? 'think' : p.state] ?? p.state
      const same = list.filter((q) => q.kind === p.kind), base = p.kind === 'main' ? 'Claude' : p.kind.replace(/[-_]/g, ' '), a = same.length > 1 ? `${base} ${same.indexOf(p) + 1}` : base, b = p.state === 'read' && !file && !j ? 'looking through a folder' : file && doing !== DOING.think && (j || p.state === 'read' || p.state === 'write') ? `${doing} ${file}` : doing
      if (name.textContent !== a) name.textContent = a
      if (what.textContent !== b) what.textContent = b
      r.classList.toggle('on', this.eye.mode === 'follow' && this.eye.who === p)
    }
    $('nobody').hidden = list.length > 0 || this.isReplay
  }
  tick() {
    const m = this.eye.mode; document.body.dataset.mode = m
    for (const b of document.querySelectorAll<HTMLElement>('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m))
    this.people()
    let h: House | null | undefined = null, row: number | undefined
    if (m === 'walk') { const c = this.eye.cam, r = this.world.hit(c.position, c.getWorldDirection(this.dir ??= c.position.clone()), 26); h = r?.house; row = r?.row; if (this.eye.lift > 0.6 && this.eye.wall && h !== this.eye.wall.house) { h = this.eye.wall.house; row = undefined } } else if (m === 'follow' && this.eye.who && !this.eye.who.fly) { h = this.eye.who.house; row = this.eye.who.job?.row }
    const pl = $('plate'); pl.classList.toggle('show', !!h)
    if (h) { pl.style.background = css(h.wall); const cut = h.path.lastIndexOf('/') + 1; $('dir').textContent = h.path.slice(0, cut); $('file').textContent = h.path.slice(cut); $('line').textContent = row === undefined ? count(h.rows.length, 'line') : `line ${(row + 1).toLocaleString('en')} of ${h.rows.length.toLocaleString('en')}` }
    const climb = !this.touch && m === 'walk' && this.eye.wall && this.eye.wall.house.grown > 7.5; $('climb').hidden = !climb
    if (climb) $('climb').textContent = 'Scroll to go up and down this wall'
    const t = this.tape(); if (t) { if (document.activeElement !== $('bar') || t.playing) $<HTMLInputElement>('bar').value = String(t.t); const s = t.playing ? 'Pause' : t.t >= t.end ? 'Watch again' : 'Play'; if ($('play').textContent !== s) $('play').textContent = s }
  }
  find(on: boolean) { $('find').hidden = !on; if (on) { document.exitPointerLock?.(); $<HTMLInputElement>('q').value = ''; this.search(); $('q').focus() } else $('q').blur() }
  search() {
    const s = $<HTMLInputElement>('q').value.toLowerCase().trim(), all = [...this.world.town.keys()], score = (p: string) => { const l = p.toLowerCase(), f = l.split('/').pop(); return f!.startsWith(s) ? 0 : f!.includes(s) ? 1 : l.includes(s) ? 2 : 9 }
    this.found = (s ? all.map((p) => [score(p), p] as const).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).map((x) => x[1]) : all.sort((a, b) => this.world.town.get(b)!.rows.length - this.world.town.get(a)!.rows.length)).slice(0, 8)
    $('hits').replaceChildren(...this.found.map((p, i) => { const b = el('button'), c = p.lastIndexOf('/') + 1; b.append(el('b', '', p.slice(c)), el('span', '', p.slice(0, c))); b.onclick = () => this.pick(i); return b })); $('none').hidden = this.found.length > 0; this.mark(0)
  }
  mark(i: number) { const n = this.found!.length; if (!n) return; this.at = (i + n) % n; [...$('hits').children].forEach((b, k) => b.classList.toggle('on', k === this.at)) }
  pick(i: number) { const p = this.found?.[i]; if (!p) return; this.find(false); this.act.visit(p) }
  mute() { const on = this.sound.toggle(); $('mute').textContent = on ? 'Sound on' : 'Sound off' }
  trouble(t: string) { $('trouble').textContent = t; $('trouble').hidden = !t }
  pad() {
    document.body.classList.add('touch'); const s = $('stick'); let id: number | null = null, o: Vec2
    const set = (e: PointerEvent) => { const x = Math.max(-1, Math.min(1, (e.clientX - o.x) / 44)), y = Math.max(-1, Math.min(1, (e.clientY - o.y) / 44)); this.eye.stick = { x, y: -y }; (s.firstElementChild as HTMLElement).style.transform = `translate(${x * 26}px, ${y * 26}px)` }
    s.onpointerdown = (e) => { id = e.pointerId; s.setPointerCapture(id); const r = s.getBoundingClientRect(); o = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; set(e); e.stopPropagation() }
    s.onpointermove = (e) => e.pointerId === id && (e.stopPropagation(), set(e)); s.onpointerup = s.onpointercancel = () => { id = null; this.eye.stick = null; (s.firstElementChild as HTMLElement).style.transform = '' }
    for (const [k, c] of [['up', 'KeyE'], ['down', 'KeyQ']] as const) { $(k).onpointerdown = () => this.eye.keys.add(c); $(k).onpointerup = $(k).onpointercancel = $(k).onpointerleave = () => this.eye.keys.delete(c) }
  }
}
