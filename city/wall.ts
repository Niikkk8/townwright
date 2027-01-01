// The wrap on the scaffold. It carries the lines Claude is writing, big enough to read from across the street.
import * as THREE from 'three'
import type { Cv, Site, Tex } from './types.ts'
import type { Hunk } from '../types/protocol.ts'

const COLS = 54, ROW = 38, TOP = 64, PAD = 30, MOST = 52, W = 1024
const INK = { word: '#ffb86b', text: '#a5e08c', note: '#8a9bb5', num: '#ff9d8a', call: '#8cc8ff', rest: '#eef3fa' }
const PART = /(\/\/.*$|\/\*.*$|^\s*\*.*$|^\s*#.*$)|('(?:[^'\\]|\\.)*'?|"(?:[^"\\]|\\.)*"?|`(?:[^`\\]|\\.)*`?)|(?<!\.)\b(export|import|from|const|let|var|function|return|if|else|for|while|new|class|extends|async|await|type|interface|def|in|of|throw|try|catch|null|true|false|undefined|self|None|pub|fn|use|impl|struct)\b|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)(?=\()/g

// the lines to show: the longest piece of the edit with a little of the file around it
export interface Code {
  rows: { n: number; t: string; add: boolean }[]
  from: number // the first new one
  count: number
}
export function rowsOf(f: { lines: string[] }, hunks: Hunk[]): Code {
  let k = -1, most = -1; hunks.forEach((h, i) => { const n = h.add.length + h.del * 0.01; if (n > most) { most = n; k = i } }); if (k < 0) return { rows: [], from: 0, count: 0 }
  let at = hunks[k].at; for (const h of hunks.slice(k + 1)) if (h.at <= at) at += h.add.length - h.del
  const add = Math.min(hunks[k].add.length, MOST - 8), a = Math.max(0, at - 3), b = Math.min(f.lines.length, at + add + 5), body = f.lines.slice(a, b), cut = Math.min(...body.filter((l) => l.trim()).map((l) => l.replace(/\t/g, '  ').match(/^ */)![0].length), 40)
  return { rows: body.map((l, i) => ({ n: a + i + 1, t: l.replace(/\t/g, '  ').slice(cut), add: a + i >= at && a + i < at + add })), from: at - a, count: add }
}

interface Kit {
  cv: Cv
  tex: Tex
  NIGHT: boolean
  TOY: boolean
}
function print({ cv, tex }: Kit, st: Site) {
  const { rows } = st.code!, H = TOP + (rows.length + 1) * ROW
  const t = tex(cv(W, H, (g) => {
    g.fillStyle = '#0d1826'; g.fillRect(0, 0, W, H); g.fillStyle = st.c; g.fillRect(0, 0, W, TOP - 10); g.fillStyle = '#101820'; g.font = '700 34px "Overpass"'; g.textBaseline = 'middle'; g.fillText(st.f.name, PAD, TOP / 2 - 3, W - PAD * 2)
    g.font = '400 29px "Overpass Mono"'; const cw = g.measureText('m').width
    rows.forEach((r, i) => {
      const y = TOP + i * ROW + ROW / 2; if (r.add) { if (st.code!.count < rows.length) { g.fillStyle = '#17362f'; g.fillRect(0, y - ROW / 2, W, ROW) } g.fillStyle = '#5fe39a'; g.fillRect(0, y - ROW / 2, 8, ROW) }
      const s = r.t.length > COLS ? r.t.slice(0, COLS - 1) + '…' : r.t; g.globalAlpha = r.add ? 1 : 0.6; let k = 0; const put = (q: string, c: string) => { g.fillStyle = c; g.fillText(q, PAD + k * cw, y); k += q.length }
      let from = 0; for (const m of s.matchAll(PART)) { put(s.slice(from, m.index), INK.rest); put(m[0], m[1] ? INK.note : m[2] ? INK.text : m[3] ? INK.word : m[4] ? INK.num : INK.call); from = m.index + m[0].length } put(s.slice(from), INK.rest); g.globalAlpha = 1
    })
  })); return { t, H }
}

// one sheet per open side, all with the same print. `at` puts a sheet on its side of the building
export interface Wall {
  mesh: THREE.Group
  tall: number
  wide: number
  free(): void
  set(top: number, show: number, u01: number): void // u01: how much has been typed
}
export function wall(kit: Kit, st: Site, sides: { l: number; at: (q: THREE.PlaneGeometry) => THREE.BufferGeometry }[], bottom: number): Wall | null {
  if (!st.code?.rows.length || !sides.length) return null
  const { t, H } = print(kit, st), wide = Math.max(...sides.map((s) => s.l)), px = wide / W, rows = st.code.rows.length, tall = Math.min(wide * 0.72, H * px)
  const u = { map: { value: t }, H: { value: H }, px: { value: px }, tall: { value: tall }, typed: { value: 0 }, roll: { value: 0 }, show: { value: 0 }, low: { value: bottom }, from: { value: st.code.from }, count: { value: st.code.count }, glow: { value: kit.NIGHT ? 1.5 : kit.TOY ? 0.95 : 1.05 } }
  const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.FrontSide, toneMapped: false, vertexShader: 'varying vec2 q; varying float wy; void main(){ q = uv; vec4 w = modelMatrix * vec4(position, 1.); wy = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    // q is in world units from the top left corner. The name stays put while the lines roll under it
    fragmentShader: `uniform sampler2D map; uniform float H, px, tall, typed, roll, show, low, from, count, glow; varying vec2 q; varying float wy;
void main(){ if (wy < low || q.y > tall * show) discard; vec2 p = q / px; float head = step(p.y, ${TOP}. - 10.), y = head > .5 ? p.y : p.y + roll * ${ROW}.; float row = (y - ${TOP}.) / ${ROW}., i = floor(row), k = i - from;
vec3 c = texture2D(map, vec2(p.x / ${W}., 1. - y / H)).rgb; vec3 paper = vec3(.0040, .0092, .0194);
if (y > H - 2.) c = paper;
if (head < .5 && row >= 0. && k >= 0. && k < count) { float t = typed - k, x = (p.x - ${PAD}.) / ${W - PAD * 2}.; if (t <= 0.) c = paper; else if (t < 1.) { if (x > t) c = paper; if (abs(x - t) < .012) c = vec3(1.); } c *= 1. + .5 * smoothstep(3., 0., t) * step(0., t); }
gl_FragColor = vec4(c * glow, 1.);
#include <colorspace_fragment>
}` })
  const mesh = new THREE.Group(); for (const s of sides) { const g = new THREE.PlaneGeometry(s.l, (tall * s.l) / wide), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * wide, (1 - uv.getY(i)) * tall); mesh.add(new THREE.Mesh(s.at(g.translate(0, (-tall * s.l) / wide / 2, 0)), mat)) }
  const seen = (tall / px - TOP) / ROW
  return { mesh, tall, wide, free: () => { t.dispose(); mat.dispose() }, set(top, show, u01) { mesh.position.y = top; u.show.value = show; const n = u01 * st.code!.count; u.typed.value = u01 >= 1 ? 1e4 : n; u.roll.value = Math.max(0, Math.min(rows + 0.6 - seen, st.code!.from + n + 2.5 - seen)) } }
}
