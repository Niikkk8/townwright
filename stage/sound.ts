// A few synthesised sounds, silent until asked for.
export function sounds() {
  let ctx = null, on = false, last = 0
  const tone = (freq, to, length, gain, type = 'sine', delay = 0) => {
    if (!on) return
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + length + 0.02)
  }
  return {
    toggle() { ctx ??= new AudioContext(); ctx.resume(); on = !on; return on },
    key() { const now = performance.now(); if (now - last < 65) return; last = now; tone(1500 + Math.random() * 500, 700, 0.03, 0.025, 'triangle') },
    split() { tone(180, 900, 0.45, 0.09, 'sawtooth'); tone(360, 1500, 0.4, 0.05) },
    create() { [392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.01, 0.5, 0.06, 'sine', i * 0.11)) },
    pulse() { tone(880, 440, 0.35, 0.05) },
    home() { tone(660, 990, 0.3, 0.07); tone(990, 1320, 0.35, 0.05, 'sine', 0.1) },
  }
}
