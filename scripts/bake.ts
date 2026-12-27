// Turns the models in assets/ into the few numbers the page needs: points, normals, a colour per point and which paint each point is.
// Nothing is loaded at run time, so a saved recording stays one file and the page's security policy stays closed.
import { readFileSync, readdirSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { DataUtils } from 'three'
import path from 'node:path'

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url))
const CLIPS = ['idle', 'walk', 'emote-yes', 'interact-right', 'sit'], FPS = 24

// The palette pictures are 8 bit PNGs.
function png(file) {
  const b = readFileSync(file), parts = []
  let o = 8, w, h, type, pal
  while (o < b.length) {
    const n = b.readUInt32BE(o), tag = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n)
    if (tag === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('unsupported png ' + file) }
    if (tag === 'PLTE') pal = d
    if (tag === 'IDAT') parts.push(d)
    o += 12 + n
  }
  const ch = { 2: 3, 3: 1, 6: 4 }[type], raw = inflateSync(Buffer.concat(parts)), line = w * ch, px = Buffer.alloc(line * h)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (line + 1)]
    for (let x = 0; x < line; x++) {
      const v = raw[y * (line + 1) + 1 + x], a = x >= ch ? px[y * line + x - ch] : 0, up = y ? px[(y - 1) * line + x] : 0, c = y && x >= ch ? px[(y - 1) * line + x - ch] : 0
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c)
      px[y * line + x] = v + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]
    }
  }
  return { w, h, at(u, v) { const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w))), y = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h))), i = y * line + x * ch; return { x, y, rgb: type === 3 ? [...pal.subarray(px[i] * 3, px[i] * 3 + 3)] : [...px.subarray(i, i + 3)] } } }
}

// 4x4 matrices, column major
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o }
const compose = ([x, y, z] = [0, 0, 0], [a, b, c, d] = [0, 0, 0, 1], [sx, sy, sz] = [1, 1, 1]) => [(1 - 2 * (b * b + c * c)) * sx, 2 * (a * b + c * d) * sx, 2 * (a * c - b * d) * sx, 0, 2 * (a * b - c * d) * sy, (1 - 2 * (a * a + c * c)) * sy, 2 * (b * c + a * d) * sy, 0, 2 * (a * c + b * d) * sz, 2 * (b * c - a * d) * sz, (1 - 2 * (a * a + b * b)) * sz, 0, x, y, z, 1]

function glb(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n)
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]
    const from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? k * T.BYTES_PER_ELEMENT, out = []
    for (let x = 0; x < a.count; x++) { const c = Uint8Array.from(bin.subarray(from + x * step, from + x * step + k * T.BYTES_PER_ELEMENT)); out.push(Array.from(new T(c.buffer))) }
    return out
  }
  return { j, acc }
}

const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))

function bake(file) {
  const { j, acc } = glb(file), dir = path.dirname(file), images = new Map()
  const image = (i) => images.get(i) ?? images.set(i, png(path.join(dir, decodeURIComponent(j.images[i].uri)))).get(i)
  const parent = new Map(); j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)))
  const local = (i, pose) => { const n = j.nodes[i], p = pose?.get(i); return n.matrix ?? compose(p?.translation ?? n.translation, p?.rotation ?? n.rotation, p?.scale ?? n.scale) }
  const world = (i, pose) => (parent.has(i) ? mul(world(parent.get(i), pose), local(i, pose)) : local(i, pose))
  const P = [], N = [], C = [], S = [], B = [], I = [], swatches = []
  const skin = j.skins?.[0]
  j.nodes.forEach((node, ni) => {
    if (node.mesh === undefined) return
    const m = node.skin !== undefined ? null : world(ni)
    for (const prim of j.meshes[node.mesh].primitives) {
      const pos = acc(prim.attributes.POSITION), nor = acc(prim.attributes.NORMAL), uv = prim.attributes.TEXCOORD_0 !== undefined ? acc(prim.attributes.TEXCOORD_0) : null
      const joints = prim.attributes.JOINTS_0 !== undefined ? acc(prim.attributes.JOINTS_0) : null, weights = joints && acc(prim.attributes.WEIGHTS_0)
      const mat = j.materials?.[prim.material] ?? {}, pbr = mat.pbrMetallicRoughness ?? {}, tex = pbr.baseColorTexture ? image(j.textures[pbr.baseColorTexture.index].source) : null, factor = pbr.baseColorFactor ?? [1, 1, 1, 1]
      const base = P.length
      pos.forEach((p, i) => {
        const at = (v, w) => (m ? [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w) : v)
        P.push(at(p, 1)); const nn = at(nor[i], 0), l = Math.hypot(...nn) || 1; N.push(nn.map((x) => x / l))
        let rgb, swatch
        if (tex && uv) {
          const t = tex.at(uv[i][0], uv[i][1]); rgb = t.rgb
          swatch = `${Math.floor(t.x / (tex.w / 16))},${Math.floor(t.y / (tex.h / 4))}` // the palette is 16 colours across, 4 down
        } else { rgb = factor.slice(0, 3).map(srgb); swatch = mat.name ?? 'plain' }
        C.push(rgb); let s = swatches.indexOf(swatch); if (s < 0) s = swatches.push(swatch) - 1; S.push(s)
        if (skin) B.push(joints[i][weights[i].indexOf(Math.max(...weights[i]))])
      })
      for (const [k] of prim.indices !== undefined ? acc(prim.indices) : pos.map((_, i) => [i])) I.push(base + k)
    }
  })
  const b64 = (a) => Buffer.from(a.buffer).toString('base64')
  const out = { sw: swatches, p: b64(Int16Array.from(P.flat(), (v) => Math.round(v * 2000))), n: b64(Int8Array.from(N.flat(), (v) => Math.round(v * 127))), c: b64(Uint8Array.from(C.flat())), s: b64(Uint8Array.from(S)), i: b64(Uint16Array.from(I)) }
  if (skin) { // every pose of every clip, as one matrix per bone: the bones are rigid, so no skinning is needed at run time
    out.b = b64(Uint8Array.from(B)); out.bones = skin.joints.length
    const inverse = acc(skin.inverseBindMatrices), clips = {}
    for (const name of CLIPS) {
      const a = j.animations.find((x) => x.name === name); if (!a) continue
      const tracks = a.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: acc(a.samplers[c.sampler].input).map((x) => x[0]), v: acc(a.samplers[c.sampler].output), step: a.samplers[c.sampler].interpolation === 'STEP' }))
      const length = Math.max(...tracks.map((t) => t.t.at(-1))), frames = Math.max(1, Math.round(length * FPS)), data = []
      for (let f = 0; f < frames; f++) {
        const now = (f / frames) * length, pose = new Map()
        for (const k of tracks) {
          let i = 0; while (i < k.t.length - 1 && k.t[i + 1] <= now) i++
          const u = i === k.t.length - 1 || k.step ? 0 : Math.max(0, (now - k.t[i]) / (k.t[i + 1] - k.t[i])), x = k.v[i], y = k.v[Math.min(i + 1, k.t.length - 1)]
          const flip = k.path === 'rotation' && x.reduce((s, q, n) => s + q * y[n], 0) < 0 ? -1 : 1
          let v = x.map((q, n) => q + (flip * y[n] - q) * u); if (k.path === 'rotation') { const l = Math.hypot(...v); v = v.map((q) => q / l) }
          const at = pose.get(k.node) ?? pose.set(k.node, {}).get(k.node); at[k.path] = v
        }
        skin.joints.forEach((node, i) => data.push(...mul(world(node, pose), inverse[i])))
      }
      clips[name] = { frames, length, m: b64(Float32Array.from(data)) }
    }
    out.clips = clips
  }
  return out
}

// The people bend: each point follows up to four bones. Every frame of every clip is stored as three rows of each
// bone's matrix, in half precision, ready to be a texture. Everyone is brought to the same height, feet on the floor.
const TALL = 0.86
function person(file) {
  const { j, acc } = glb(file), skin = j.skins[0], inverse = acc(skin.inverseBindMatrices)
  const parent = new Map(); j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)))
  const local = (i, pose) => { const n = j.nodes[i], p = pose?.get(i); return n.matrix ?? compose(p?.translation ?? n.translation, p?.rotation ?? n.rotation, p?.scale ?? n.scale) }
  const world = (i, pose) => (parent.has(i) ? mul(world(parent.get(i), pose), local(i, pose)) : local(i, pose))
  const P = [], N = [], S = [], J = [], W = [], I = [], names = [], colours = []
  for (const mesh of j.meshes) for (const prim of mesh.primitives) {
    const pos = acc(prim.attributes.POSITION), nor = acc(prim.attributes.NORMAL), joints = acc(prim.attributes.JOINTS_0), weights = acc(prim.attributes.WEIGHTS_0), mat = j.materials[prim.material], base = P.length
    const s = names.push(mat.name) - 1; colours.push((mat.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]).slice(0, 3))
    const most = j.accessors[prim.attributes.WEIGHTS_0].componentType === 5126 ? 1 : j.accessors[prim.attributes.WEIGHTS_0].componentType === 5121 ? 255 : 65535
    pos.forEach((p, i) => { P.push(p); N.push(nor[i]); S.push(s); J.push(...joints[i]); W.push(...weights[i].map((w) => Math.round((w / most) * 255))) })
    for (const [k] of acc(prim.indices)) I.push(base + k)
  }
  const sample = (a) => {
    const tracks = a.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: acc(a.samplers[c.sampler].input).map((x) => x[0]), v: acc(a.samplers[c.sampler].output) }))
    const length = Math.max(...tracks.map((t) => t.t.at(-1))), frames = Math.max(1, Math.round(length * FPS)), out = []
    for (let f = 0; f < frames; f++) {
      const now = (f / frames) * length, pose = new Map()
      for (const k of tracks) {
        let i = 0; while (i < k.t.length - 1 && k.t[i + 1] <= now) i++
        const u = i === k.t.length - 1 ? 0 : Math.max(0, (now - k.t[i]) / (k.t[i + 1] - k.t[i])), x = k.v[i], y = k.v[Math.min(i + 1, k.t.length - 1)]
        const flip = k.path === 'rotation' && x.reduce((s, q, n) => s + q * y[n], 0) < 0 ? -1 : 1
        let v = x.map((q, n) => q + (flip * y[n] - q) * u); if (k.path === 'rotation') { const l = Math.hypot(...v); v = v.map((q) => q / l) }
        const at = pose.get(k.node) ?? pose.set(k.node, {}).get(k.node); at[k.path] = v
      }
      out.push(skin.joints.map((node, i) => mul(world(node, pose), inverse[i])))
    }
    return { length, frames: out }
  }
  const clips = Object.fromEntries(j.animations.map((a) => [a.name, sample(a)]))
  // measure them standing, to scale and place
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], stand = clips.idle.frames[0]
  P.forEach((p, i) => { for (let r = 0; r < 3; r++) { let v = 0, all = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k], m = stand[J[i * 4 + k]]; v += w * (m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); all += w } v /= all; lo[r] = Math.min(lo[r], v); hi[r] = Math.max(hi[r], v) } })
  const k = TALL / (hi[1] - lo[1]), fit = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, (-k * (lo[0] + hi[0])) / 2, -k * lo[1], (-k * (lo[2] + hi[2])) / 2, 1]
  const data = [], at = {}
  let row = 0
  for (const [name, c] of Object.entries(clips)) {
    at[name] = [row, c.frames.length]; row += c.frames.length
    for (const bones of c.frames) for (const m of bones) { const f = mul(fit, m); for (let r = 0; r < 3; r++) data.push(f[r], f[4 + r], f[8 + r], f[12 + r]) }
  }
  const b64 = (a) => Buffer.from(a.buffer).toString('base64')
  return { sw: names, rgb: colours, p: b64(Float32Array.from(P.flat())), n: b64(Int8Array.from(N.flat(), (v) => Math.round(v * 127))), s: b64(Uint8Array.from(S)), j: b64(Uint8Array.from(J)), w: b64(Uint8Array.from(W)), i: b64(Uint16Array.from(I)), bones: skin.joints.length, rows: row, clips: at, m: b64(Uint16Array.from(data, (v) => DataUtils.toHalfFloat(v))) }
}

export function kit() {
  const out = {}
  for (const pack of readdirSync(ASSETS, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const f of readdirSync(ASSETS + pack.name).filter((f) => f.endsWith('.glb'))) out[pack.name + '/' + f.slice(0, -4)] = (pack.name === 'crowd' ? person : bake)(path.join(ASSETS, pack.name, f))
  return out
}
