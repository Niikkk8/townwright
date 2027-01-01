// Quiet air, made in code: sea, wind, a bird now and then, a wooden knock when a line goes in. Off until asked for.
export class Sound {
  last: number
  on: boolean
  c!: AudioContext
  out!: GainNode
  constructor() { this.on = false; this.last = 0 }
  toggle() { this.on = !this.on; if (this.on && !this.c) this.make(); if (this.c) { this.c.resume(); this.out.gain.setTargetAtTime(this.on ? 0.5 : 0, this.c.currentTime, 0.6) } return this.on }
  make() {
    const c = (this.c = new AudioContext()), out = (this.out = c.createGain()); out.gain.value = 0; out.connect(c.destination); const n = c.createBuffer(1, c.sampleRate * 6, c.sampleRate), d = n.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { q = q * 0.985 + (Math.random() * 2 - 1) * 0.06; d[i] = q * Math.min(1, i / 9000, (d.length - i) / 9000) }
    for (const [f, g, r] of [[320, 0.5, 0.09], [900, 0.16, 0.05]]) { const s = c.createBufferSource(), k = c.createBiquadFilter(), v = c.createGain(), l = c.createOscillator(), a = c.createGain(); s.buffer = n; s.loop = true; k.type = 'lowpass'; k.frequency.value = f; v.gain.value = g; l.frequency.value = r; a.gain.value = g * 0.5; l.connect(a).connect(v.gain); s.connect(k).connect(v).connect(out); s.start(); l.start() }
  }
  tone(f: number, to: number, len: number, g: number, type: OscillatorType = 'sine') { const c = this.c, t = c.currentTime, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(v).connect(this.out); o.start(); o.stop(t + len + 0.05) }
  tick(now: number, busy: boolean, night: number) { if (!this.on) return; if (busy && now - this.last > 0.34) { this.last = now; this.tone(210 + Math.random() * 60, 120, 0.09, 0.07, 'triangle') } if (night < 0.5 && Math.random() < 0.0035) { const f = 2100 + Math.random() * 900; for (let i = 0; i < 3; i++) setTimeout(() => this.on && this.tone(f * (1 + i * 0.06), f * 1.25, 0.11, 0.018), i * 140) } }
}
