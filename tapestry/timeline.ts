// When each length of cloth is sewn and where the camera is. Pure, so it can be tested and filmed frame by frame.
export const U = 100 // cloth units per world unit
export const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }

export function timeline(parts) {
  let x = 0, t = 0
  const segments = parts.map((p, i) => {
    const title = i === 0, end = i === parts.length - 1
    const hold = title ? 3.6 : end ? 3.4 : Math.min(3.3, 2.15 + p.stitches.length / 9000 + (p.big ? 0.6 : 0))
    const s = { from: t, hold, sew: hold * (title || end ? 0.82 : 0.73), x, w: p.w / U, mid: x + p.w / U / 2 }
    x += p.w / U; t += hold
    return s
  })
  return { segments, width: x, body: t, finale: 6, duration: t + 6 }
}

// where the camera looks along the cloth at time t: it dwells on each scene and glides to the next
export function focus(tl, t) {
  const S = tl.segments
  let i = 0
  while (i < S.length - 1 && t >= S[i + 1].from) i++
  const s = S[i], k = (t - s.from) / s.hold
  const drift = (u) => (u - 0.5) * s.w * 0.14
  const here = s.mid + drift(Math.min(1, k)), prev = i ? S[i - 1].mid + S[i - 1].w * 0.07 : here
  return prev + (here - prev) * smooth((t - s.from) / 0.75)
}
