// White card under a low sun. Soft light comes from a blurred height map of the town: a point is darker the more of the
// town stands above it. Four texture reads, no noise, and it follows every edit.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { Sky } from './sky.ts'
export const SKY = { fog: 0xd3dbe2, sun: 0xfff1df, shade: 0xb4c4dc }
// One soft hue per top folder. The last one is the root's own, neutral.
export const HUES = ['#a3c6e4', '#e6b9a2', '#e4d08f', '#c3b5e2', '#9dcdca', '#e5b3bf', '#d0c3a6', '#a9b6e4', '#c9d199', '#a9ccb4', '#d9dee1']
const hues = HUES.map((h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b) })
// Smooth repeating noise, once, as a picture: meadow patches, cloud shadows, foam.
const NZ = (() => { const n = 128, d = new Uint8Array(n * n * 4), g = (s: number, k: number) => { const v = Array.from({ length: k * k }, (_, i) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x) }); return (x: number, y: number) => { x *= k; y *= k; const i = Math.floor(x), j = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), w = f(y - j), a = (p: number, q: number) => v[((q + k) % k) * k + ((p + k) % k)]!; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - w) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * w } }, A = g(1, 5), B = g(2, 11), C = g(3, 29), D = g(4, 13)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, u = x / n, w = y / n; d[o] = (A(u, w) * 0.6 + B(u, w) * 0.4) * 255; d[o + 1] = (D(u, w) * 0.55 + C(u, w) * 0.45) * 255; d[o + 2] = C(u, w) * 255; d[o + 3] = 255 } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t })()
export const uni = { clear: { value: 0 }, nz: { value: NZ }, hues: { value: hues }, tint: { value: null as THREE.Texture | null }, night: { value: 0 }, lamps: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -99, 0, 0)) }, deep: { value: new THREE.Color(0x86b4c4) }, shoal: { value: new THREE.Color(0xbfe0d8) }, hot: { value: new THREE.Vector4() }, hotK: { value: 0 }, now: { value: 0 }, hm: { value: [null, null, null] as (THREE.Texture | null)[] }, hmAt: { value: new THREE.Vector4(0, 0, 1, 1) }, cells: { value: null as THREE.Texture | null }, atlas: { value: null as THREE.Texture | null } }
const SHADE = `
uniform vec3 hues[11]; uniform sampler2D tint, nz; uniform float night, hotK; uniform vec3 deep, shoal; uniform vec4 lamps[5], hot; vec3 glow = vec3(0.);
uniform sampler2D hm[3]; uniform vec4 hmAt; uniform float now; varying vec3 vP, vNw;
// how shiny, how metallic, how far the surface stands out in metres, and a world normal to use instead
float rough = .9, metal = 0., relief = 0.; vec3 wn = vec3(0.);
float hmap(int i, vec2 p){ vec2 q = (p - hmAt.xy) * hmAt.zw; q.y = 1. - q.y; return i == 0 ? texture2D(hm[0], q).r : i == 1 ? texture2D(hm[1], q).r : texture2D(hm[2], q).r; }
float skyAt(vec3 p, vec3 n){
  float a = 1.;
  a *= 1. - .34 * clamp((hmap(0, p.xz + n.xz * .55) - p.y - .05) / 1.1, 0., 1.);
  a *= 1. - .42 * clamp((hmap(1, p.xz + n.xz * 1.9) - p.y - .1) / 3.4, 0., 1.);
  a *= 1. - .44 * clamp((hmap(2, p.xz + n.xz * 6.) - p.y - .2) / 9., 0., 1.);
  return mix(.5, 1., a) * (n.y < -.5 ? .8 : 1.); // bounced light never lets a white town go black
}`
// front: extra GLSL that may change diffuseColor. vL is the position inside the unit box, vS its size in metres.
/** GLSL to put into the standard material, by place. */
export interface White { color?: number; common?: string; vert?: string; begin?: string; front?: string; moving?: boolean; side?: THREE.Side }
export function white({ color = 0xffffff, common = '', vert = '', begin = '', front = '', moving = false, side }: White = {}) {
  const m = new THREE.MeshStandardMaterial({ color, ...(side ? { side } : {}) })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float now, clear; varying vec3 vP, vNw, vL, vS, vNl;\n${vert}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vL = position; vNl = normal; mat4 iw = modelMatrix;\n#ifdef USE_INSTANCING\n iw = modelMatrix * instanceMatrix;\n#endif\n vS = vec3(length(iw[0].xyz), length(iw[1].xyz), length(iw[2].xyz));\n ${begin}\n vP = (iw * vec4(transformed, 1.)).xyz; vNw = normalize(mat3(iw) * (normal / (vS * vS)));`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHADE}\nvarying vec3 vL, vS, vNl;\n${common}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${front}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), hx = dFdx(relief), hy = dFdy(relief);
          if (abs(det) > 1e-9) normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); }
        if (dot(wn, wn) > 0.) normal = normalize(mat3(viewMatrix) * wn);`)
      .replace('#include <opaque_fragment>', `
        float sky = ${moving ? 'mix(1., skyAt(vP + vec3(0., .5, 0.), vec3(0., 1., 0.)), .6)' : 'skyAt(vP, normalize(vNw))'};
        float back = (1. - abs(vNw.y)) * .10 * (1. - sky * .6);
        float cloud = smoothstep(.48, .72, texture2D(nz, (vP.xz + vP.y * .6) * .0032 + now * vec2(.0042, .0016)).r); // clouds drift over
        outgoingLight = reflectedLight.directDiffuse * mix(1., sky, .3) * (1. - .2 * cloud) + reflectedLight.indirectDiffuse * sky * sky + reflectedLight.directSpecular * (1. - .5 * cloud) * sky + reflectedLight.indirectSpecular * sky + diffuseColor.rgb * vec3(1., .93, .85) * back;
        { vec2 q = (vP.xz - hmAt.xy) * hmAt.zw; vec3 near = texture2D(tint, q).rgb; float low = exp(-max(0., vP.y - hmap(2, vP.xz) * .5 - 1.) / 7.) * (1. - abs(vNw.y) * .6);
          outgoingLight += diffuseColor.rgb * near * low * sky * mix(.07, .055, night); // the ground lends its colour to the walls
          if (night > 0.) { vec3 l = vec3(0.); for (int i = 0; i < 5; i++) { vec3 d = lamps[i].xyz - vP; float r = length(d) / max(.01, lamps[i].w); l += vec3(1., .80, .54) * (.45 + .55 * max(0., dot(normalize(d), normalize(vNw)))) * pow(max(0., 1. - r * r), 2.) * step(.01, lamps[i].w); }
            outgoingLight += (diffuseColor.rgb * l * .95 + glow) * night; }
          float inside = step(hot.x, vP.x) * step(vP.x, hot.z) * step(hot.y, vP.z) * step(vP.z, hot.w); outgoingLight = mix(outgoingLight, mix(vec3(dot(outgoingLight, vec3(.3, .6, .1))), mix(vec3(.62, .69, .75), vec3(.01, .015, .03), night), .78), hotK * (1. - inside)); }
        #include <opaque_fragment>`)
  }
  const key = common + vert + begin + front + moving // three caches programs by the text of onBeforeCompile, which is the same for all of these
  m.customProgramCacheKey = () => key
  return m
}
/** The light at one time of day: colours of the sky, strength of the light, where the sun stands. */
type Hour = Record<'zen' | 'hor' | 'up' | 'low' | 'soft' | 'sun' | 'hard' | 'fog' | 'lit' | 'deep' | 'shoal' | 'x' | 'y', number>
const X = new THREE.Color(), SKIES: Hour[] = [
  { zen: 0x3f7fd0, hor: 0xc4dcec, up: 0xcfe2f7, low: 0xd0c2a8, soft: 1.95, sun: 0xffeccc, hard: 3.3, fog: 0xcfe0e6, lit: 0, deep: 0x5f9fbd, shoal: 0xa8e0d6, x: -0.62, y: 0.68 },
  { zen: 0x4d62a8, hor: 0xf6bd97, up: 0xe9dcea, low: 0xf2cdb2, soft: 2.0, sun: 0xffd9b4, hard: 2.9, fog: 0xf3d2bf, lit: 0.42, deep: 0x9fb0cf, shoal: 0xf0cdb8, x: -0.8, y: 0.5 },
  { zen: 0x070d26, hor: 0x2a3760, up: 0xa9b1cf, low: 0x5a5566, soft: 0.98, sun: 0xaebfe8, hard: 0.75, fog: 0x24304c, lit: 1, deep: 0x4a6590, shoal: 0x7fa3b4, x: -0.5, y: 0.7 }]
export class Light {
  baked: number
  r: THREE.WebGLRenderer
  scene: THREE.Scene
  hemi: THREE.HemisphereLight
  sun: THREE.DirectionalLight
  dir: THREE.Vector3
  h: THREE.WebGLRenderTarget
  b: THREE.WebGLRenderTarget[]
  t: THREE.WebGLRenderTarget[]
  top: THREE.OrthographicCamera
  over: THREE.ShaderMaterial
  q: FullScreenQuad
  air: Sky
  at: THREE.Vector3
  half: number
  dirty: boolean
  wait: number
  redo!: boolean
  s!: number
  fine?: (on: boolean) => void
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.r = renderer; this.scene = scene; scene.background = new THREE.Color(SKY.fog); scene.fog = new THREE.Fog(SKY.fog, 90, 420)
    this.hemi = new THREE.HemisphereLight(0xdfe9f7, 0xc6c4c4, 2.0); this.sun = new THREE.DirectionalLight(SKY.sun, 2.75); this.dir = new THREE.Vector3(-0.62, 0.66, 0.5).normalize()
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.00025; s.shadow.radius = 3; s.shadow.intensity = 0.86; scene.add(this.hemi, s, s.target)
    const rt = (n: number) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: n === 1024 })
    this.h = rt(1024); this.b = [rt(512), rt(256), rt(128)]; this.t = [rt(512), rt(256), rt(128)]; uni.hm.value = this.b.map((b) => b.texture)
    this.top = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400)
    this.over = new THREE.ShaderMaterial({ vertexShader: 'varying float y; void main(){ mat4 w = modelMatrix;\n#ifdef USE_INSTANCING\n w = modelMatrix * instanceMatrix;\n#endif\n vec4 p = w * vec4(position, 1.); y = p.y; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(y, 0., 0., 1.); }' })
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ float s = 0., w = 0.; for (int i = -8; i <= 8; i++) { float k = exp(-float(i * i) / 26.); s += k * texture2D(t, u + d * float(i)).r; w += k; } gl_FragColor = vec4(s / w, 0., 0., 1.); }' }))
    this.air = new Sky(renderer, scene, NZ, uni.now); this.baked = -9
    this.at = new THREE.Vector3(1e9, 0, 0); this.half = 0; this.dirty = true; this.wait = 0
  }
  sky(p: number) { // 0 day, 1 dusk, 2 night, and everything between
    const i = Math.min(1, Math.floor(p)), f = p - i, c = (o: THREE.Color, k: keyof Hour) => o.set(SKIES[i]![k]).lerp(X.set(SKIES[i + 1]![k]), f), n = (k: keyof Hour) => SKIES[i]![k] + (SKIES[i + 1]![k] - SKIES[i]![k]) * f
    c(this.hemi.color, 'up'); c(this.hemi.groundColor, 'low'); this.hemi.intensity = n('soft') * 0.34; c(this.sun.color, 'sun'); this.sun.intensity = n('hard') * 1.28; c(this.scene.background as THREE.Color, 'fog'); this.scene.fog!.color.copy(this.scene.background as THREE.Color); uni.night.value = n('lit'); c(uni.deep.value, 'deep'); c(uni.shoal.value, 'shoal')
    this.dir.set(n('x'), n('y'), 0.5).normalize(); this.redo = true
    const a = this.air.u; c(a.zen.value, 'zen'); c(a.hor.value, 'hor'); c(a.low.value, 'low'); c(a.sunC.value, 'sun'); a.dir.value.copy(this.dir); a.night.value = uni.night.value
    this.scene.fog!.color.copy(a.hor.value); this.scene.environmentIntensity = 0.52
    if (Math.abs(p - this.baked) > 0.24 || p === Math.round(p)) { this.baked = p; this.air.bake() }
  }
  area(w: number, d: number) { const s = Math.max(w, d) * 0.5 + 16; Object.assign(this.top, { left: -s, right: s, top: s, bottom: -s }); this.top.position.set(0, 200, 0); this.top.up.set(0, 0, -1); this.top.lookAt(0, 0, 0); this.top.updateProjectionMatrix(); this.s = s; uni.hmAt.value.set(-s, -s, 1 / (2 * s), 1 / (2 * s)); this.dirty = true }
  heights() { // layer 0 is the town, people and planes live on layer 1
    const { r, scene } = this, bg = scene.background, au = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; scene.background = null; scene.overrideMaterial = this.over; this.top.layers.set(0)
    r.setRenderTarget(this.h); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, this.top); scene.overrideMaterial = null; scene.background = bg; r.shadowMap.needsUpdate = au
    const u = (this.q.material as THREE.ShaderMaterial).uniforms, R = [0.5, 1.9, 5.6]
    let src = this.h; for (let i = 0; i < 3; i++) { const k = (R[i] / 3.6) / (2 * this.s); u.t.value = src.texture; u.d.value.set(k, 0); r.setRenderTarget(this.t[i]); this.q.render(r); u.t.value = this.t[i].texture; u.d.value.set(0, k); r.setRenderTarget(this.b[i]); this.q.render(r); src = this.b[i] }
    r.setRenderTarget(null)
  }
  update(cam: THREE.Camera, focus: THREE.Vector3, moving: boolean) {
    if (this.dirty && --this.wait < 0) { this.heights(); this.dirty = false; this.wait = 7; this.redo = true }
    const want = Math.min(this.s * 1.15, Math.max(18, cam.position.distanceTo(focus) * 1.05 + 7)), half = 18 * 1.6 ** Math.ceil(Math.log(want / 18) / Math.log(1.6)), sh = this.sun.shadow
    // the town's shadow is only redrawn when the view has moved on or something was built
    if (this.redo || half !== this.half || this.at.distanceTo(focus) > half * 0.22) {
      this.redo = false
      this.half = half; this.at.copy(focus); const c = sh.camera; Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 520 }); c.updateProjectionMatrix(); sh.normalBias = half * 0.0011; this.fine?.(half < 45)
      this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.dir, 190); this.r.shadowMap.needsUpdate = true
    }
  }
}
