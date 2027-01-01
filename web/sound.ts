// Small sounds, all synthesised: brush dabs, footsteps, a landing thump, the sea far off. Starts after your first click.
import type { Crew } from './crew.ts'
import type * as THREE from 'three'
export class Sound {
  cam: THREE.PerspectiveCamera
  on: boolean
  next: number
  c!: AudioContext
  noise!: AudioBuffer
  out!: GainNode
  constructor(cam: THREE.PerspectiveCamera) { this.cam = cam; this.on = true; this.next = 0 }
  wake() {
    if (this.c || !this.on || !window.AudioContext || navigator.userActivation?.hasBeenActive === false) return
    const c = (this.c = new AudioContext()), n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.out = c.createGain(); this.out.gain.value = 0.5; this.out.connect(c.destination)
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain()
    s.buffer = n; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0.035; l.frequency.value = 0.09; lg.gain.value = 0.02
    l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(this.out); s.start(); l.start()
  }
  hiss(freq: number, q: number, vol: number, len: number, pan = 0, type: BiquadFilterType = 'bandpass') {
    const c = this.c; if (!c || vol < 0.002) return
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len); p.pan.value = Math.max(-0.8, Math.min(0.8, pan))
    s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random()); s.stop(t + len + 0.02)
  }
  near(pos: THREE.Vector3) { const d = this.cam.position.distanceTo(pos), v = pos.clone().applyMatrix4(this.cam.matrixWorldInverse); return { v: 1 / (1 + (d / 6) ** 2), pan: v.x / (d + 1) } }
  step() { this.hiss(260 + Math.random() * 120, 1.2, 0.16, 0.09) }
  land(pos: THREE.Vector3) { const k = this.near(pos); this.hiss(140, 0.8, 0.9 * k.v, 0.2, k.pan, 'lowpass') }
  update(dt: number, crew: Crew) {
    if (!this.c || (this.next -= dt) > 0) return
    for (const p of crew.list.values()) if (p.working && p.job?.pressed) { const k = this.near(p.pos); this.hiss(2300 + Math.random() * 1700 + p.tint * 120, 2.2, 0.2 * k.v, 0.045, k.pan); this.next = 0.05 + Math.random() * 0.03 }
  }
  toggle() { this.on = !this.on; if (!this.c && this.on) this.wake(); if (this.c) this.on ? this.c.resume() : this.c.suspend(); return this.on }
}
