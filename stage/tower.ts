// A file as a building: one solid floor for each thing in it, the first on top.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { title } from './blocks.ts'
import { LINE, code, fontFor } from './screens.ts'

export const GAP = 0.09, BAR = 0.3 // between floors; the strip on each floor that carries its name
const PAD = 0.14

const paint = (g, colour) => {
  const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3))
}
const TINT = { function: 1, class: 1, test: 0.85, heading: 0.85, value: 0.42, imports: 0.22 }
export const colourOf = (accent, kind) => new THREE.Color('#3a4560').lerp(new THREE.Color(accent), TINT[kind] ?? 0.6)

// how tall and wide each floor is. Short of space, floors show fewer lines of code.
export function plan(lines, list) {
  const most = Math.max(3, Math.min(12, Math.floor(70 / list.length)))
  const floors = list.map((b) => {
    const show = Math.min(most, b.to - b.from), long = Math.max(...lines.slice(b.from, b.to).map((l) => l.length), 10)
    const w = b.kind === 'imports' ? 4.3 : 2.7 + Math.min(1.5, long / 90 * 1.5)
    const d = b.kind === 'class' ? 2.9 : b.kind === 'imports' ? 2.8 : b.kind === 'value' ? 1.8 : 2.3
    return { ...b, show, w, d, h: BAR + (b.kind === 'imports' ? Math.min(show, 4) : show) * LINE + 0.07, open: false }
  })
  let y = 0.08
  for (let i = floors.length - 1; i >= 0; i--) { floors[i].y = y; y += floors[i].h + GAP }
  return { floors, top: y - GAP, wide: Math.max(...floors.map((f) => f.w)) }
}

// the solid parts and the faces, as one mesh each however many floors there are
export function shell(tower, accent) {
  const solid = [], trim = [], face = [], at = [], seed = []
  for (const f of tower.floors) {
    if (f.open || f.hidden) continue
    const tint = colourOf(accent, f.kind)
    solid.push(paint(new THREE.BoxGeometry(f.w, f.h, f.d).translate(0, f.y + f.h / 2, -f.d / 2), new THREE.Color('#141c2e').lerp(tint, 0.3)))
    trim.push(paint(new THREE.BoxGeometry(f.w + 0.07, 0.045, f.d + 0.07).translate(0, f.y + f.h, -f.d / 2), tint))
    const p = new THREE.PlaneGeometry(f.w, f.h - 0.02).translate(0, f.y + f.h / 2, 0.006), uv = p.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (f.w / tower.wide), (f.y + uv.getY(i) * f.h) / tower.top)
    face.push(p)
    for (let y = f.y + 0.14; y < f.y + f.h - 0.06; y += 0.22) for (let z = -0.22; z > -f.d + 0.12; z -= 0.3) for (const x of [-f.w / 2 - 0.012, f.w / 2 + 0.012]) { at.push(x, y, z); seed.push(Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 13.1 + f.from)) % 1) }
    const block = (colour, w, h, d, x, y, z = 0.02) => trim.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour))
    if (f.hot) { // the agent changed this one: it stays lit
      for (const y of [f.y + 0.02, f.y + f.h - 0.01]) block('#7dffc4', f.w + 0.14, 0.035, 0.05, 0, y, 0.03)
      for (const x of [-f.w / 2 - 0.05, f.w / 2 + 0.05]) block('#7dffc4', 0.045, f.h, 0.05, x, f.y + f.h / 2, 0.03)
    }
    if (f.tested) block('#34e27a', 0.13, 0.13, 0.13, -f.w / 2 - 0.13, f.y + f.h - 0.16)
    if (f.todo) { block('#d8dded', 0.025, 0.5, 0.025, f.w / 2 + 0.12, f.y + f.h - 0.02); block('#ffb020', 0.3, 0.17, 0.02, f.w / 2 + 0.28, f.y + f.h + 0.14) }
  }
  const join = (list) => (list.length ? mergeGeometries(list) : new THREE.BufferGeometry())
  const lights = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
  const out = { solid: join(solid), trim: join(trim), face: join(face), lights }
  for (const g of [...solid, ...trim, ...face]) g.dispose()
  return out
}

// every floor's face on one canvas. near: the code itself under each name. Far: the name, big.
export function facade(canvas, file, tower, accent, ppu, near) {
  const g = canvas.getContext('2d')
  g.letterSpacing = '0.01px'
  g.fillStyle = '#0c1220'; g.fillRect(0, 0, canvas.width, canvas.height)
  for (const f of tower.floors) {
    const y = canvas.height - (f.y + f.h) * ppu, w = f.w * ppu, h = f.h * ppu, tint = '#' + colourOf(accent, f.kind).getHexString()
    g.fillStyle = tint + '2b'; g.fillRect(0, y, w, near ? BAR * ppu : h)
    g.fillStyle = tint; g.fillRect(0, y, 0.06 * ppu, h)
    g.textBaseline = 'middle'; g.textAlign = 'left'
    if (near) {
      g.fillStyle = '#f2f5fb'; g.font = `700 ${0.17 * ppu}px "Familjen Grotesk", system-ui`
      g.fillText(title(f), PAD * ppu, y + BAR * ppu * 0.52, w - 1.1 * ppu)
      g.textAlign = 'right'; g.fillStyle = '#7f8da8'; g.font = `400 ${0.12 * ppu}px "Familjen Grotesk", system-ui`
      g.fillText(f.to - f.from > f.show ? `${f.to - f.from} lines` : `line ${f.from + 1}`, w - PAD * ppu, y + BAR * ppu * 0.52)
      g.textAlign = 'left'
      const cw = (w - (PAD + 0.36) * ppu) / 70
      g.font = fontFor(g, cw)
      for (let r = 0; r < Math.min(f.show, Math.floor((f.h - BAR) / LINE)); r++) code(g, file, f.from + r, { x: (PAD + 0.3) * ppu, mid: y + (BAR + (r + 0.5) * LINE) * ppu, cw, cols: 70, gutter: 0.1 * ppu })
    } else {
      const size = Math.min(h * 0.62, 0.42 * ppu)
      g.fillStyle = '#eef2fb'; g.font = `700 ${size}px "Familjen Grotesk", system-ui`
      g.fillText(title(f), PAD * ppu, y + h / 2 + 1, w - 2 * PAD * ppu)
    }
  }
}

// the name of the file, standing on the roof
export function sign(file, accent, aniso) {
  const c = Object.assign(document.createElement('canvas'), { width: 768, height: 128 }), g = c.getContext('2d')
  g.font = '700 76px "Familjen Grotesk", system-ui'
  const w = Math.min(752, g.measureText(file.name).width + 56)
  g.fillStyle = '#0c1220f2'; g.beginPath(); g.roundRect((768 - w) / 2, 8, w, 112, 22); g.fill()
  g.strokeStyle = accent; g.lineWidth = 5; g.stroke()
  g.fillStyle = '#f4f7fd'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file.name, 384, 68, 700)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso
  const s = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.55), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }))
  return s
}
