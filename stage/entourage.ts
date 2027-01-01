// Who is out on the drawing: people walking between files, trams between folders, inspectors from the tests, and a surveyor
// wherever a note says something is still to be done. Nobody is there for show: each walker and each tram is one import, on its
// way from the file used to the file using it.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { STYLE, rgb, run, seg } from './ink.ts'
import { TEST } from './facts.ts'
import { WIDE } from './screens.ts'
import type { World } from './world.ts'
import type { Links } from './links.ts'
import type { Building, Ctx, Listeners, Road, Seg, Spot } from './types.ts'

const WALKERS = 22, INSPECTORS = 4, SURVEYORS = 5, TRAMS = 8, FEW = 10 // fewer imports than FEW: no traffic at all
const RATE = 8, TALL = 0.95, PX = 30, TRAM_PX = 21, MOST = 2.4 // steps a second; a person's height; never smaller than this on the screen, up to MOST times life size
const CW = 128, CH = 144, UNIT = 122, COLS = 12, KINDS = 6, FOOT = 9 // the picture of everybody: a cell, a unit in it, poses across, people down
const STAND = 8, PLAN = 9, POINT = 11, INSPECTOR = 4, SURVEYOR = 5
const TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]

// ---- the people. Drawn once, when the page opens, on four sheets: ink, body, what they carry, and the gap kept clear around them
function figures() {
  const sheets = [0, 1, 2, 3].map(() => { const g = Object.assign(document.createElement('canvas'), { width: CW * COLS, height: CH * KINDS }).getContext('2d', { willReadFrequently: true }); g!.fillStyle = '#000'; g!.fillRect(0, 0, CW * COLS, CH * KINDS); g!.lineJoin = g!.lineCap = 'round'; return g })
  const [ink, body, prop, halo] = sheets, T = 3.4 // the width of a line
  let ox = 0, oy = 0
  const trace = (g: CanvasRenderingContext2D, pts: Spot[], shut?: boolean) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](ox + x * UNIT, oy - y * UNIT)); if (shut) g.closePath() }
  const stroke = (g: CanvasRenderingContext2D, w: number, c: string) => { g.lineWidth = w; g.strokeStyle = c; g.stroke() }, flood = (g: CanvasRenderingContext2D, c: string) => { g.fillStyle = c; g.fill() }
  // one part of somebody, in front of whatever was drawn before. w: how thick, for an arm or a leg. held: it is a thing, not a person
  const limb = (pts: Spot[], w: number, held = false) => { const n = w * UNIT; for (const g of sheets) trace(g!, pts); stroke(ink!, n + T * 2, '#fff'); stroke(ink!, n, '#000'); stroke(body!, n + T * 2, '#fff'); stroke(prop!, n + T * 2, held ? '#fff' : '#000'); stroke(halo!, n + T * 2 + 9, '#fff') }
  const part = (pts: Spot[], held = false) => { for (const g of sheets) trace(g!, pts, true); flood(ink!, '#000'); stroke(ink!, T, '#fff'); flood(body!, '#fff'); stroke(body!, T, '#fff'); flood(prop!, held ? '#fff' : '#000'); stroke(prop!, T, held ? '#fff' : '#000'); flood(halo!, '#fff'); stroke(halo!, T + 9, '#fff') }
  const mark = (pts: Spot[], w = T * 0.8) => { trace(ink!, pts); stroke(ink!, w, '#fff') }
  const disc = (x: number, y: number, r: number, a = 0, b = TAU) => Array.from({ length: 19 }, (_, i) => [x + Math.cos(a + ((b - a) * i) / 18) * r, y + Math.sin(a + ((b - a) * i) / 18) * r])

  for (let kind = 0; kind < KINDS; kind++) for (let pose = 0; pose < COLS; pose++) {
    ox = CW * (pose + 0.5); oy = CH * (kind + 1) - FOOT
    ink!.save(); for (const g of sheets) { g!.save(); g!.beginPath(); g!.rect(CW * pose + 1, CH * kind + 1, CW - 2, CH - 2); g!.clip() }
    const walks = pose < 8 && kind !== SURVEYOR, ph = (pose / 8) * TAU, x0 = kind === SURVEYOR ? -0.24 : -0.02
    // a leg from the hip: the thigh swings, the knee gives as it comes forward
    const leg = (p: number): Spot[] => {
      const thigh = walks ? 0.46 * Math.sin(p) : (p ? 0.1 : -0.08), bend = walks ? 0.08 + 0.95 * Math.max(0, Math.cos(p)) ** 1.6 : 0.04, shin = thigh - bend
      const k = [Math.sin(thigh) * 0.25, -Math.cos(thigh) * 0.25], f = [k[0] + Math.sin(shin) * 0.24, k[1] - Math.cos(shin) * 0.24]
      return [[0, 0], k, f, [f[0] + 0.065 * Math.cos(shin * 0.6), f[1] + 0.065 * Math.sin(shin * 0.6) - 0.004]]
    }
    const far = leg(ph + Math.PI), near = leg(walks ? ph : 0), hip = 0.035 - Math.min(far[2][1], far[3][1], near[2][1], near[3][1])
    const stoop = kind === SURVEYOR && pose < 6 ? 0.1 : 0, lean = (walks ? 0.02 : 0) + stoop, at = (x: number, y: number) => [x0 + x + (lean * Math.max(0, y - hip)) / 0.3, y - stoop * 0.35 * Math.max(0, y - hip)], sway = walks ? Math.sin(ph) * 0.03 : 0
    const put = (l: Spot[]) => l.map(([x, y]) => [x0 + x, hip + y]), S = at(0, hip + 0.27), H = at(0.02, hip + 0.41)
    const arm = (a: number, b: number, w = 0.034) => limb([S, [S[0] + Math.sin(a) * 0.14, S[1] - Math.cos(a) * 0.14], [S[0] + Math.sin(a) * 0.14 + Math.sin(b) * 0.13, S[1] - Math.cos(a) * 0.14 - Math.cos(b) * 0.13]], w)
    const hand = (a: number, b: number) => [S[0] + Math.sin(a) * 0.14 + Math.sin(b) * 0.13, S[1] - Math.cos(a) * 0.14 - Math.cos(b) * 0.13]
    const swing = walks ? 0.5 * Math.sin(ph) : 0.06, reads = pose === PLAN || pose === PLAN + 1

    if (kind === SURVEYOR) { // the instrument on its three legs
      const t = [0.2, 0.62]
      for (const x of [0.2, 0.05, 0.36]) limb([[t[0], t[1] - 0.05], [x, 0.0]], x === 0.2 ? 0.006 : 0.014, true)
      part([[t[0] - 0.05, t[1] - 0.05], [t[0] + 0.05, t[1] - 0.05], [t[0] + 0.035, t[1]], [t[0] - 0.035, t[1]]], true)
      part([[t[0] - 0.1, t[1] + 0.01], [t[0] + 0.13, t[1] + 0.09], [t[0] + 0.1, t[1] + 0.17], [t[0] - 0.13, t[1] + 0.09]], true); mark(disc(t[0], t[1] + 0.09, 0.028))
    }
    if (kind !== 1) arm(reads ? 1.1 : -swing, reads ? 1.75 : -swing + 0.35)
    limb(put(far), kind === 1 ? 0.036 : 0.05); limb(put(near), kind === 1 ? 0.036 : 0.054)
    // what each of them wears
    if (kind === 0) { const y = hip - 0.13; part([at(-0.075, hip + 0.29), at(0.06, hip + 0.29), at(0.085, hip + 0.08), [x0 + 0.115 + sway, y], [x0 - 0.12 + sway * 1.6, y - 0.01], at(-0.085, hip + 0.06)]); mark([at(0.045, hip + 0.28), at(0.06, hip + 0.05), [x0 + 0.075 + sway, y + 0.01]]) } // a long coat
    if (kind === 1) { const y = hip - 0.2; part([at(-0.06, hip + 0.29), at(0.055, hip + 0.29), at(0.045, hip + 0.09), [x0 + 0.14 + sway * 1.5, y], [x0 - 0.15 + sway * 2, y], at(-0.05, hip + 0.09)]); mark([at(-0.05, hip + 0.09), at(0.045, hip + 0.09)]); mark([at(0.0, hip + 0.05), [x0 + 0.02 + sway * 2, y + 0.02]]) } // a dress
    if (kind === 2 || kind === 3 || kind === INSPECTOR || kind === SURVEYOR) { part([at(-0.075, hip + 0.29), at(0.06, hip + 0.29), at(0.075, hip + 0.1), at(0.07, hip - 0.04), at(-0.08, hip - 0.04), at(-0.08, hip + 0.1)]); if (kind !== 3) mark([at(-0.078, hip + 0.1), at(0.074, hip + 0.1)]); if (kind > 3) mark([at(0.02, hip + 0.28), at(0.03, hip - 0.03)]) }
    if (kind === 3) { part([at(-0.08, hip + 0.27), at(-0.16, hip + 0.24), at(-0.175, hip + 0.05), at(-0.085, hip + 0.03)], true); limb([at(-0.02, hip + 0.31), at(-0.13, hip + 0.33 + sway), at(-0.24, hip + 0.3 + sway * 2 + (walks ? Math.sin(ph * 2) * 0.02 : -0.06))], 0.022, true) } // a rucksack, and a scarf in the wind
    // the head
    part(disc(H[0], H[1], 0.062))
    if (kind === 0) { part([[H[0] - 0.06, H[1] + 0.045], [H[0] - 0.045, H[1] + 0.115], [H[0] + 0.05, H[1] + 0.115], [H[0] + 0.06, H[1] + 0.045]]); limb([[H[0] - 0.1, H[1] + 0.04], [H[0] + 0.105, H[1] + 0.04]], 0.008) }
    if (kind === 1) part([[H[0] + 0.035, H[1] + 0.06], [H[0] - 0.03, H[1] + 0.085], [H[0] - 0.09, H[1] + 0.04], [H[0] - 0.105 - sway * 0.4, H[1] - 0.075], [H[0] - 0.035, H[1] - 0.06], [H[0] - 0.02, H[1] + 0.02]], true)
    if (kind === 2 || kind === SURVEYOR) { part(disc(H[0], H[1] + 0.025, 0.07, 0, Math.PI), kind === SURVEYOR); limb([[H[0] - 0.075, H[1] + 0.024], [H[0] + 0.12, H[1] + 0.024]], 0.008, kind === SURVEYOR) }
    if (kind === 3) part([[H[0] + 0.06, H[1] + 0.03], [H[0] + 0.02, H[1] + 0.08], [H[0] - 0.06, H[1] + 0.06], [H[0] - 0.07, H[1] - 0.01], [H[0] - 0.02, H[1] + 0.025]])
    if (kind === INSPECTOR) { part([[H[0] + 0.045, H[1] + 0.035], [H[0] + 0.03, H[1] + 0.082], [H[0] - 0.05, H[1] + 0.075], [H[0] - 0.066, H[1] + 0.03]]); limb([[H[0] - 0.02, H[1] + 0.034], [H[0] + 0.12, H[1] + 0.03]], 0.008) }
    // the near arm, with what is in it
    if (kind === SURVEYOR) { const up = pose % 4 > 1; if (pose < 6) arm(1.15, up ? 2.1 : 1.75); else { arm(0.5, 1.9); const h = hand(0.5, 1.9); part([[h[0] - 0.03, h[1] - 0.02], [h[0] + 0.07, h[1] + 0.03], [h[0] + 0.04, h[1] + 0.13], [h[0] - 0.06, h[1] + 0.08]], true) } }
    else if (reads) { // the plan is unrolled, and moves a little
      const f = pose === PLAN ? 0 : 0.022, a = hand(1.15, 1.8)
      part([[a[0] - 0.03, a[1] + 0.13], [a[0] + 0.21, a[1] + 0.17 + f], [a[0] + 0.25, a[1] - 0.12 - f], [a[0] + 0.01, a[1] - 0.15 + f]], true)
      for (const v of [0.08, 0.02, -0.04]) mark([[a[0] + 0.035, a[1] + v], [a[0] + 0.19, a[1] + v + 0.025]], 2)
      arm(1.15, 1.8)
    } else if (pose === POINT) { const p = [0, hand(0.5, 1.6)] as [number, Spot]; arm(0.5, 1.6); part([[p[1][0], p[1][1] - 0.05], [p[1][0] + 0.09, p[1][1] - 0.02], [p[1][0] + 0.05, p[1][1] + 0.12], [p[1][0] - 0.04, p[1][1] + 0.09]], true); arm(2.2, 2.5) }
    else if (kind === 0 || kind === 1) { const y = hip + (kind ? 0.26 : 0.13), s = sway * 0.4; if (kind) limb([[x0 - 0.2, y + 0.16 + s], [x0 + 0.16, y - 0.05 + s]], 0.036, true); else limb([[x0 - 0.21, y - 0.03 + s], [x0 + 0.19, y + 0.03 + s]], 0.044, true); arm(kind ? 0.95 : -0.35, kind ? 2.7 : 1.5) } // a rolled drawing, on the shoulder or under the arm
    else if (kind === 2) { const y = hip + 0.3, s = sway * 0.5; limb([[x0 - 0.38, y + 0.02 + s], [x0 + 0.38, y + 0.02 - s]], 0.018, true); limb([[x0 + 0.38, y - 0.09 - s], [x0 + 0.38, y + 0.13 - s]], 0.012, true); arm(0.6, 2.9) } // a T-square as long as himself
    else if (kind === INSPECTOR) { arm(0.35, 1.7); const h = hand(0.35, 1.7); part([[h[0] - 0.02, h[1] - 0.03], [h[0] + 0.09, h[1] + 0.01], [h[0] + 0.05, h[1] + 0.15], [h[0] - 0.055, h[1] + 0.11]], true) }
    else arm(swing, swing + 0.4)
    for (const g of sheets) g!.restore(); ink!.restore()
  }
  const w = CW * COLS, h = CH * KINDS, out = new Uint8Array(w * h * 4)
  sheets.forEach((g, c) => { const px = g!.getImageData(0, 0, w, h).data; for (let i = 0; i < w * h; i++) out[i * 4 + c] = px[i * 4] })
  const t = new THREE.DataTexture(out, w, h); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}

// Everybody in one draw: a flat shadow and an upright figure each, turned about y towards the eye.
const crowdShader = {
  vertexShader: `
uniform vec2 view; uniform float ratio;
attribute vec3 corner; attribute vec4 at, who; // at: place, how much of them is there. who: pose, kind, which way, colour
varying vec2 uv_; flat varying vec4 k; flat varying float far;
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  if (at.w <= .01) return;
  vec4 c = viewMatrix * vec4(at.xyz, 1.);
  if (-c.z < .4) return;
  float px = projectionMatrix[1][1] * view.y * .5 / -c.z / ratio * ${TALL}, s = ${TALL} * clamp(${PX.toFixed(1)} / px, 1., ${MOST.toFixed(2)});
  far = smoothstep(64., 34., px * s / ${TALL});
  vec2 r = vec2(viewMatrix[0][0], viewMatrix[2][0]); r = normalize(r);
  vec2 q = vec2((corner.x - .5) * ${(CW / UNIT).toFixed(4)}, corner.y * ${(CH / UNIT).toFixed(4)} - ${(FOOT / UNIT).toFixed(4)}) * s;
  vec3 p = at.xyz;
  if (corner.z > .5) { p.xz += r * q.x; p += vec3(q.y * .55, .006, -q.y * .4); } // thrown to the right and behind, like every shadow here
  else { p.xz += r * q.x; p.y += q.y; }
  uv_ = vec2((who.x + mix(corner.x, 1. - corner.x, step(who.z, 0.))) / ${COLS}., (who.y + 1. - corner.y) / ${KINDS}.);
  k = vec4(corner.z, at.w, who.w, who.y);
  vec4 v = viewMatrix * vec4(p, 1.); if (corner.z < .5) v.xyz *= .997;
  gl_Position = projectionMatrix * v;
}`,
  fragmentShader: `
uniform sampler2D map; uniform vec3 deep, face, line, line2, mint, gold; varying vec2 uv_; flat varying vec4 k; flat varying float far;
void main(){
  vec4 t = texture2D(map, uv_);
  float a = k.x > .5 ? t.g * .8 : t.a;
  if (k.x > .5) { if (a * k.y < .4) discard; gl_FragColor = vec4(deep * .8, 1.); return; }
  float w = max(fwidth(t.a), .02); a = smoothstep(.5 - w, .5 + w, a) * k.y;
  if (a < .04) discard;
  vec3 own = k.z > 1.5 ? gold : k.z > .5 ? mint : line, wear = k.z > .5 && k.z < 1.5 ? mint : k.z < -.5 ? line2 : line;
  // from near by they are line work; from high up, touched in with white
  vec3 near = mix(mix(face, own, t.b * .92), t.b > .5 ? deep : line, t.r), away = mix(mix(wear, own, t.b), deep, t.r * .26);
  vec3 c = mix(near, away, far);
  gl_FragColor = vec4(mix(deep, c, smoothstep(.25, .6, t.g)), a);
}` }

// ---- the tram: lines with a width in pixels, and the sides they lie on, in one geometry
function carriage() {
  const a: number[] = [], b: number[] = [], how: number[] = [], index: number[] = [] // how: end, side, width in pixels (0: a point of a side), tone
  const quad = () => { const n = a.length / 3 - 4; index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3) }
  const wire = (p: Spot, q: Spot, px = 1.3, tone = 3) => { for (const end of [0, 1]) for (const side of [-1, 1]) { a.push(...p); b.push(...q); how.push(end, side, px, tone) } quad() }
  const side = (pts: Spot[], tone: number) => { for (const p of [pts[0], pts[1], pts[3], pts[2]]) { a.push(...p); b.push(...p); how.push(0, 0, 0, tone) } quad() }
  const box = (w: number, y0: number, y1: number, l: number, tones: number[], px: number, nose = 0) => { // x across, z along; the ends lean in by nose at the top
    const X = w / 2, Z = l / 2, P = (x: number, y: number, z: number) => [x * X, y ? y1 : y0, z * (Z - (y ? nose : 0))]
    side([P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1)], tones[0]); side([P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1)], tones[0])
    side([P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1)], tones[0]); side([P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1)], tones[0]); side([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], tones[1])
    if (px) { for (const y of [0, 1]) { const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => P(x, y, z)); c.forEach((p, i) => wire(p, c[(i + 1) % 4], px)) } for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) wire(P(x, 0, z), P(x, 1, z), px) }
  }
  const shadow = [[-0.42, 0.01, 1.3], [0.42, 0.01, 1.3], [1.02, 0.01, 0.95], [1.02, 0.01, -1.6], [0.2, 0.01, -1.65], [-0.42, 0.01, -1.25]]
  side([shadow[0], shadow[1], shadow[2], shadow[5]], 2); side([shadow[5], shadow[2], shadow[3], shadow[4]], 2)
  box(0.7, 0.05, 0.2, 2.1, [2, 2], 0); box(0.84, 0.18, 0.98, 2.6, [0, 1], 1.7, 0.09); box(0.5, 0.98, 1.1, 1.7, [0, 1], 1)
  for (const x of [-0.426, 0.426]) { // windows with the light on, a door in the middle, a rail along the side
    for (const z of [-1.02, -0.66, -0.3, 0.3, 0.66, 1.02]) side([[x, 0.52, z - 0.14], [x, 0.52, z + 0.14], [x, 0.84, z + 0.14], [x, 0.84, z - 0.14]], 5)
    wire([x, 0.42, -1.28], [x, 0.42, 1.28], 1, 4)
    for (const z of [-0.13, 0, 0.13]) wire([x, 0.22, z], [x, 0.86, z], 1, 4)
  }
  for (const s of [-1, 1]) { side([[-0.3, 0.54, s * 1.265], [0.3, 0.54, s * 1.265], [0.28, 0.84, s * 1.232], [-0.28, 0.84, s * 1.232]], 5); wire([-0.2 * s, 0.3, s * 1.31], [0.2 * s, 0.3, s * 1.31], 2.4, 5) }
  for (const s of [-1, 1]) { wire([0, 1.1, -0.35], [s * 0.16, 1.27, -0.05], 1, 4); wire([s * 0.16, 1.27, -0.05], [0, 1.46, -0.35], 1, 4) }
  wire([-0.34, 1.46, -0.35], [0.34, 1.46, -0.35], 1.5)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(b, 3)); g.setAttribute('how', new THREE.Float32BufferAttribute(how, 4)); g.setIndex(index)
  return g
}
const tramShader = {
  vertexShader: `
uniform vec2 view; uniform float ratio; uniform vec3 tones[6];
attribute vec3 b; attribute vec4 how, at, who; // at: place, how much is there. who: heading, size, lit up
flat varying vec3 c; flat varying float on;
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  if (at.w <= .01) return;
  float s = who.y, co = cos(who.x), si = sin(who.x);
  mat3 turn = mat3(co, 0., -si, 0., 1., 0., si, 0., co);
  vec4 va = viewMatrix * vec4(at.xyz + turn * (position * s), 1.), vb = viewMatrix * vec4(at.xyz + turn * (b * s), 1.);
  if (-va.z < .3 || -vb.z < .3) return;
  float px = projectionMatrix[1][1] * view.y * .5 / -va.z / ratio * s, far = smoothstep(46., 26., px);
  int tone = int(how.w + .5);
  c = tones[tone]; on = at.w;
  if (tone == 0) c = mix(c, tones[4], far * .82); else if (tone == 1) c = mix(c, tones[3], far); else if (tone == 5) c = mix(c, tones[2], far); else if (tone == 3) c = mix(c, tones[2], far * .75);
  if (who.z > .5 && tone < 2) c = tones[3];
  if (how.z <= 0.) { gl_Position = projectionMatrix * va; return; }
  va.xyz *= .9976; vb.xyz *= .9976;
  vec4 pa = projectionMatrix * va, pb = projectionMatrix * vb; vec2 h = view * .5, d = pb.xy / pb.w * h - pa.xy / pa.w * h; float l = length(d); d = l > .001 ? d / l : vec2(1., 0.);
  gl_Position = how.x < .5 ? pa : pb; gl_Position.xy += vec2(-d.y, d.x) * how.y * how.z * mix(.5, .4, far) * ratio / h * gl_Position.w;
}`,
  fragmentShader: `flat varying vec3 c; flat varying float on;
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){ if (on < grain(gl_FragCoord.xy) * .98 + .01) discard; gl_FragColor = vec4(c, 1.); }` }

const crowdOf = (scene: THREE.Scene, base: THREE.InstancedBufferGeometry, room: number, shader: { vertexShader: string; fragmentShader: string }, uniforms: Record<string, THREE.IUniform>, extra?: THREE.ShaderMaterialParameters) => {
  const rows = new THREE.InstancedInterleavedBuffer(new Float32Array(room * 8), 8, 1); rows.setUsage(THREE.DynamicDrawUsage)
  base.setAttribute('at', new THREE.InterleavedBufferAttribute(rows, 4, 0)); base.setAttribute('who', new THREE.InterleavedBufferAttribute(rows, 4, 4))
  const mesh = new THREE.Mesh(base, new THREE.ShaderMaterial({ ...shader, uniforms, side: THREE.DoubleSide, ...extra })); mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh)
  return { mesh, rows, out: rows.array, send(n: number) { base.instanceCount = n; mesh.visible = n > 0; if (n) { rows.clearUpdateRanges(); rows.addUpdateRange(0, n * 8); rows.needsUpdate = true } } }
}

type Crowd = ReturnType<typeof crowdOf>
interface Traveller {
  road: Road
  on: number // how much of them is there, 0 to 1
  flip: number // which way they face on the screen
  seed: number
  u: number // how far along the road
  does: string
  wait: number
  pace: number
  late: number
  // where they were last seen, and how big
  x?: number
  z?: number
  k?: number
}
/** Somebody on foot: from a file to the one that uses it, or to and fro between a test and what it checks. */
interface Walker extends Traveller { kind: 'walk' | 'check'; who: number; pale: number; off: number; halt?: number; way?: number; names?: string[] }
interface Tram extends Traveller { kind: 'ride'; speed: number; yaw: number | null }
/** A surveyor in front of a file with a TODO in it. */
interface Post { f: Building; line: number; word: string; flag: Spot; x: number; z: number; on: number; wx?: number; wz?: number; k?: number }
/** Whoever is under the pointer, whichever of the three it is. */
type Passer = Omit<Partial<Walker>, 'kind' | 'on'> & Omit<Partial<Post>, 'on'> & { on: number; kind?: string }

const P = new THREE.Vector3(), Q = new THREE.Vector3(), A = new THREE.Vector3()
const key = (c: Road) => c.from.path + '\n' + c.to.path
// a fair share for each folder, when there are more than there is room for
const share = <T>(list: T[], most: number, of: (x: T) => string): T[] => {
  if (list.length <= most) return list
  const by = new Map<string, T[]>(); for (const q of list) (by.get(of(q)) ?? by.set(of(q), []).get(of(q))!).push(q)
  const out: T[] = []
  while (out.length < most) for (const l of by.values()) if (l.length && out.length < most) out.push(l.splice(Math.floor(Math.random() * l.length), 1)[0])
  return out
}

export class Entourage {
  ctx: Ctx
  on: Listeners
  walkers: Walker[]
  trams: Tram[]
  posts: Post[]
  known: Links['curves'] | null
  time: number
  quiet: number
  mouse: { x: number; y: number } | null
  over: Passer | null
  people: Crowd
  cars: Crowd
  sight: number
  sighted: string
  sheets!: { x: number; z: number; y: number; h: number; eye: THREE.Vector3 }[]
  checked?: number
  covered?: number
  wet!: boolean
  looked?: number
  constructor(ctx: Ctx) {
    this.ctx = ctx; this.on = {}; this.walkers = []; this.trams = []; this.posts = []; this.known = null; this.time = 0; this.quiet = 1; this.mouse = null; this.over = null
    const { ink, scene, renderer } = ctx, c = (h: string) => ({ value: rgb(h) })
    const quads = new THREE.InstancedBufferGeometry(); quads.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3)); quads.setAttribute('corner', new THREE.Float32BufferAttribute([0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3)); quads.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7])
    this.people = crowdOf(scene, quads, WALKERS + INSPECTORS + SURVEYORS, crowdShader, { view: ink.shared.view, ratio: ink.shared.ratio, map: { value: figures() }, deep: c(LOOK.blueDeep), face: c('#35546f'), line: c(LOOK.line), line2: c('#b4c2cc'), mint: c(LOOK.mint), gold: c(LOOK.gold) }, { alphaToCoverage: true })
    this.cars = crowdOf(scene, carriage(), TRAMS, tramShader, { view: ink.shared.view, ratio: ink.shared.ratio, tones: { value: ['#2f4a63', '#3a5872', LOOK.blueDeep, LOOK.line, LOOK.line2, '#fdf6df'].map((h) => new THREE.Vector3(...rgb(h))) } })
    this.sight = ink.slot(); this.sighted = ''
    const view = renderer.domElement
    view.addEventListener('pointermove', (e) => { this.mouse = e.buttons ? null : { x: e.clientX, y: e.clientY }; this.point() })
    view.addEventListener('pointerleave', () => { this.mouse = null; this.point() })
    this.on = { town: () => { this.walkers = []; this.trams = []; this.posts = []; this.known = null; this.time = 0; this.let(null) }, layout: () => { this.known = null }, landed: () => { this.known = null } }
  }
  // who is on the street: worked out again whenever the imports, the tests or the places of the files have changed
  staff(world: World) {
    const { links } = this.ctx, all = links.curves as Road[], had = new Map([...this.walkers, ...this.trams].map((w) => [w.kind + key(w.road), w])), enough = all.length >= FEW
    // a test file that names something in the file it imports sends an inspector there
    const checks: { c: Road; names: string[] }[] = [], rest: Road[] = []
    for (const c of all) {
      const names = TEST.test(c.to.path) && !TEST.test(c.from.path) && c.from.covered?.size ? [...c.from.covered.keys()].filter((n) => { const re = new RegExp('\\b' + n + '\\b'); return c.to.lines.some((l) => re.test(l)) }) : []
      if (names.length) checks.push({ c, names }); else rest.push(c)
    }
    const walk = enough ? share(rest.filter((c) => c.same), WALKERS, (c) => c.from.folder) : [], ride = enough ? share(rest.filter((c) => !c.same), TRAMS, (c) => c.from.folder + '\n' + c.to.folder) : []
    const keep = <T extends Walker | Tram>(kind: T['kind'], road: Road, make: () => Omit<T, 'kind' | 'road' | 'on' | 'flip' | 'seed'>) => { const w = had.get(kind + key(road)); if (w) { w.road = road; return w as T } return { kind, road, on: 0, flip: 1, seed: Math.random(), ...make() } as unknown as T }
    const late = () => 0.4 + Math.random() * 2.6
    this.walkers = [
      ...walk.map((c) => keep<Walker>('walk', c, () => { const out = Math.random() < 0.72; return { who: Math.floor(Math.random() * 4), pale: Math.random() < 0.4 ? -1 : 0, off: (Math.random() - 0.5) * 0.9, pace: 0.8 + Math.random() * 0.4, u: out ? Math.random() * 0.8 : 0, does: out ? 'walk' : 'in', wait: out ? 0 : Math.random() * 9, halt: Math.random(), late: late() } })),
      ...share(checks, INSPECTORS, (q) => q.c.from.path).map(({ c, names }) => Object.assign(keep<Walker>('check', c, () => ({ who: INSPECTOR, pale: 1, off: 0.35, pace: 1.25, u: Math.random(), way: Math.random() < 0.5 ? 1 : -1, does: 'walk', wait: 0, late: late() })), { names })),
    ]
    this.trams = ride.map((c) => keep<Tram>('ride', c, () => ({ u: Math.random(), does: 'go', wait: 0, pace: 2.6 + Math.random() * 2.4, speed: 0, yaw: null, late: late() })))
    this.survey(world)
  }
  // somebody with an instrument in front of every file with such a note in it, sighting up at its flag
  survey(world: World) {
    const posts: Post[] = []
    for (const f of world.files.values()) {
      const q = f.tower?.floors.find((e) => e.todo && !e.open)
      if (!q || posts.length >= SURVEYORS) continue
      const line = f.lines.findIndex((l, i) => i >= q.from && /\b(TODO|FIXME|HACK)\b/.test(l)), word = /\b(TODO|FIXME|HACK)\b/.exec(f.lines[line] ?? '')?.[1]
      if (word) posts.push({ f, line, word, flag: [f.pos.x + q.w / 2 + 0.2, q.y + q.h + 0.3, f.pos.z + 0.02], x: f.pos.x + f.tower.wide / 2 + 0.95, z: f.pos.z + 1.55, on: this.posts.find((p) => p.f === f)?.on ?? 0 })
    }
    this.posts = posts
    const sig = posts.map((p) => p.flag.map((v) => v.toFixed(1))).join()
    if (sig === this.sighted) return
    this.sighted = sig
    this.ctx.ink.set('sights', this.sight, posts.flatMap((p, i) => { const from = (i % 5) * 0.05; return [seg([p.x - 0.2, 0.75, p.z], p.flag, { px: 1.6, style: STYLE.hidden, colour: LOOK.gold, from, to: from + 0.6 }), ...run([[-0.32, 0.18], [0.32, 0.18], [0.32, -0.18], [-0.32, -0.18], [-0.32, 0.18]].map(([x, y]) => [p.flag[0] + x, p.flag[1] + y, p.flag[2] + 0.03]), { px: 1.6, colour: LOOK.gold, from: from + 0.6, to: from + 0.8 })] }))
  }
  // code wins: nobody walks between the eye and a sheet that is open. 0 when in the way, 1 when not
  clear(x: number, z: number, tall: number, wide: number) {
    for (const s of this.sheets) {
      const dz = s.eye.z - z
      if (z < s.z + 0.05 || dz < 0.4) continue
      const k = (s.eye.z - s.z) / dz, X = s.eye.x + (x - s.eye.x) * k, top = s.eye.y + (tall - s.eye.y) * k, foot = s.eye.y - s.eye.y * k
      if (Math.abs(X - s.x) < WIDE / 2 + 0.5 + wide * k && top > s.y - s.h / 2 - 0.1 && foot < s.y + s.h / 2) return 0
    }
    return 1
  }
  update(dt: number, t: number) {
    const { ctx } = this, world = ctx.world(), eye = ctx.eye
    if (!world?.laid || world.now < 4.6) { this.people.send(0); this.cars.send(0); return }
    if (this.known !== ctx.links.curves) { this.known = ctx.links.curves; this.staff(world); this.checked = world.now }
    else if (world.now - (this.checked ?? 0) > 3) { this.checked = world.now; const n = [...world.files.values()].reduce((s, f) => s + (f.covered?.size ?? 0), 0); if (n !== this.covered) { this.covered = n; this.staff(world) } else this.survey(world) }
    this.time += dt
    const E = eye.position, zoom = eye.projectionMatrix.elements[5] * innerHeight * 0.5, step = Math.floor(this.time * RATE)
    const size = (d: number, natural: number, px: number) => clamp((px * d) / (natural * zoom), 1, MOST), ease = 1 - Math.exp(-dt * 7)
    this.sheets = []
    for (const f of world.files.values()) if (f.shown !== null && f.pos.distanceTo(E) < 40) { const s = world.size(f); this.sheets.push({ x: f.pos.x, z: f.pos.z + s.z, y: s.y, h: s.h, eye: E }) }
    const there = (f: Building) => (f.draw === null ? 1 : clamp((f.draw - 0.55) / 0.3)) // nobody visits a building that is only a plan
    let n = 0
    const row = (o: THREE.TypedArray, x: number, z: number, on: number, a: number, b: number, c: number, d: number) => { const i = n++ * 8; o[i] = x; o[i + 1] = 0.014; o[i + 2] = z; o[i + 3] = on; o[i + 4] = a; o[i + 5] = b; o[i + 6] = c; o[i + 7] = d }

    for (const w of this.walkers) {
      if (w.late > 0) { w.late -= dt; continue }
      const L = w.road.long, before = w.u
      w.road.at(w.u, P); const d = P.distanceTo(E), k = size(d, TALL, PX), go = (w.pace * 0.92 * k * dt) / L
      let pose = STAND
      if (w.does === 'walk') {
        w.u += go * (w.way ?? 1); pose = (step + Math.floor(w.seed * 8)) % 8
        if (w.halt !== undefined && w.halt > 0.62 && w.u > w.halt * 0.8 && before <= w.halt * 0.8 && L > 5) { w.does = 'read'; w.wait = 2.5 + Math.random() * 3 }
        if (w.u >= 1 || w.u <= 0) { w.u = clamp(w.u); w.does = w.way ? 'point' : 'arrive'; w.wait = w.way ? 2 + Math.random() * 2 : Math.random() < 0.4 ? 2.5 + Math.random() * 2.5 : 0 }
      } else if ((w.wait -= dt) <= 0) {
        if (w.does === 'read') w.does = 'walk'
        else if (w.does === 'point') { w.way = -w.way!; w.does = 'walk' } // back again: inspectors go to and fro
        else if (w.does === 'arrive') { w.does = 'in'; w.wait = 1.5 + Math.random() * 7 }
        else { w.does = 'walk'; w.u = 0; w.halt = Math.random(); w.on = 0 }
      }
      if (w.does === 'read' || w.does === 'arrive') pose = PLAN + (Math.floor(step / 3 + w.seed * 4) % 2)
      if (w.does === 'point') pose = w.u > 0.5 ? STAND : POINT // at the building it checks, not at its own desk
      // which way they face is judged on the screen
      const h = w.road.heading(w.u) + (w.way === -1 ? Math.PI : 0), side = Math.sin(h) * eye.matrixWorld.elements[0] + Math.cos(h) * eye.matrixWorld.elements[2]
      if (Math.abs(side) > 0.25) w.flip = side > 0 ? 1 : -1
      const x = P.x + Math.cos(h) * w.off, z = P.z - Math.sin(h) * w.off * 0.7 + 0.12
      const want = (w.does === 'in' ? 0 : 1) * this.clear(x, z, TALL * k, 0.4) * Math.min(there(w.road.from), there(w.road.to))
      w.on += clamp(want - w.on, -dt * 5, dt * 3); w.x = x; w.z = z; w.k = k
      if (w.on > 0.01) row(this.people.out, x, z, w.on, pose, w.who, w.flip, w.pale)
    }
    let near = 0
    for (const p of this.posts) {
      const k = size(P.set(p.x, 0, p.z).distanceTo(E), TALL, PX), x = p.x + (k - 1) * 0.35, z = p.z + (k - 1) * 0.3, want = this.clear(x, z, TALL * k, 0.5) * there(p.f)
      p.on += clamp(want - p.on, -dt * 5, dt * 3); p.wx = x; p.wz = z; p.k = k; near = Math.max(near, p.on)
      if (p.on > 0.01) row(this.people.out, x, z, p.on, (Math.floor(step / 5) + p.line) % 8, SURVEYOR, -1, 2)
    }
    this.people.send(n)
    // the line of sight is drawn, held, and drawn again
    const u = (this.time % 7) / 7; ctx.ink.state(this.sight, { drawn: clamp(u * 5.5) * (u > 0.9 ? 1 - (u - 0.9) * 10 : 1), alpha: near })

    n = 0
    const wakes: Seg[] = []
    for (const m of this.trams) {
      if (m.late > 0) { m.late -= dt; continue }
      const L = m.road.long, start = 2.6 / L, end = 1 - 2.6 / L
      m.road.at(m.u, P); const k = size(P.distanceTo(E), 1.25, TRAM_PX), turn = m.road.heading(m.u + (0.7 * k) / L)
      if (m.yaw === null) m.yaw = turn
      const off = Math.atan2(Math.sin(turn - m.yaw), Math.cos(turn - m.yaw))
      if (m.does === 'go') {
        const left = (end - m.u) * L, gone = (m.u - start) * L, want = m.pace * (0.6 + 0.4 * k) * (1 - 0.6 * Math.min(1, Math.abs(off))) * clamp(left / 3 + 0.12) * clamp(gone / 2 + 0.35)
        m.speed += (want - m.speed) * ease; m.u = Math.max(start, m.u) + (m.speed * dt) / L
        if (m.u >= end - 0.05 / L) { m.does = 'stop'; m.wait = 1.6 + Math.random() * 2 }
      } else if ((m.wait -= dt) <= 0) { if (m.does === 'stop') { m.does = 'away'; m.wait = 1 + Math.random() * 6 } else { m.does = 'go'; m.u = start; m.yaw = null; m.speed = 0; m.on = 0 } }
      m.yaw = m.yaw === null ? null : m.yaw + off * (1 - Math.exp(-dt * 4.5 * Math.max(0.4, m.speed / 3)))
      const want = (m.does === 'away' ? 0 : 1) * this.clear(P.x, P.z, 1.5 * k, 1.3 * k) * Math.min(there(m.road.from), there(m.road.to))
      m.on += clamp(want - m.on, -dt * 4, dt * 2.5); m.x = P.x; m.z = P.z; m.k = k
      if (m.on <= 0.01 || m.yaw === null) continue
      row(this.cars.out, P.x, P.z, m.on, m.yaw, k, this.over === m ? 1 : 0, 0)
      // it inks its road as it goes: the line behind it is still wet
      if (this.over === m && m.speed > 0.3) { const long = Math.min(9, m.speed * 1.4), tail = 6; m.road.at(m.u - (0.9 * k) / L, A); for (let i = 1; i <= tail; i++) { m.road.at(m.u - (0.9 * k + (long * i) / tail) / L, Q); if (Q.distanceToSquared(A) > 0.01) wakes.push(seg([A.x, 0.03, A.z], [Q.x, 0.03, Q.z], { px: 3.4 * (1 - (i - 1) / tail) + 1, colour: mixed(1 - (i - 0.5) / tail, m.on) })); A.copy(Q) } }
    }
    this.cars.send(n)
    if (wakes.length || this.wet) { ctx.ink.set('wakes', 0, wakes); this.wet = wakes.length > 0; if (!this.wet) ctx.ink.drop('wakes') }
    if ((this.looked = (this.looked ?? 0) + dt) > 0.08) { this.looked = 0; this.point() }
  }
  // the one under the pointer says what it is, and its road lights up
  point() {
    const { ui, eye } = this.ctx
    if (!this.mouse) return this.let(null)
    let best = 17, found: Passer | null = null
    for (const w of [...this.walkers, ...this.trams, ...this.posts] as Passer[]) {
      if (!(w.on > 0.5)) continue
      Q.set(w.x === undefined || w.wx !== undefined ? w.wx! : w.x, (w.kind === 'ride' ? 0.5 : 0.45) * w.k!, w.wz ?? w.z).project(eye)
      const d = Math.hypot((Q.x * 0.5 + 0.5) * innerWidth - this.mouse.x, (0.5 - Q.y * 0.5) * innerHeight - this.mouse.y)
      if (Q.z < 1 && d < best) { best = d; found = w }
    }
    this.let(found)
    if (found) ui.tip?.(found.word ? `${found.word} on line ${found.line! + 1} of ${found.f!.path}` : found.names ? `${found.road!.to.path} names ${found.names.slice(0, 3).join(', ')}${found.names.length > 3 ? ` and ${found.names.length - 3} more` : ''} in ${found.road!.from.path}` : `${found.road!.from.path} → ${found.road!.to.path}`, this.mouse.x, this.mouse.y)
  }
  let(who: Passer | null) {
    if (who === this.over) return
    const { ink, ui } = this.ctx
    if (this.over) { ink.drop('ride'); if (!who && !this.ctx.cam.over) ui.tip?.(null) }
    this.over = who
    if (!who?.road) return
    const pts = Array.from({ length: 61 }, (_, i) => who.road!.at(i / 60, P).toArray()).map(([x, , z]) => [x, 0.035, z])
    ink.set('ride', 0, run(pts, { px: 3, style: STYLE.flow, colour: who.names ? LOOK.mint : LOOK.line }))
  }
}
const WET = rgb(LOOK.line), DRY = rgb(LOOK.draft ? '#3b556d' : '#000000')
const mixed = (k: number, on: number) => WET.map((v, i) => DRY[i] + (v - DRY[i]) * k * on)
