// What each shot of the launch films does. `setup` and `frame` run inside the page and use only what the app already exposes.
// `frame(t)` runs before every frame and may return how many steps of the app's own clock to take (fast forward).
import type { Vector3 } from 'three'
import type { CityFile, Site } from '../city/types.ts'
import type { AgentMessage, AgentState, EditMessage } from '../types/protocol.ts'

/** What a shot keeps between its frames. Each one sets what it needs. */
export interface Film {
  tick(ms: number): void
  tall: boolean // a phone frame
  st: Site & { v: NonNullable<Site['v']> }
  d: Vector3
  l: Vector3
  y: number
  y0: number
  a: { p: Vector3; look: Vector3 }
  at: [x: number, z: number]
  f: CityFile
  v: { p: Vector3; look: Vector3 }
  h: { p: Vector3; y: number; x: number }
  id: string
  say(state: AgentState, path?: string | null): void
  done: boolean
  asked: boolean
  told: boolean
}
export interface Shot {
  secs: number
  look?: number
  still?: boolean
  signs?: { from: number; to: number; text: string }[]
  keys?: { at: number; key: string; up?: boolean }[]
  setup?: () => void
  frame?: (t: number) => number | void
}
export const SHOTS: Record<string, Shot> = {
  // the app's own opening, untouched: flat ground, then a city
  rise: { secs: 6.4, signs: [{ from: 1.3, to: 5.9, text: 'Every file is a building' }] },
  // Claude writing: the sheet on the scaffold, line by line
  code: { still: true, secs: 7, signs: [{ from: 0.4, to: 4.6, text: 'Claude writes it, the building goes up' }], setup: () => { const at = tape.events.filter((e) => e.m.type === 'edit')[1]!.at; seekTo((at - 0.05) / tape.end); setFollow(true); tape.playing = true; const st = () => [...sites.values()].find((s) => s.v && !s.done) as Film['st']; for (let i = 0; i < 500 && !(st()?.t >= 1.6); i++) film.tick(1000 / 30); film.st = st() },
    // a phone frame is narrow: stand further back than Follow does, and climb with the sheet
    frame: () => { document.getElementById('tags')!.style.opacity = String(0); const l = film.st.v.wall!, y = l.mesh.position.y - l.tall / 2; if (!film.d) { const v = wallView(film.st); setFollow(false); film.d = v.p.clone().sub(v.look).multiplyScalar(film.tall ? 0.85 : 0.7); film.l = v.look.clone(); film.y = y } film.y += (y - film.y) * 0.12; const at = film.l.clone().setY(film.y - (film.tall ? 0.6 : 0.2)); steer.place({ p: at.clone().add(film.d), look: at }) } },
  // the opening of the launch film, one take: read the code as it goes up, then pull back until it is one building in a city
  open: { still: true, secs: 7, signs: [{ from: 0.2, to: 2.9, text: 'Read what Claude writes' }, { from: 4.7, to: 6.7, text: 'Every file is a building' }], setup: () => { const at = tape.events.filter((e) => e.m.type === 'edit')[1]!.at; seekTo((at - 0.05) / tape.end); setFollow(true); tape.playing = true; const st = () => [...sites.values()].find((s) => s.v && !s.done) as Film['st']; for (let i = 0; i < 500 && !(st()?.t >= 2.2); i++) film.tick(1000 / 30); film.st = st() },
    frame: (t) => {
      const l = film.st.v?.wall!
      document.getElementById('tags')!.style.opacity = String(Math.min(1, Math.max(0, t - 3.7)))
      if (t < 3) { const y = l.mesh.position.y - l.tall / 2; if (!film.d) { const v = wallView(film.st); setFollow(false); film.d = v.p.clone().sub(v.look).multiplyScalar(film.tall ? 0.8 : 0.7); film.l = v.look.clone(); film.y = y } film.y += (y - film.y) * 0.12; const at = film.l.clone().setY(film.y - (film.tall ? 0.6 : 0.2)); return void steer.place({ p: at.clone().add(film.d), look: at }) }
      if (!film.a) { setFollow(false); const p = me.p.clone(), c = Math.cos(me.pitch), n = Math.hypot(p.x - film.st.f.lot.cx, p.z - film.st.f.lot.cz); film.a = { p, look: p.clone().set(p.x - Math.sin(me.yaw) * c * n, p.y + Math.sin(me.pitch) * n, p.z - Math.cos(me.yaw) * c * n) } }
      const u = Math.min(1, (t - 3) / 2.7), e = u * u * u * (u * (u * 6 - 15) + 10), h = W().home, p = film.a.p.clone().lerp(h.p, e); p.y = film.a.p.y + (h.p.y - film.a.p.y) * Math.sin((e * Math.PI) / 2); steer.place({ p, look: film.a.look.clone().lerp(h.look, e) })
    } },
  // the same file from an empty plot to a finished building, about four times as fast
  grow: { still: true, secs: 7, setup: () => { const e = tape.events.filter((q) => q.m.type === 'edit')[1]!; setFollow(false); seekTo((e.at + 0.5) / tape.end); for (let i = 0; i < 20; i++) film.tick(1000 / 30); const { cx, cz } = byPath.get((e.m as EditMessage).path)!.lot; film.at = [cx, cz]; seekTo(0); seekTo((e.at - 1) / tape.end); tape.playing = true; for (let i = 0; i < 15; i++) film.tick(1000 / 30) },
    frame: (t) => { const [x, z] = film.at, a = 0.8 - t * 0.07, r = film.tall ? 66 : 56; steer.place({ p: me.p.clone().set(x + Math.sin(a) * r, 26 + t * 1.4, z + Math.cos(a) * r), look: me.p.clone().set(x, 12.5, z) }); return 4 } },
  // running down a street made of files, then opening one
  walk: { still: true, secs: 7, signs: [{ from: 1.2, to: 3.8, text: 'Walk in and read it' }], setup: () => { steer.place(W().street); film.y0 = me.yaw }, keys: [{ at: 0, key: 'Shift' }, { at: 0, key: 'w' }, { at: 2.6, key: 'w', up: true }, { at: 2.6, key: 'Shift', up: true }, { at: 4.1, key: 'e' }],
    frame: (t) => { const u = Math.min(1, Math.max(0, (t - 2.2) / 1.3)), e = u * u * (3 - 2 * u); if (t < 4) { me.yaw = film.y0 - 1.0 * e; me.pitch = 0.04 + 0.1 * e } } },
  // delete one file and see what it was holding up
  knock: { still: true, secs: 8.5, signs: [{ from: 0.1, to: 1.5, text: 'Delete one file' }], setup: () => { const f = byPath.get('packages/relay/src/server/limits.ts')!, at = new Set([f]), q = [f]; while (q.length) for (const u of q.shift()!.usedBy) if (u.lot && !at.has(u)) { at.add(u); q.push(u) } const l = [...at], mean = (k: 'cx' | 'cz') => l.reduce((a, o) => a + o.lot[k], 0) / l.length; film.f = f; film.at = [mean('cx'), mean('cz')]; setFollow(false) },
    frame: (t) => { if (t >= 1.5 && !film.done) { film.done = true; knock(film.f) } const [x, z] = film.at, a = 0.5 - t * 0.05, r = film.tall ? 150 : 118; steer.place({ p: me.p.clone().set(x + Math.sin(a) * r, 74, z + Math.cos(a) * r), look: me.p.clone().set(x, 12, z) }); return t > 2.2 ? 2 : 1 } },
  // Claude needs an answer and the city stops. The state is set from here, the same message a real Claude Code question sends
  stop: { still: true, secs: 8.5, setup: () => { const l = files.find((f) => f.name === 'notes.ts')!.lot, a = (8 * Math.PI) / 6; film.id = (tape.events.find((e) => e.m.type === 'agent' && !e.m.id.includes('/'))!.m as AgentMessage).id; film.say = (state, path = null) => put({ type: 'agent', id: film.id, kind: 'main', state, path }, false); setFollow(false); film.v = { p: me.p.clone().set(l.cx + Math.sin(a) * 50, 21, l.cz + Math.cos(a) * 50), look: me.p.clone().set(l.cx, 7.5, l.cz) }; { const d = film.v.look.clone().sub(film.v.p), k = film.tall ? 0.16 : 0.08, c = Math.cos(k), q = Math.sin(k); film.v.look.set(film.v.p.x + d.x * c + d.z * q, 7.5, film.v.p.z + d.z * c - d.x * q); const yaw = Math.atan2(film.v.look.x - film.v.p.x, film.v.look.z - film.v.p.z), near = files.filter((f) => f.lot && !f.plot).map((f) => ({ f, d: Math.hypot(f.lot.cx - film.v.p.x, f.lot.cz - film.v.p.z), a: Math.atan2(f.lot.cx - film.v.p.x, f.lot.cz - film.v.p.z) - yaw })).filter((o) => o.d > 60 && o.d < 130 && Math.abs(o.a + 0.08) < 0.14).sort((x, y) => x.d - y.d); film.f = near[0]!.f; console.log('at', film.f.path); film.say('read', film.f.path) } for (let i = 0; i < 150; i++) film.tick(1000 / 30) },
    frame: (t) => { if (t >= 2.3 && !film.asked) { film.asked = true; film.say('wait') } if (t >= 6 && !film.told) { film.told = true; film.say('read', film.f.path) } steer.place(film.v) } },
  // the last picture: the same city at night, with the name
  end: { still: true, look: 0, secs: 4, setup: () => { film.h = { p: me.p.clone(), y: me.yaw, x: me.pitch } }, signs: [{ from: 0.3, to: 99, text: 'Townwright<br><small style="font-size:.52em;font-weight:500">npx townwright</small>' }],
    frame: (t) => { const a = Math.atan2(film.h.p.x, film.h.p.z) + 0.12 - t * 0.03, r = Math.hypot(film.h.p.x, film.h.p.z) * (film.tall ? 0.9 : 0.85); steer.place({ p: me.p.clone().set(Math.sin(a) * r, 62, Math.cos(a) * r), look: me.p.clone().set(0, 14, 0) }) } },
}

// How the films are cut from those shots: [shot, from, to] in seconds.
export const CUTS: Record<string, [shot: string, from: number, to: number][]> = {
  launch: [['open', 0, 6.8], ['grow', 2.9, 5.3], ['walk', 1.1, 5.9], ['knock', 0.2, 8.2], ['end', 0, 3.2]],
  rise: [['rise', 1.1, 6.4], ['end', 0, 2.4]],
  code: [['code', 0, 7]],
  grow: [['grow', 0, 7]],
  walk: [['walk', 0, 7]],
  knock: [['knock', 0, 8.5]],
  stop: [['stop', 0, 8.5]],
}
