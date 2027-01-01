// The builders on the left, one card for each agent, and how far a recording has played.
import type { Tape } from '../web/feed.ts'
export const HUES = ['#ff9142', '#4fb0f5', '#7fcf4f', '#f07fa3', '#b594ee', '#ecd05a', '#5accbb', '#e08a76']
const hat = (c: string) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 28a16 16 0 0 1 32 0z" fill="${c}"/><path d="M21 11.500h6V24h-6z" fill="#fff" opacity=".4"/><rect x="4" y="27" width="40" height="5" rx="2.500" fill="${c}"/><path d="M13 32v3a11 11 0 0 0 22 0v-3z" fill="#e9b48c"/></svg>`

export interface Card {
  id: string
  no: number
  c: string
  name: string
  el: HTMLElement
  say: HTMLElement
  bar: HTMLElement
}

/** seek(u, true) while the bar is dragged, seek(null, false) when it is let go. */
export function crewCards({ rail, heads, tape, seek }: { box: HTMLElement; rail: HTMLElement; heads: HTMLElement; tape: Tape | null; seek: (u: number | null, on: boolean) => void }) {
  const lanes = new Map<string, Card>(), done = document.createElement('i'); rail.append(done); let drag = false
  const lane = (id: string): Card => {
    let l = lanes.get(id); if (l) return l; const helper = id.includes('/'), n = [...lanes.keys()].filter((k) => k.includes('/') === helper).length + 1
    l = { id, no: lanes.size, c: HUES[lanes.size % HUES.length], name: helper ? `Helper ${n}` : n > 1 ? `Claude ${n}` : 'Claude' } as Card; const b = document.createElement('button'); b.dataset.agent = id; b.className = 'off'; b.innerHTML = `${hat(l.c)}<span><b>${l.name}</b><small></small><s><i style="background:${l.c}"></i></s></span>`; l.el = b; l.say = b.querySelector('small')!; l.bar = b.querySelector('i')!; heads.append(b); lanes.set(id, l); return l
  }
  // a colour for everyone in the recording, in the order they turn up
  if (tape) for (const { m } of tape.events) if (m.type === 'agent') lane(m.id)
  const at = (e: PointerEvent) => { const r = rail.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) }
  rail.addEventListener('pointerdown', (e) => { if (!tape) return; drag = true; rail.setPointerCapture(e.pointerId); seek(at(e), true) })
  rail.addEventListener('pointermove', (e) => drag && seek(at(e), true)); for (const k of ['pointerup', 'pointercancel'] as const) rail.addEventListener(k, () => { if (drag) { drag = false; seek(null, false) } })
  return { lane, lanes, draw: () => { if (tape) done.style.width = (tape.t / tape.end) * 100 + '%' } }
}
