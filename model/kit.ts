// The artist-made models (Kenney, CC0: see assets/CREDITS.md), ready to be drawn many times.
// A model keeps the pack's own colours except for the parts a building or a person paints: wall, trim, accent, roof and glass.
import * as THREE from 'three'
import data from 'virtual:kit'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { UNPACK } from './colour.ts'
import { white } from './light.ts'

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const WALL = 1, TRIM = 2, ACCENT = 3, ROOF = 4, GLASS = 5
const raw = new Map(), C = new THREE.Color()
export const parse = (name) => {
  let m = raw.get(name)
  if (m) return m
  const d = data[name]; if (!d) throw new Error('no model ' + name)
  const p = new Int16Array(bytes(d.p).buffer), position = Float32Array.from(p, (v) => v / 2000), normal = Float32Array.from(new Int8Array(bytes(d.n).buffer), (v) => v / 127)
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; position.forEach((v, i) => { const k = i % 3; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v) })
  raw.set(name, (m = { ...d, position, normal, colour: bytes(d.c), swatch: bytes(d.s), index: new Uint16Array(bytes(d.i).buffer), min, size: max.map((v, k) => v - min[k]) }))
  return m
}
const lum = (r, g, b) => r * 0.3 + g * 0.6 + b * 0.1
// paint: { swatch: a colour to use instead, or one of WALL, TRIM, ... }. unit: squeeze into a 1 x 1 x 1 box standing on the floor.
export function geometry(name, paint = {}, unit = true) {
  const m = parse(name), n = m.swatch.length, position = m.position.slice(), color = new Float32Array(n * 3), mk = new Float32Array(n)
  // the lightest point of each painted swatch counts as full paint, so the pack's soft shading survives
  const top = m.sw.map(() => 1); for (let i = 0; i < n; i++) top[m.swatch[i]] = Math.max(top[m.swatch[i]], lum(m.colour[i * 3], m.colour[i * 3 + 1], m.colour[i * 3 + 2]))
  for (let i = 0; i < n; i++) {
    const s = m.swatch[i], to = paint[m.sw[s]] ?? paint.all, rgb = m.colour.subarray(i * 3, i * 3 + 3), shade = lum(...rgb) / top[s]
    if (typeof to === 'number') { mk[i] = to; color.fill(0.35 + 0.65 * shade, i * 3, i * 3 + 3) }
    else { if (to) C.set(to).multiplyScalar(0.55 + 0.45 * shade); else C.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace); C.toArray(color, i * 3) }
  }
  // the pack paints a window's frame and sill like the wall round it: whatever steps in or out of the wall face is trim
  if (name.startsWith('mod/building')) for (let i = 0; i < m.index.length; i += 3) {
    const tri = m.index.subarray(i, i + 3), z = [...tri].map((v) => m.position[v * 3 + 2])
    if (Math.max(...z) > 0.401 && z.some((d) => Math.abs(d - 0.5) > 0.004)) for (const v of tri) if (mk[v] === WALL) mk[v] = TRIM
  }
  // wall pieces are measured by their cell, not by what sticks out of it, so every window sits equally deep
  const cell = name.startsWith('mod/building'), min = cell ? [-0.5, 0, -0.5] : m.min, size = cell ? [1, 0.63, 1] : m.size
  if (unit) for (let i = 0; i < position.length; i++) { const k = i % 3; position[i] = (position[i] - min[k]) / (size[k] || 1) - (k === 1 ? 0 : 0.5) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal.slice(), 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('mk', new THREE.BufferAttribute(mk, 1)); g.setIndex(new THREE.BufferAttribute(m.index, 1))
  return g
}
// The one material for every model. iP holds this copy's four paints as packed numbers: wall, trim, accent, roof.
const made = new Map()
export function material({ painted = false, moving = false, begin = '', front = '' } = {}) {
  const key = painted + '|' + moving + '|' + begin + '|' + front
  let m = made.get(key)
  if (m) return m
  m = white({
    moving,
    vert: UNPACK + 'attribute float mk; varying float vM;' + (painted ? 'attribute vec4 iP;' : ''),
    begin: 'vM = mk;' + (painted ? 'if (mk > .5 && mk < 4.5) vColor.rgb = color.rgb * unpack(mk < 1.5 ? iP.x : mk < 2.5 ? iP.y : mk < 3.5 ? iP.z : iP.w);' : '') + begin,
    common: 'varying float vM;',
    // roofs are laid in courses of tiles, each a little different
    // glass: deep blue with a slanting shine, and some rooms are lit at night
    front: front || 'if (vM > 3.5 && vM < 4.5 && vNw.y < .985) { vec2 t = vec2((vP.x + vP.z) / .2, vP.y / .11); t.x += step(1., mod(t.y, 2.)) * .5; float near = 1. - smoothstep(.02, .07, fwidth(vP.x)), one = fract(sin(dot(floor(t), vec2(12.9, 78.2))) * 43758.5); diffuseColor.rgb *= 1. + near * ((one - .5) * .3 - .22 * (1. - smoothstep(0., .22, fract(t.y)))); relief = -fract(t.y) * .025 * near; rough = .55 + one * .25; }\n    if (vM > 4.5) { rough = .07; metal = .4; float s = smoothstep(.07, .0, abs(fract((vP.x + vP.z) * .55 - vP.y * .8) - .5) - .12); diffuseColor.rgb = mix(vec3(.045, .10, .18), vec3(.20, .42, .62), clamp(vL.y * .9 + .1, 0., 1.)) + s * .08; if (night > 0.) glow += vec3(1.25, .76, .32) * step(.55, fract(sin(dot(floor(vP.xz * 1.3 + vP.y * 2.1), vec2(12.99, 78.23))) * 43758.5)); }',
  })
  m.vertexColors = true
  made.set(key, m)
  return m
}
// a model as a plain mesh or an instanced one, at its own size
export function model(name, paint) { const m = new THREE.Mesh(geometry(name, paint, false), material({ moving: true })); m.castShadow = m.receiveShadow = true; return m }

// one copy of a model, painted, sized and set down, as plain geometry to be merged with others
export const piece = (name, { x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, yaw = 0, roll = 0, paint = {}, raw = false } = {}) => geometry(name, paint, !raw).scale(w, h, d).rotateZ(roll).rotateY(yaw).translate(x, y, z)
export const solid = (parts, parent) => { const m = new THREE.Mesh(mergeGeometries(parts.flat()), material({ moving: true })); m.castShadow = m.receiveShadow = true; parent?.add(m); return m }

// The people. Their bones are rigid, so a character is one shape per bone, and a pose is one matrix per bone.
export const FPS = 24
const limbs = new Map(), poses = new Map()
export function bones(name, paint = {}) {
  const key = name + JSON.stringify(paint)
  if (limbs.has(key)) return limbs.get(key)
  const g = geometry(name, paint, false), bone = bytes(parse(name).b), index = g.index.array, out = []
  for (let k = 0; k < parse(name).bones; k++) {
    const mine = Array.from(index).filter((_, i) => bone[index[i - (i % 3)]] === k)
    if (!mine.length) continue
    const part = g.clone(); part.setIndex(mine); out.push([k, part])
  }
  limbs.set(key, out)
  return out
}
// the matrix of bone k in `clip` at `t` seconds, into m
export function pose(name, clip, t, k, m) {
  const d = parse(name), c = d.clips[clip]
  let data = poses.get(name + clip)
  if (!data) poses.set(name + clip, (data = new Float32Array(bytes(c.m).buffer)))
  const f = ((Math.floor(t * FPS) % c.frames) + c.frames) % c.frames
  return m.fromArray(data, (f * d.bones + k) * 16)
}

// The same window from far away: just its glass, two triangles. The wall behind it is the building's own block.
export function far(near) {
  const p = near.attributes.position, mk = near.attributes.mk, box = new THREE.Box3(), v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) if (mk.getX(i) > 4.5) box.expandByPoint(v.fromBufferAttribute(p, i))
  if (box.isEmpty()) return null
  const w = box.max.x - box.min.x, h = box.max.y - box.min.y
  const g = new THREE.PlaneGeometry(w, h).translate(box.min.x + w / 2, box.min.y + h / 2, Math.max(0.4, box.max.z)) // never behind the block
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); g.setAttribute('mk', new THREE.BufferAttribute(new Float32Array(4).fill(GLASS), 1))
  return g
}
