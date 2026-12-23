// Where messages come from: the local server, or a recording inside the page.
export function live(on) {
  const s = new EventSource('/stream')
  s.onmessage = (e) => on.message(JSON.parse(e.data))
  s.onerror = () => on.lost()
  s.onopen = () => on.found()
}
export async function tapeIn(doc) {
  const el = doc.getElementById('tape')
  if (!el) return null
  const raw = Uint8Array.from(atob(el.textContent.trim()), (c) => c.charCodeAt(0))
  return JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text())
}
// Waiting is cut out: at most this many seconds before an edit, or before anything else.
const GAP = (m) => (m.type === 'edit' ? 1.1 : 0.4)
export class Tape {
  constructor({ town, events }, apply) {
    this.town = town; this.apply = apply; this.i = 0; this.t = 0; this.playing = true
    let at = 1.5, last = events[0]?.t ?? 0
    this.events = events.map((e) => { at += Math.min(GAP(e), Math.max(0, (e.t - last) / 1000)); last = e.t; return { at, m: e } })
    this.end = at + 6
  }
  // hold(event): true while the painter it belongs to is still busy. The tape waits so nothing is skipped.
  update(dt, hold) {
    if (!this.playing) return
    const next = this.events[this.i]
    if (next && next.at <= this.t + dt && hold(next.m)) return
    this.t = Math.min(this.end, this.t + dt)
    while (this.i < this.events.length && this.events[this.i].at <= this.t && !hold(this.events[this.i].m)) this.apply(this.events[this.i++].m, false)
    if (this.t >= this.end) this.playing = false
  }
  // jump: rebuild the town and apply everything before t at once
  seek(t, rebuild) { rebuild(this.town); this.i = 0; this.t = t; while (this.i < this.events.length && this.events[this.i].at < t) this.apply(this.events[this.i++].m, true); this.playing = true }
}
