// Every box on the sheet, in one draw call: a wash of blue behind the lines, lit from the upper left as drawings are.
import * as THREE from 'three'
import { LOOK } from './look.ts'
import { PLACE, Rows, batch, rgb } from './ink.ts'
import type { Key, Wash } from './types.ts'
import type { Ink } from './ink.ts'

const WIDE = 14
export const HATCH = { none: 0, shade: 1, shadow: 2, flat: 3 } // shade: right side hatched. shadow: the box thrown on the ground. flat: one colour on all sides

export class Fill {
  rows: Rows
  batch: ReturnType<typeof batch>
  constructor(scene: THREE.Scene, ink: Ink, { max = 4096 } = {}) {
    this.rows = new Rows(WIDE, max)
    const base = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); base.deleteAttribute('uv')
    this.batch = batch(scene, base, this.rows, [['at', 3], ['size', 3], ['info', 4], ['wash', 4]], new THREE.ShaderMaterial({ uniforms: { ...ink.shared, deep: { value: rgb(LOOK.blueDeep) }, pen: { value: rgb(LOOK.line3) } }, vertexShader: PLACE + `
attribute vec3 at, size; attribute vec4 info, wash;
varying vec3 q, w; flat varying vec3 n, c; flat varying vec3 kind;
void main(){
  slot(info.w);
  gl_Position = vec4(2., 2., 2., 1.);
  float on = clamp((s1.y - info.y) / .08, 0., 1.);
  if (on <= 0. || s1.w <= 0. || size.x <= 0.) return;
  vec3 p = at + position * size; n = normal; q = p; kind = vec3(info.x, on, info.z);
  vec4 v;
  if (info.x > 1.5 && info.x < 2.5) { // light at 45 degrees from the upper left: the roof lands to the right and behind
    float h = position.y * size.y * s0.w * clamp((s1.y - .15) / .3, 0., 1.);
    p = vec3(p.x + h * .42, at.y, p.z - h * .3); w = s0.xyz + turn(vec3(p.x, 0., p.z)); w.y = at.y;
  } else w = place(p);
  v = viewMatrix * vec4(w, 1.);
  if (info.z > 0. && -v.z > info.z) return;
  c = mix(wash.rgb, s2.rgb, s2.a * wash.a); if (info.x < 1.5 || info.x > 2.5) c = mix(c, vec3(.55, .17, .13), s3.w * .75);
  gl_Position = projectionMatrix * v;
}`, fragmentShader: `
uniform vec3 deep, pen, blue; uniform vec4 lamp; uniform float t;
varying vec3 q, w; flat varying vec3 n, c; flat varying vec3 kind;
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hatch(float v, float px){ float d = fwidth(v), u = abs(fract(v) - .5); return mix(1. - smoothstep(px * .5 * d, (px * .5 + 1.) * d, .5 - u), px * d, smoothstep(.25, .6, d)); }
void main(){
  float g = grain(gl_FragCoord.xy);
  if (kind.y < g) discard;
  // under the lamp the wash goes clear and what is behind it shows
  if (lamp.z * smoothstep(lamp.y, lamp.y * .55, abs(w.x - lamp.x)) > g * .96 + .02 && kind.x < 1.5) discard;
  vec3 k = c;
  if (kind.x > 2.5) {}
  else if (kind.x > 1.5) k = mix(k, deep, .35 + .65 * hatch((w.x + w.z) * 2.4, 1.6));
  else {
    if (n.y > .5) k = mix(k, vec3(.74, .76, .75), .56);
    else if (n.x > .5) { k = mix(k, deep, .72); k = mix(k, pen, .42 * hatch((q.y - q.z) * 3.1, 1.)); }
    else if (n.x < -.5) k = mix(k, vec3(.66, .7, .73), .38);
    else if (n.z < -.5) k = mix(k, deep, .5);
    if (n.y < .5) k *= 1. - .22 * smoothstep(1.6, 0., w.y); // the wash pools at the foot of a wall
    k *= 1. + .05 * sin(w.x * 1.9 + sin(w.y * 2.3 + w.z)) * sin(w.y * 1.3 + w.x * .7);
  }
  gl_FragColor = vec4(k, 1.);
}` }), 1)
  }
  // boxes: [{ x, y, z, w, h, d, tone, hatch, order, far, dye }]. x and z are the middle, y is the foot. dye: takes the slot's tint
  set(key: Key, slot: number, boxes: Wash[]) {
    const at = this.rows.take(key, boxes.length)
    if (at < 0) return
    const o = this.rows.array
    let i = at * WIDE
    for (const b of boxes) {
      const c = rgb(b.tone ?? LOOK.wall)
      o[i++] = b.x; o[i++] = b.y; o[i++] = b.z; o[i++] = b.w; o[i++] = b.h; o[i++] = b.d
      o[i++] = b.hatch ?? HATCH.shade; o[i++] = b.order ?? 0; o[i++] = b.far ?? 0; o[i++] = slot
      o[i++] = c[0]; o[i++] = c[1]; o[i++] = c[2]; o[i++] = b.dye ? 1 : 0
    }
    this.rows.sent(at, boxes.length)
  }
  drop(key: Key) { this.rows.drop(key) }
  clear() { for (const k of [...this.rows.keys.keys()]) this.rows.drop(k) }
  update() { this.batch.ready() }
}
