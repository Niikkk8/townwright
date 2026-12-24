// The tapestry hung in a stone hall by candlelight, sewn as you watch.
import * as THREE from 'three'
import { story, placard } from './story.ts'
import { H, scene as compose, titleScene, endScene } from './compose.ts'
import { canvas, linen, sew, rng, WOOL, shade } from './stitch.ts'
import { U, timeline, focus, smooth } from './timeline.ts'
import { score, mixer, play, wav } from './sound.ts'

const $ = (id) => document.getElementById(id), data = JSON.parse($('data').textContent), manual = new URLSearchParams(location.search).has('manual')
const told = story(data)
const parts = [titleScene(told.title, data.commits.length), ...told.scenes.map((s, i) => ({ ...compose(s, i), big: !!s.comet || s.kind === 'sail', card: placard(s) })), endScene(told.title)]
const TL = timeline(parts), events = score(TL, 1 + data.commits.length)
const RES = parts.length > 12 ? 1.15 : 1.35, HIGH = 0.6, CH = H / U

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.5, 900)
const time = { value: 0 }, aniso = renderer.capabilities.getMaxAnisotropy()
renderer.outputColorSpace = THREE.LinearSRGBColorSpace // the pictures are already in screen colours

// ---- light: candles every few metres along the wall, their flames never quite still
const LIGHT = `
uniform float now;
float flick(float i){ return .86 + .08*sin(now*7.3+i*5.1) + .06*sin(now*13.7+i*2.3); }
vec3 candles(vec3 p, vec3 n){
  vec3 sum = vec3(0.); float cell = floor(p.x/6.5);
  for (int k=-1;k<=2;k++){ float i = cell+float(k); vec3 L = vec3(i*6.5, -5.3, 1.9) - p; float d = length(L);
    sum += vec3(1.,.66,.34) * max(dot(n, L/d), 0.) * flick(i) * 15. / (6. + d*d); }
  return sum;
}`
const VERT = `varying vec2 vU; varying vec3 vP; uniform float wave;
void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.); w.z += wave*(.085*sin(w.x*1.35) + .04*sin(w.x*3.1+1.7))*(1.2 - uv.y); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`
const material = (uniforms, body) => new THREE.ShaderMaterial({ uniforms: { now: time, wave: { value: 0 }, ...uniforms }, vertexShader: VERT, fragmentShader: `varying vec2 vU; varying vec3 vP;${LIGHT}\nfloat hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\n${body}` })

// ---- the cloth: one length of linen for each scene, colour and thread height painted separately
const tex = (c) => Object.assign(new THREE.CanvasTexture(c), { anisotropy: aniso, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
function length(part, i) {
  const w = part.w, col = canvas(Math.round(w * RES), Math.round(H * RES)), high = canvas(Math.round(w * HIGH), Math.round(H * HIGH))
  const g = col.getContext('2d'), h = high.getContext('2d')
  const map = tex(col), bump = tex(high)
  const mat = material({ map: { value: map }, bump: { value: bump }, texel: { value: new THREE.Vector2(1 / high.width, 1 / high.height) }, x0: { value: TL.segments[i].x }, wave: { value: 1 } }, `
    uniform sampler2D map, bump; uniform vec2 texel;
    void main(){
      vec3 c = texture2D(map, vU).rgb;
      float l = texture2D(bump, vU - vec2(texel.x,0.)).r, r = texture2D(bump, vU + vec2(texel.x,0.)).r, d = texture2D(bump, vU - vec2(0.,texel.y)).r, u = texture2D(bump, vU + vec2(0.,texel.y)).r;
      vec3 n = normalize(vec3((l-r)*1.9, (d-u)*1.9, 1.));
      float key = max(dot(n, normalize(vec3(-.45,.55,.7))), 0.);
      vec3 lit = vec3(.36,.34,.36) + vec3(.55,.5,.43)*key + candles(vP, n)*.5;
      float edge = smoothstep(0., .012, vU.y) * smoothstep(0., .012, 1.-vU.y);
      gl_FragColor = vec4(c * lit * mix(.72, 1., edge), 1.);
    }`)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w / U, CH, Math.round(w / 40), 6), mat)
  mesh.position.set(TL.segments[i].mid, 0, 0); scene.add(mesh)
  const L = { part, col, high, g, h, map, bump, n: 0, dirty: true }
  blank(L, i)
  return L
}
function blank(L, i) {
  L.g.setTransform(1, 0, 0, 1, 0, 0); L.h.setTransform(1, 0, 0, 1, 0, 0)
  L.g.save(); L.g.scale(RES, RES); linen(L.g, L.part.w, H, 41 + i)
  L.g.strokeStyle = 'rgba(70,50,34,.38)'; L.g.lineWidth = 1.4
  for (const p of L.part.under ?? []) { L.g.beginPath(); p.forEach((q, k) => (k ? L.g.lineTo(...q) : L.g.moveTo(...q))); L.g.stroke() }
  L.g.restore()
  L.h.fillStyle = '#404040'; L.h.fillRect(0, 0, L.high.width, L.high.height)
  const r = rng(7 + i)
  for (let y = 0; y < L.high.height; y += 2) { L.h.fillStyle = `rgba(255,255,255,${r() * 0.06})`; L.h.fillRect(0, y, L.high.width, 1) }
  for (let x = 0; x < L.high.width; x += 2) { L.h.fillStyle = `rgba(0,0,0,${r() * 0.07})`; L.h.fillRect(x, 0, 1, L.high.height) }
  L.g.lineCap = L.h.lineCap = 'round'
  L.n = 0; L.dirty = true
}
const cloths = parts.map(length)

// ---- the hall
function stone() {
  const c = canvas(1024, 1024), g = c.getContext('2d'), r = rng(99)
  g.fillStyle = '#1b1716'; g.fillRect(0, 0, 1024, 1024)
  for (let row = 0; row < 8; row++) for (let x = -(row % 2) * 110; x < 1024;) {
    const w = 190 + Math.floor(r() * 4) * 20, v = 50 + r() * 26, block = (bx) => { g.fillStyle = `rgb(${v + 6},${v},${v - 3})`; g.beginPath(); g.roundRect(bx + 5, row * 128 + 5, w - 9, 119, 9); g.fill(); g.fillStyle = 'rgba(255,230,200,.07)'; g.fillRect(bx + 10, row * 128 + 7, w - 20, 4) }
    block(x); if (x < 0) block(x + 1024); x += w
  }
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.22)' : 'rgba(255,235,210,.07)'; g.fillRect(r() * 1024, r() * 1024, 1 + r() * 3, 1 + r() * 3) }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
const span = TL.width + 140
const wall = new THREE.Mesh(new THREE.PlaneGeometry(span, 60), material({ map: { value: stone() }, rep: { value: new THREE.Vector2(span / 11, 60 / 11) } }, `
  uniform sampler2D map; uniform vec2 rep;
  void main(){ vec3 c = texture2D(map, vU*rep).rgb;
    float shadow = 1. - .55*smoothstep(1.6, 0., max(0., max(-4.5 - vP.y, vP.y - 4.3))) ;
    gl_FragColor = vec4(c*(vec3(.34,.33,.38) + candles(vP, vec3(0.,0.,1.))*1.25) * shadow, 1.); }`))
wall.position.set(TL.width / 2, 0, -0.7); scene.add(wall)

const wood = (x0, y, len, r, a, b) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20, 1), material({ a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }, `uniform vec3 a, b; void main(){ float up = clamp((vP.y - ${y.toFixed(3)})/${r.toFixed(3)}*.5+.5, 0., 1.); gl_FragColor = vec4(mix(a,b,pow(up,2.)) * (.7 + .3*hash(floor(vec2(vP.x*3., vP.y*70.)))), 1.); }`)); m.rotation.z = Math.PI / 2; m.position.set(x0 + len / 2, y, 0.06); scene.add(m); return m }
wood(-1.2, CH / 2 + 0.2, TL.width + 2.4, 0.11, '#241308', '#a06a34')
for (const x of [-1.25, TL.width + 1.25]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), new THREE.MeshBasicMaterial({ color: 0x8a6428 })); k.position.set(x, CH / 2 + 0.2, 0.06); scene.add(k) }
const ringGeo = new THREE.TorusGeometry(0.17, 0.035, 8, 22), iron = new THREE.MeshBasicMaterial({ color: 0x4a3f38 })
for (let x = 0.5; x < TL.width; x += 2.6) { const m = new THREE.Mesh(ringGeo, iron); m.position.set(x, CH / 2 + 0.11, 0.09); m.rotation.y = 0.5; scene.add(m) }

// candles on their iron brackets
const wax = new THREE.CylinderGeometry(0.13, 0.15, 1, 16), flameGeo = new THREE.PlaneGeometry(0.5, 0.9), glowGeo = new THREE.PlaneGeometry(3.4, 3.4)
const additive = (body, uniforms = {}) => { const m = material(uniforms, body); m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; return m }
for (let i = -1; i * 6.5 < TL.width + 8; i++) {
  const x = i * 6.5, h = 0.55 + ((i * 7919) % 5 + 5) % 5 * 0.09, y = -5.95
  const c = new THREE.Mesh(wax, material({}, `void main(){ float up = clamp((vP.y - (${(y).toFixed(2)}))/${h.toFixed(2)}+.5,0.,1.); gl_FragColor = vec4(mix(vec3(.30,.22,.14), vec3(1.,.82,.54), pow(up,2.5)), 1.); }`))
  c.scale.y = h; c.position.set(x, y, 0.55); scene.add(c)
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.09, 18), iron); dish.position.set(x, y - h / 2 - 0.04, 0.55); scene.add(dish)
  const fl = new THREE.Mesh(flameGeo, additive(`void main(){ float k = float(${i + 2}); vec2 p = (vU - vec2(.5,.3))*vec2(2.,1.6); p.x += .1*sin(now*9.+k*4.+vU.y*5.)*vU.y; p.y *= mix(1.,.52,step(0.,p.y));
      float d = length(vec2(p.x*(1.55+max(p.y,0.)*2.2), p.y)); float body = smoothstep(.55,.12,d); vec3 col = mix(vec3(1.,.36,.05), vec3(1.,.93,.66), smoothstep(.42,.05,d)); col = mix(col, vec3(.2,.35,.9), smoothstep(.2,0.,length(p+vec2(0.,.34)))*.6); gl_FragColor = vec4(col*body*flick(k), 1.); }`))
  fl.position.set(x, y + h / 2 + 0.24, 0.62); scene.add(fl)
  const glow = new THREE.Mesh(glowGeo, additive(`void main(){ float d = length(vU-.5)*2.; gl_FragColor = vec4(vec3(1.,.55,.2)*pow(max(0.,1.-d),2.6)*.26*flick(float(${i + 2})), 1.); }`))
  glow.position.set(x, y + h / 2 + 0.3, 0.7); scene.add(glow)
}
// dust in the light
{
  const r = rng(5), n = 700, p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { p[i * 3] = r() * (TL.width + 20) - 10; p[i * 3 + 1] = r() * 12 - 6; p[i * 3 + 2] = 0.6 + r() * 7 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  const m = new THREE.ShaderMaterial({ uniforms: { now: time, scale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float now, scale; varying float a; void main(){ vec3 q = position; q.y += sin(now*.3 + position.x*7.)*.35; q.x += sin(now*.21 + position.y*5.)*.3; vec4 v = modelViewMatrix*vec4(q,1.); a = .5+.5*sin(now*.8+position.x*13.); gl_PointSize = scale*30./-v.z; gl_Position = projectionMatrix*v; }', fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.78,.5)*max(0.,1.-d)*.16*a, 1.); }' })
  scene.add(new THREE.Points(g, m))
}

// ---- the needle and the thread it trails
const needle = new THREE.Group()
{
  const steel = material({}, 'void main(){ float s = fract(vP.x*1.7 + vP.y*2.3); gl_FragColor = vec4(mix(vec3(.32,.34,.38), vec3(1.,.96,.86), pow(.5+.5*sin(s*6.283),5.)), 1.); }')
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 1.2, 10), steel); body.position.y = 0.78
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.18, 10), steel); tip.rotation.x = Math.PI; tip.position.y = 0.09
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.017, 8, 16), steel); eye.position.y = 1.42; eye.scale.set(0.75, 1.5, 1)
  needle.add(body, tip, eye); needle.visible = false; scene.add(needle)
}
let thread = null
const threadMat = new THREE.MeshBasicMaterial()
function threadTo(from, to, colour) {
  thread?.geometry.dispose(); if (thread) scene.remove(thread)
  thread = null
  if (!from) return
  const mid = from.clone().lerp(to, 0.5); mid.y -= 0.7; mid.z += 0.25
  threadMat.color.setStyle(colour, THREE.LinearSRGBColorSpace)
  thread = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 30, 0.022, 6), threadMat)
  scene.add(thread)
}

// ---- words about each scene, on the wall below it (drawn in the canvas so films carry them)
const card = canvas(1600, 170), cg = card.getContext('2d'), cardTex = new THREE.CanvasTexture(card)
const hud = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const plate = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, depthTest: false }))
hud.add(plate)
let shown = -1
function caption(i) {
  if (i === shown) return
  shown = i
  cg.clearRect(0, 0, 1600, 170)
  const c = parts[i]?.card
  if (!c) { cardTex.needsUpdate = true; return }
  // a soft dark patch behind the words, so a candle passing under them does not fight them
  cg.save(); cg.translate(800, 85); cg.scale(1, 0.11); const dim = cg.createRadialGradient(0, 0, 0, 0, 0, 800); dim.addColorStop(0, 'rgba(14,9,7,.92)'); dim.addColorStop(0.62, 'rgba(14,9,7,.8)'); dim.addColorStop(1, 'rgba(14,9,7,0)'); cg.fillStyle = dim; cg.fillRect(-800, -800, 1600, 1600); cg.restore()
  cg.textAlign = 'center'; cg.shadowColor = 'rgba(0,0,0,.95)'; cg.shadowBlur = 14
  cg.fillStyle = '#f6ead0'; cg.font = '600 48px "Familjen Grotesk", sans-serif'
  let s = c.subject
  while (s.length > 8 && cg.measureText(s).width > 1420) s = s.slice(0, -2).trimEnd() + '…', s = s.replace(/……$/, '…')
  cg.fillText(s, 800, 66); cg.fillStyle = '#c9ae7c'; cg.font = '400 38px "Familjen Grotesk", sans-serif'; cg.fillText(c.detail, 800, 122)
  cardTex.needsUpdate = true
}

// ---- time
let W = 1280, Hh = 720, t = 0
function sewTo(i, frac) {
  const L = cloths[i], st = L.part.stitches
  if (L.n && frac < st[L.n - 1].t) blank(L, i) // wound back: start this length again
  let n = L.n
  while (n < st.length && st[n].t <= frac) n++
  for (let k = L.n; k < n; k++) sew(L.g, L.h, st[k], RES, HIGH)
  if (n !== L.n) { L.n = n; L.dirty = true }
}
function flush() { for (const L of cloths) if (L.dirty) { L.map.needsUpdate = L.bump.needsUpdate = true; L.dirty = false } }

const V = new THREE.Vector3(), TIP = new THREE.Vector3(), at = new THREE.Vector3()
let tipReady = false
function frame(now, dt = 1 / 60) {
  t = now; time.value = now
  const S = TL.segments
  let cur = 0
  while (cur < S.length - 1 && now >= S[cur + 1].from) cur++
  S.forEach((s, i) => sewTo(i, now >= TL.body ? 1 : (now - s.from) / s.sew))

  // needle: on the latest stitch of the figure being sewn
  const s = S[cur], L = cloths[cur], frac = (now - s.from) / s.sew
  let last = null
  if (frac > 0 && frac < 1) for (let k = L.n - 1; k >= 0 && k > L.n - 500; k--) if (L.part.stitches[k].lead) { last = L.part.stitches[k]; break }
  if (!last && frac > 0 && frac < 1 && L.n) last = L.part.stitches[L.n - 1]
  if (last) {
    at.set(s.x + last.x2 / U, CH / 2 - last.y2 / U, 0.14)
    if (!tipReady) TIP.copy(at); else TIP.lerp(at, 1 - Math.exp(-dt * 13))
    tipReady = true
    const bob = Math.abs(Math.sin(now * 17)) * 0.2
    needle.visible = true; needle.position.set(TIP.x, TIP.y, TIP.z + 0.1 + bob); needle.rotation.set(0.75, 0, -0.75 + Math.sin(now * 5) * 0.12)
    needle.updateMatrixWorld(); V.set(0, 1.42, 0).applyMatrix4(needle.matrixWorld)
    threadTo(V.clone(), new THREE.Vector3(at.x, at.y, 0.12), shade(last.c[0] === '#' ? last.c : WOOL.ink, 0))
  } else { needle.visible = false; tipReady = false; threadTo(null) }

  // camera: close on the work, then far enough back to see how long it has grown
  const aspect = W / Hh, tan = Math.tan((cam.fov * Math.PI) / 360)
  const dist = Math.max(11.9 / 2 / tan, 14.5 / 2 / tan / aspect)
  const fx = focus(TL, Math.min(now, TL.body - 0.001))
  const sway = Math.sin(now * 0.37) * 0.35
  const close = V.set(fx + sway, -0.85 + Math.sin(now * 0.53) * 0.08, dist), look = new THREE.Vector3(fx, -0.8, 0)
  const open = smooth((now - 0.1) / 3.0) // the first stitches are watched from near
  const near = new THREE.Vector3(S[0].mid - 0.4, 0.8, Math.max(dist * 0.66, 14.2 / 2 / tan / aspect))
  cam.position.lerpVectors(near, close, open); look.lerpVectors(new THREE.Vector3(S[0].mid, 0.7, 0), new THREE.Vector3(fx, -0.8, 0), open)
  const fin = smooth((now - TL.body) / (TL.finale * 0.8))
  if (fin > 0) {
    const reach = Math.min(TL.width, 90)
    cam.position.lerp(V.set(TL.width + 7, 1.2, 15 + Math.max(0, 1.6 - aspect) * 14), fin)
    look.lerp(V.set(TL.width - reach * 0.34, -0.9, 0), fin)
  }
  cam.lookAt(look)
  caption(fin > 0.15 ? -1 : cur)
  plate.material.opacity = smooth((now - s.from - 0.35) / 0.4) * (1 - smooth((now - s.from - s.hold + 0.2) / 0.2))
  flush()
  renderer.autoClear = true; renderer.render(scene, cam); renderer.autoClear = false; renderer.render(hud, flat)
}

function size(w = innerWidth, h = innerHeight) {
  W = w; Hh = h
  renderer.setPixelRatio(manual ? 1 : Math.min(devicePixelRatio, 1.5)); renderer.setSize(w, h, false)
  cam.aspect = w / h; cam.updateProjectionMatrix()
  const pw = Math.min(1.7, 1560 / w * 1), ph = (pw * w * 170) / 1600 / h
  plate.scale.set(Math.min(1, pw * 0.62), ph * 0.62, 1); plate.position.set(0, -1 + ph * 0.62 + 0.02, 0)
  frame(t)
}

// ---- controls
let playing = false, muted = true, mix = null, next = 0, recording = null
const bar = $('bar'); bar.max = TL.duration
const sync = () => { $('play').textContent = playing ? 'Pause' : t >= TL.duration ? 'Again' : 'Play'; $('sound').textContent = muted ? 'Sound off' : 'Sound on' }
function cue() { next = events.findIndex((e) => e.t >= t); if (next < 0) next = events.length }
function audio() { mix ??= mixer(new AudioContext()); mix.ctx.resume() }
$('play').onclick = () => { if (t >= TL.duration) t = 0; playing = !playing; if (playing && !muted) audio(); cue(); sync() }
$('sound').onclick = () => { muted = !muted; if (!muted) audio(); cue(); sync() }
bar.oninput = () => { t = +bar.value; cue(); frame(t); sync() }
addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); $('play').click() } if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { t = Math.max(0, Math.min(TL.duration, t + (e.code === 'ArrowRight' ? 2 : -2))); bar.value = t; cue(); frame(t) } })

const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
const slug = told.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-tapestry'
const note = (m) => { $('note').textContent = m; $('note').hidden = !m }

// the whole cloth, finished, as one long picture
function picture() {
  const total = parts.reduce((s, p) => s + p.w, 0), k = Math.min(1, 16000 / total), out = canvas(Math.round(total * k), Math.round(H * k)), g = out.getContext('2d')
  cloths.forEach((L, i) => sewTo(i, 1))
  let x = 0
  for (const L of cloths) { g.drawImage(L.col, x, 0, L.part.w * k + 1, H * k); x += L.part.w * k }
  frame(t)
  return out
}
$('picture').onclick = () => { note('Sewing the whole length…'); setTimeout(() => picture().toBlob((b) => { save(b, slug + '.jpg'); note('Saved ' + slug + '.jpg') }, 'image/jpeg', 0.9), 30) }

$('film').onclick = () => {
  if (recording) return recording.stop()
  if (!window.MediaRecorder) return note('This browser cannot record. Try Chrome, Edge or Firefox.')
  audio()
  const sink = mix.ctx.createMediaStreamDestination(); mix.comp.connect(sink)
  const stream = $('view').captureStream(60); for (const tr of sink.stream.getAudioTracks()) stream.addTrack(tr)
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)), bits = []
  recording = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7e6 })
  recording.ondataavailable = (e) => e.data.size && bits.push(e.data)
  recording.onstop = () => { mix.comp.disconnect(sink); const full = t >= TL.duration; save(new Blob(bits, { type }), slug + (type.includes('mp4') ? '.mp4' : '.webm')); recording = null; $('film').textContent = 'Film'; note(full ? 'Film saved.' : 'Film saved (stopped early).') }
  t = 0; muted = false; playing = true; cue(); frame(0); sync(); recording.start(); $('film').textContent = 'Stop'; note('')
}

let prev = performance.now()
function loop(now) {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now
  if (playing) {
    t = Math.min(TL.duration, t + dt); bar.value = t
    if (!muted && mix) while (next < events.length && events[next].t <= t + 0.08) { const e = events[next++]; if (e.t > t - 0.2) play(mix, e, mix.ctx.currentTime + Math.max(0, e.t - t)) }
    frame(t, dt)
    if (t >= TL.duration) { playing = false; sync(); if (recording) setTimeout(() => recording?.stop(), 600) }
  } else if (t > 0) frame(t, dt)
  requestAnimationFrame(loop)
}

await document.fonts.load('600 40px "Familjen Grotesk"')
await document.fonts.load('400 30px "Familjen Grotesk"')
addEventListener('resize', () => size())
size()
window.tapestry = { duration: TL.duration, segments: TL.segments, scenes: told.scenes, frame: (x, dt) => frame(x, dt), size, picture, sound: async () => new Uint8Array(await (await wav(events, TL.duration)).arrayBuffer()) }
document.body.classList.add('ready')
if (!manual) { frame(0); playing = true; sync(); requestAnimationFrame(loop) }
