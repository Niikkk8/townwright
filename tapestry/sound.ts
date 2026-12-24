// All synthesised here: the needle through linen, a low drum for each new scene, and a plucked tune in an old mode.
// The same score plays live and renders offline for films.
const MODE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15], ROOT = 146.83 // D dorian

export function score(timeline, seed = 1) {
  const ev = []
  let s = seed
  const r = () => ((s = (s * 48271) % 2147483647) / 2147483647)
  for (const seg of timeline.segments) {
    ev.push({ t: seg.from + 0.05, k: 'drum' })
    for (let t = seg.from + 0.12; t < seg.from + seg.sew; t += 0.11 + r() * 0.09) ev.push({ t, k: 'needle', v: 0.5 + r() * 0.5 })
  }
  let step = 4
  for (let t = 0.3, i = 0; t < timeline.duration - 2.5; t += 0.42, i++) {
    step = Math.max(0, Math.min(MODE.length - 1, step + Math.round(r() * 4 - 2)))
    if (i % 8 === 7) continue
    ev.push({ t, k: 'pluck', f: ROOT * 2 ** (MODE[step] / 12), v: i % 4 ? 0.55 : 0.9 })
    if (i % 4 === 0) ev.push({ t, k: 'pluck', f: (ROOT / 2) * 2 ** ([0, 7, 5, 3][(i / 4) % 4] / 12), v: 0.8 })
  }
  for (const [i, n] of [0, 7, 12, 15].entries()) ev.push({ t: timeline.duration - 2.6 + i * 0.09, k: 'pluck', f: ROOT * 2 ** (n / 12), v: 0.8, long: true })
  return ev.sort((a, b) => a.t - b.t)
}

const strings = new Map()
function string(ctx, f, long) { // Karplus-Strong: a burst of noise going round a loop, dulling as it goes
  const key = ctx.sampleRate + ':' + f.toFixed(1) + long
  let b = strings.get(key)
  if (b) return b
  const n = Math.round(ctx.sampleRate / f), len = Math.round(ctx.sampleRate * (long ? 3.2 : 1.6))
  b = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = b.getChannelData(0)
  let x = 7
  for (let i = 0; i < n; i++) { x = (x * 48271) % 2147483647; d[i] = (x / 2147483647) * 2 - 1 }
  for (let i = 1; i < n; i++) d[i] = (d[i] + d[i - 1]) / 2
  for (let i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1]) * 0.4975
  for (let i = 0; i < 600; i++) d[len - 1 - i] *= i / 600
  strings.set(key, b)
  return b
}

export function mixer(ctx) {
  const out = ctx.createGain(), comp = ctx.createDynamicsCompressor()
  out.gain.value = 0.9; out.connect(comp); comp.connect(ctx.destination)
  const echo = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain(), dull = ctx.createBiquadFilter()
  echo.delayTime.value = 0.23; back.gain.value = 0.34; wet.gain.value = 0.3; dull.type = 'lowpass'; dull.frequency.value = 2200
  echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(wet); wet.connect(out)
  const noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = noise.getChannelData(0)
  let x = 3
  for (let i = 0; i < d.length; i++) { x = (x * 48271) % 2147483647; d[i] = (x / 2147483647) * 2 - 1 }
  return { ctx, out, echo, noise, comp }
}

export function play(m, e, at) {
  const { ctx } = m, g = ctx.createGain()
  g.connect(m.out)
  if (e.k === 'pluck') { const s = ctx.createBufferSource(); s.buffer = string(ctx, e.f, !!e.long); g.gain.value = 0.2 * e.v; s.connect(g); g.connect(m.echo); s.start(at) }
  else if (e.k === 'drum') {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(44, at + 0.22)
    g.gain.setValueAtTime(0.42, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5); o.connect(g); o.start(at); o.stop(at + 0.55); g.connect(m.echo)
  } else { // needle: the prick, then the thread drawn through
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = m.noise; f.type = 'bandpass'; f.Q.value = 2.5
    f.frequency.setValueAtTime(5200 * e.v + 1500, at); f.frequency.exponentialRampToValueAtTime(1400, at + 0.08)
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.085 * e.v, at + 0.006); g.gain.exponentialRampToValueAtTime(0.001, at + 0.09)
    s.connect(f); f.connect(g); s.start(at, e.v * 0.2, 0.1)
  }
}

// the whole score as a WAV file, for the film
export async function wav(events, duration) {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * 44100), 44100), m = mixer(ctx)
  for (const e of events) play(m, e, e.t)
  const b = await ctx.startRendering(), n = b.length, out = new DataView(new ArrayBuffer(44 + n * 4))
  const tag = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)))
  tag(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); tag(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, 44100, true); out.setUint32(28, 176400, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); tag(36, 'data'); out.setUint32(40, n * 4, true)
  const l = b.getChannelData(0), r = b.getChannelData(1)
  for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true) }
  return new Blob([out], { type: 'audio/wav' })
}
