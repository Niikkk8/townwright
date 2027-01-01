// What moves when nobody is doing anything: the sky, the ground, the traffic between files and the small workers.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dot } from './fx.ts'
import { LOOK } from './look.ts'
import type { World } from './world.ts'
import type { Links } from './links.ts'
import type { Actor, Arc, District } from './types.ts'

const SKY = `
uniform float t, aurora, stars, sun; uniform vec3 low, high, glowc; varying vec3 d;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return n(p) * .55 + n(p * 2.1) * .3 + n(p * 4.3) * .15; }
void main(){
  vec3 v = normalize(d); float up = v.y, a = atan(v.x, v.z);
  vec3 c = mix(low, high, smoothstep(-.02, .45, up));
  c = mix(c, glowc, pow(max(0., 1. - abs(up - .02) * 7.), 3.));
  float s = max(0., dot(v, normalize(vec3(-.75, .12, -.65))));
  c += sun * (vec3(1., .82, .5) * pow(s, 60.) * .7 + vec3(1., .95, .8) * smoothstep(.9990, .9995, s));
  // two curtains of light, drifting
  for (int i = 0; i < 2; i++) {
    float k = float(i), wave = up - (.16 + k * .13) - .07 * sin(a * (2. + k) + t * (.11 + k * .05)) - .09 * (fbm(vec2(a * 3. + t * .04, k * 9.)) - .5);
    float fold = fbm(vec2(a * 14. - t * (.18 + k * .1), up * 3.));
    c += mix(vec3(.05, .55, .42), vec3(.30, .20, .75), k) * exp(-wave * wave * 260.) * smoothstep(.3, .85, fold) * .55 * aurora;
  }
  vec2 g = vec2(a * 130., up * 190.); vec2 cell = floor(g); float star = h(cell);
  if (stars > 1.2) c += vec3(.7, .78, 1.) * step(.99, h(floor(vec2(a * 90., up * 130.) + 40.))) * smoothstep(.4, 0., length(fract(vec2(a * 90., up * 130.) + 40.) - .5)) * .7;
  c += vec3(.75, .82, 1.) * step(.992, star) * smoothstep(.45, .0, length(fract(g) - .5)) * (.5 + .5 * sin(t * 2. + star * 90.)) * smoothstep(.02, .2, up) * stars;
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`
const GROUND = `
uniform float t, mode; uniform vec4 from[6]; uniform vec3 tint[6], base, gridc, sweepc, hazec; varying vec3 w;
float line(vec2 p, float every){ vec2 q = abs(fract(p / every - .5) - .5) / fwidth(p / every); return 1. - min(min(q.x, q.y), 1.); }
void main(){
  float far = length(w.xz - cameraPosition.xz);
  if (mode > 2.5 && mode < 3.5) discard; // in orbit there is no floor
  vec3 c = base;
  float g = 0.;
  if (mode < .5) { g = line(w.xz, 1.5) * .35 + line(w.xz, 12.); c = mix(c, gridc, min(1., g) * smoothstep(120., 20., far)); }
  else if (mode < 1.5) { // water
    vec2 p = w.xz * .22;
    float a = sin(p.x * 1.7 + t * .8 + sin(p.y * 1.3 + t * .5)) * sin(p.y * 2.1 - t * .6 + sin(p.x * .9));
    float b = sin(p.x * 4.3 - t * 1.3 + p.y * 2.) * sin(p.y * 5.1 + t * 1.1);
    c = mix(c, gridc, smoothstep(-.2, 1., a) * .75);
    c = mix(c, sweepc, smoothstep(.55, .95, a * .6 + b * .5) * .8 * smoothstep(150., 30., far));
  }
  else if (mode < 2.5) { // halftone dots
    vec2 q = fract(w.xz * mat2(.7, .7, -.7, .7) / .8) - .5;
    c = mix(c, gridc, (1. - smoothstep(.17, .2, length(q))) * .55 * smoothstep(90., 20., far));
  }
  else { g = line(w.xz, 1.) * .3 + line(w.xz, 6.); c = mix(c, gridc, min(1., g) * smoothstep(130., 30., far)); } // drafting paper
  // a slow sweep across the whole floor
  float sweep = fract((w.x + w.z * .5) / 90. - t * .06);
  c = mix(c, sweepc, pow(sweep, 24.) * min(1., .25 + g) * .8);
  // rings going out from whoever is working
  for (int i = 0; i < 6; i++) {
    if (from[i].w <= 0.) continue;
    float r = length(w.xz - from[i].xz), k = fract(r / 9. - t * .45);
    c = mix(c, tint[i], min(1., pow(k, 14.) * smoothstep(17., 2., r) * (.16 + g * .7) * from[i].w));
  }
  gl_FragColor = vec4(mix(c, hazec, smoothstep(70., 210., far)), 1.);
  #include <colorspace_fragment>
}`

export function sky(scene: THREE.Scene) {
  const col = (h: string) => ({ value: new THREE.Color(h) }), uniforms = { t: { value: 0 }, low: col(LOOK.sky[0]), high: col(LOOK.sky[1]), glowc: col(LOOK.sky[2]), aurora: { value: LOOK.aurora }, stars: { value: LOOK.stars }, sun: { value: LOOK.sun } }
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SKY }))
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m)
  return { update(t: number, eye: THREE.PerspectiveCamera) { uniforms.t.value = t; m.position.copy(eye.position) } }
}
export function ground(scene: THREE.Scene) {
  const col = (h: string) => ({ value: new THREE.Color(h) })
  const uniforms = { base: col(LOOK.ground[0]), gridc: col(LOOK.ground[1]), sweepc: col(LOOK.ground[2]), hazec: col(LOOK.fog), t: { value: 0 }, mode: { value: LOOK.floor }, from: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, tint: { value: Array.from({ length: 6 }, () => new THREE.Color()) } }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms, depthWrite: false, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: GROUND }))
  m.position.y = -0.02 + LOOK.floorY; m.renderOrder = -4; scene.add(m)
  if (LOOK.planet) {
    const planet = new THREE.Mesh(new THREE.SphereGeometry(150, 96, 64), new THREE.ShaderMaterial({ fog: false,
      vertexShader: 'varying vec3 n, o, e; void main(){ n = normalize(mat3(modelMatrix) * normal); o = position; vec4 p = modelMatrix * vec4(position, 1.); e = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: 'varying vec3 n, o, e; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); } float v(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); } void main(){ float land = v(o*.035)*.6 + v(o*.09)*.3 + v(o*.22)*.1; float cloud = smoothstep(.52,.75, v(o*.05+7.)*.6 + v(o*.14)*.4); vec3 c = mix(vec3(.02,.10,.28), vec3(.10,.30,.20), smoothstep(.5,.56,land)); c = mix(c, vec3(.8,.85,.95), cloud*.8); float sun = clamp(dot(n, normalize(vec3(-.6,.7,.35)))*1.2+.1, 0., 1.); float rim = pow(1. - max(0., dot(n, e)), 2.5); gl_FragColor = vec4(c*sun + vec3(.25,.5,1.)*rim*(sun*.9+.12), 1.);\n#include <colorspace_fragment>\n }' }))
    planet.position.set(-60, -215, -150); scene.add(planet)
  }
  return {
    update(t: number, agents: Map<string, Actor>) {
      uniforms.t.value = t
      let i = 0
      for (const a of agents.values()) { if (i > 5) break; const p = a.bot.root.position; uniforms.from.value[i].set(p.x, 0, p.z, a.gone ? 0 : a.state === 'done' ? 0.3 : 1); uniforms.tint.value[i].set(a.colour); i++ }
      for (; i < 6; i++) uniforms.from.value[i].w = 0
    },
  }
}

// lights running along the imports: from the file being used to the one using it
const MOST = 340, TAIL = 6
export class Traffic {
  p: Float32Array
  c: Float32Array
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  cars: { road: Arc; phase: number; speed: number }[]
  seen: Links['curves'] | null
  t: number
  constructor(scene: THREE.Scene) {
    this.p = new Float32Array(MOST * TAIL * 3); this.c = new Float32Array(MOST * TAIL * 3)
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.p, 3)).setAttribute('color', new THREE.BufferAttribute(this.c, 3))
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 c; void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(520. / -m.z, 7., 22.) * (.45 + .55 * max(c.r, max(c.g, c.b))); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .0, r); gl_FragColor = vec4(c * 1.35 + vec3(.5) * smoothstep(.35, 0., r) * max(c.r, max(c.g, c.b)), a); }',
    }))
    this.points.frustumCulled = false; scene.add(this.points)
    this.cars = []; this.seen = null; this.t = 0
  }
  update(dt: number, links: Links) {
    this.t += dt
    if (this.seen !== links.curves) {
      this.seen = links.curves
      const n = links.curves.length, count = n ? Math.min(MOST, Math.max(n, 60)) : 0
      this.cars = Array.from({ length: count }, (_, i) => ({ road: links.curves[i % n] as Arc, phase: Math.random(), speed: 2.5 + Math.random() * 3 }))
      this.c.fill(0)
      this.cars.forEach((car, i) => { for (let k = 0; k < TAIL; k++) { const f = 1 - k / TAIL; this.c.set([car.road.colour.r * f, car.road.colour.g * f, car.road.colour.b * f], (i * TAIL + k) * 3) } })
      this.points.geometry.attributes.color.needsUpdate = true
      this.points.geometry.setDrawRange(0, count * TAIL)
    }
    const at = new THREE.Vector3()
    this.cars.forEach((car, i) => {
      const u = (car.phase + (this.t * car.speed) / car.road.long) % 1
      for (let k = 0; k < TAIL; k++) { car.road.curve.getPoint(Math.max(0, u - (k * 0.2) / car.road.long), at); this.p.set([at.x, at.y, at.z], (i * TAIL + k) * 3) }
    })
    this.points.geometry.attributes.position.needsUpdate = true
  }
}

/** One of them: its folder, where it is, where it is going, and what is left to weld there. */
interface Hand { d: District; at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; u: number; span: number; work: number; yaw: number; phase: number }
// small workers: each keeps to its own folder, flies to a floor, welds a while, moves on
const paint = (g: THREE.BufferGeometry, colour: string) => { const c = new THREE.Color(colour), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < g.attributes.position.count; i++) c.toArray(a, i * 3); return g.setAttribute('color', new THREE.BufferAttribute(a, 3)) }
const WORKERS = 80, SPARK = 7
export class Workers {
  bodies: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  eyes: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  p: Float32Array
  c: Float32Array
  sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>
  list: Hand[]
  t: number
  world!: World
  seen!: string | null
  constructor(scene: THREE.Scene) {
    const body = mergeGeometries([
      paint(new THREE.SphereGeometry(0.19, 16, 12).scale(1, 0.86, 1), '#d5dae6'),
      paint(new THREE.SphereGeometry(0.135, 14, 10).scale(1.05, 0.75, 0.6).translate(0, 0.01, 0.125), '#0a0d16'),
      paint(new THREE.TorusGeometry(0.25, 0.026, 6, 24).rotateX(Math.PI / 2).translate(0, -0.02, 0), '#4a5270'),
      paint(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 6).translate(0, 0.23, 0), '#8a93ad'),
    ])
    const eyes = mergeGeometries([new THREE.SphereGeometry(0.03, 8, 8).translate(-0.055, 0.015, 0.21), new THREE.SphereGeometry(0.03, 8, 8).translate(0.055, 0.015, 0.21), new THREE.SphereGeometry(0.038, 8, 8).translate(0, 0.33, 0)])
    this.bodies = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 }), WORKERS)
    this.eyes = new THREE.InstancedMesh(eyes, new THREE.MeshBasicMaterial({ toneMapped: false }), WORKERS)
    this.p = new Float32Array(WORKERS * SPARK * 3); this.c = new Float32Array(WORKERS * SPARK * 3)
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.p, 3)).setAttribute('color', new THREE.BufferAttribute(this.c, 3))
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), size: 0.13, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
    for (const o of [this.bodies, this.eyes, this.sparks]) { o.frustumCulled = false; scene.add(o) }
    this.list = []; this.t = 0
  }
  staff(world: World) {
    this.world = world
    const all = [...world.districts.values()], total = world.files.size || 1
    this.list = []
    for (const d of all) {
      const n = Math.max(1, Math.round((d.files.length / total) * Math.min(WORKERS - all.length, total * 0.7)))
      for (let i = 0; i < n && this.list.length < WORKERS; i++) this.list.push({ d, at: new THREE.Vector3(d.x + Math.random() * d.w, 3 + Math.random() * 5, d.z + Math.random() * d.d), from: new THREE.Vector3(), to: new THREE.Vector3(), u: 1, span: 1, work: Math.random() * 2, yaw: 0, phase: Math.random() * 9 })
    }
    this.bodies.count = this.eyes.count = this.list.length
    this.c.fill(0)
    this.list.forEach((w, i) => this.eyes.setColorAt(i, new THREE.Color(w.d.accent)))
    if (this.eyes.instanceColor) this.eyes.instanceColor.needsUpdate = true
    this.sparks.geometry.setDrawRange(0, this.list.length * SPARK)
  }
  errand(w: Hand) {
    const f = w.d.files[Math.floor(Math.random() * w.d.files.length)]
    if (!f?.tower || !this.world.files.has(f.path)) { w.work = 1; return }
    const q = f.tower.floors[Math.floor(Math.random() * f.tower.floors.length)]
    w.from.copy(w.at); w.to.set(f.node.position.x + (Math.random() - 0.5) * q.w * 0.9, (q.y + q.h * Math.random()) * f.node.scale.y + 0.15, f.node.position.z + 0.55)
    w.u = 0; w.span = 0.6 + w.from.distanceTo(w.to) / 5; w.work = 1.2 + Math.random() * 3
  }
  update(dt: number) {
    this.t += dt
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1.6, 1.6, 1.6), P = new THREE.Vector3()
    this.list.forEach((w, i) => {
      let welding = false, lean = 0, yaw = Math.PI
      if (w.u < 1) {
        w.u = Math.min(1, w.u + dt / w.span)
        const e = w.u * w.u * (3 - 2 * w.u)
        w.at.lerpVectors(w.from, w.to, e).y += Math.sin(e * Math.PI) * Math.min(2.5, w.from.distanceTo(w.to) * 0.18)
        yaw = Math.atan2(w.to.x - w.from.x, w.to.z - w.from.z); lean = 0.3 * Math.sin(w.u * Math.PI)
      } else { welding = w.span > 0 && w.work > 0.4; if ((w.work -= dt) <= 0) this.errand(w) }
      w.yaw += Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)) * Math.min(1, dt * 6)
      P.copy(w.at).y += Math.sin(this.t * 3 + w.phase) * 0.05
      M.compose(P, Q.setFromEuler(E.set(lean, w.yaw, Math.sin(this.t * 2 + w.phase) * 0.06, 'YXZ')), S)
      this.bodies.setMatrixAt(i, M); this.eyes.setMatrixAt(i, M)
      const on = welding && Math.sin(this.t * 5 + w.phase * 3) > -0.2
      for (let k = 0; k < SPARK; k++) {
        const life = (this.t * 2.3 + k / SPARK + w.phase) % 1, a = k * 2.4 + Math.floor(this.t * 2.3 + k / SPARK + w.phase) * 1.7, n = (i * SPARK + k) * 3
        this.p[n] = P.x + Math.cos(a) * life * 0.34; this.p[n + 1] = P.y - 0.06 + Math.sin(a) * life * 0.3 - life * life * 0.5; this.p[n + 2] = P.z - 0.4 + Math.sin(a * 2) * 0.05
        const b = on ? 1 - life : 0
        this.c[n] = b; this.c[n + 1] = b * 0.78; this.c[n + 2] = b * 0.3
      }
    })
    this.bodies.instanceMatrix.needsUpdate = this.eyes.instanceMatrix.needsUpdate = true
    this.sparks.geometry.attributes.position.needsUpdate = this.sparks.geometry.attributes.color.needsUpdate = true
  }
}
