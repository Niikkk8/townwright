// Where messages come from: the local server, or a recording inside the page.
import type { Message, Tape as Recording, Taped, TownMessage } from '../types/protocol.ts'

export interface Listener {
  message(m: Message): void
  lost(): void
  found(): void
}
export function live(on: Listener) {
  const s = new EventSource('/stream')
  s.onmessage = (e: MessageEvent<string>) => on.message(JSON.parse(e.data))
  s.onerror = () => on.lost()
  s.onopen = () => on.found()
}
export async function tapeIn(doc: Document): Promise<Recording | null> {
  const el = doc.getElementById('tape')
  if (!el) return null
  const raw = Uint8Array.from(atob(el.textContent!.trim()), (c) => c.charCodeAt(0))
  return JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text())
}
// Waiting is cut out: at most this many seconds before an edit, or before anything else.
const GAP = (m: Taped) => (m.type === 'edit' ? 1.1 : 0.4)
export class Tape {
  town: TownMessage
  apply: (m: Taped, instant: boolean) => void
  i: number
  t: number
  playing: boolean
  events: { at: number; m: Taped }[]
  end: number
  constructor({ town, events }: Recording, apply: (m: Taped, instant: boolean) => void) {
    this.town = town; this.apply = apply; this.i = 0; this.t = 0; this.playing = true
    let at = 1.5, last = events[0]?.t ?? 0
    this.events = events.map((e) => { at += Math.min(GAP(e), Math.max(0, (e.t - last) / 1000)); last = e.t; return { at, m: e } })
    this.end = at + 6
  }
  // hold(event): true while the painter it belongs to is still busy. The tape waits so nothing is skipped.
  update(dt: number, hold: (m: Taped) => boolean) {
    if (!this.playing) return
    const next = this.events[this.i]
    if (next && next.at <= this.t + dt && hold(next.m)) return
    this.t = Math.min(this.end, this.t + dt)
    while (this.i < this.events.length && this.events[this.i]!.at <= this.t && !hold(this.events[this.i]!.m)) this.apply(this.events[this.i++]!.m, false)
    if (this.t >= this.end) this.playing = false
  }
  // jump: rebuild the town and apply everything before t at once
  seek(t: number, rebuild: (t: TownMessage) => void) { rebuild(this.town); this.i = 0; this.t = t; while (this.i < this.events.length && this.events[this.i]!.at < t) this.apply(this.events[this.i++]!.m, true); this.playing = true }
}
