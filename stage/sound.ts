// A few synthesised sounds, silent until asked for.
import { LOOK } from './look.ts'
export type Sounds = { toggle(): boolean } & Office // outside the drawing only the first few are there
interface Office {
  bell(): void
  key(): void
  split(): void
  create(): void
  pulse(): void
  home(): void
  // the drawing only
  scratch(loud?: number): void
  tick(loud?: number): void
  click(delay?: number): void
  hop(): void
  rustle(): void
  thud(): void
  rub(): void
  creak(): void
  strike(): void
}
export function sounds(): Sounds {
  let ctx: AudioContext = null!, on = false, last = 0, hiss: AudioBuffer | null = null // no context until somebody asks for sound
  const tone = (freq: number, to: number, length: number, gain: number, type: OscillatorType = 'sine', delay = 0) => {
    if (!on) return
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + length + 0.02)
  }
  // paper, graphite and rubber are all noise through a filter
  const rub = (freq: number, to: number, length: number, gain: number, q = 1, delay = 0, attack = 0.2) => {
    if (!on) return
    if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + length * attack); g.gain.linearRampToValueAtTime(0.0001, t + length)
    s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.9); s.stop(t + length + 0.02)
  }
  const often = (ms: number) => { const now = performance.now(); if (now - last < ms) return true; last = now; return false }
  const bell = () => { tone(1318, 1316, 0.9, 0.09); tone(1976, 1974, 0.7, 0.04); tone(1047, 1046, 1.1, 0.08, 'sine', 0.22) } // somebody needs you
  const plain = {
    bell,
    key() { if (!often(65)) tone(1500 + Math.random() * 500, 700, 0.03, 0.025, 'triangle') },
    split() { tone(180, 900, 0.45, 0.09, 'sawtooth'); tone(360, 1500, 0.4, 0.05) },
    create() { [392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.01, 0.5, 0.06, 'sine', i * 0.11)) },
    pulse() { tone(880, 440, 0.35, 0.05) },
    home() { tone(660, 990, 0.3, 0.07); tone(990, 1320, 0.35, 0.05, 'sine', 0.1) },
  }
  // the drawing office: graphite on paper, brass on wood
  const office = {
    bell,
    key() { if (!often(70)) this.scratch() },
    scratch(loud = 1) { rub(3200 + Math.random() * 1600, 2400 + Math.random() * 1600, 0.05 + Math.random() * 0.05, 0.05 * loud, 1.4) },
    split() { this.click(0.4) },
    create() { for (let i = 0; i < 4; i++) rub(2600 + i * 250, 4200, 0.17, 0.06, 1.2, i * 0.2) },
    pulse() { rub(2400, 4400, 0.8, 0.035, 1.6) },
    home() {},
    tick(loud = 1) { tone(2100 + Math.random() * 300, 1500, 0.035, 0.03 * loud, 'triangle'); rub(5200, 3000, 0.02, 0.03 * loud, 1, 0, 0.05) },
    click(delay = 0) { tone(2600, 1900, 0.04, 0.05, 'square', delay); tone(1300, 1200, 0.09, 0.04, 'triangle', delay + 0.02) },
    hop() { rub(500, 1500, 0.22, 0.035, 0.8) },
    rustle() { for (let i = 0; i < 5; i++) rub(1800 + Math.random() * 2600, 5200, 0.07 + Math.random() * 0.09, 0.07, 0.7, i * 0.075 + Math.random() * 0.03, 0.3) },
    thud() { tone(150, 46, 0.2, 0.32); rub(420, 120, 0.09, 0.22, 0.6, 0, 0.03) },
    rub() { rub(900, 1500, 0.2, 0.09, 0.9, 0, 0.5) },
    creak() { for (let i = 0; i < 5; i++) tone(120 + Math.random() * 90, 70 + Math.random() * 50, 0.16, 0.05, 'sawtooth', i * 0.2 + Math.random() * 0.06); rub(300, 160, 1.1, 0.08, 2) },
    strike() { rub(3000, 4600, 0.16, 0.08, 1.3) },
  }
  return { toggle() { ctx ??= new AudioContext(); ctx.resume(); on = !on; return on }, ...(LOOK.draft ? office : plain as typeof office) }
}
