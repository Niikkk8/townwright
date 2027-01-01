// What colour a building is. The folder gives the hue, the kind of file gives the shade, the name gives a small shift.
import * as THREE from 'three'
import type { Coat, FileKind } from './types.ts'

// per district: wall hue, then the one accent its doors, awnings and shutters use
const H: [wall: number, accent: number][] = [[208, 14], [18, 197], [40, 203], [258, 38], [176, 12], [347, 190], [34, 8], [230, 34], [68, 335], [146, 350], [36, 10]]
export const kindOf = (path: string): FileKind => {
  const p = path.toLowerCase(), n = p.split('/').pop()
  return /(^|\/)(tests?|__tests__|spec|e2e|fixtures)\/|[._-](test|spec)\./.test(p) ? 'test' : /\.(css|scss|less|sass|styl)$/.test(n!) ? 'style' : /\.(tsx|jsx|vue|svelte|html|astro)$/.test(n!) ? 'ui' : /\.(md|mdx|txt|rst)$|^(license|readme|notice)/.test(n!) ? 'doc'
    : /\.(json5?|ya?ml|toml|ini|cfg|conf|xml|lock|properties)$|^\.|^(dockerfile|makefile)/.test(n!) ? 'config' : /\.(m?[jt]s|c[jt]s|py|rs|go|java|kt|swift|rb|php|c|h|cc|cpp|cs)$/.test(n!) ? 'code' : 'other'
}
//            hue shift, saturation, lightness
const WALL: Record<FileKind, [shift: number | null, saturation: number, lightness: number]> = { code: [0, 0.6, 0.68], ui: [17, 0.56, 0.69], style: [-22, 0.52, 0.74], test: [4, 0.42, 0.84], doc: [null, 0.62, 0.86], config: [-6, 0.24, 0.62], other: [10, 0.34, 0.78] }
const C = new THREE.Color(), hsl = (h: number, s: number, l: number) => C.setHSL((((h % 360) + 360) % 360) / 360, s, l, THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace), at = (x: number) => x - Math.floor(x)
export function coat(path: string, hue: number, seed: number): Coat {
  const [w, a] = H[hue] ?? H[10], k = WALL[kindOf(path)], q = at(seed * 53), r = at(seed * 211), h = (k[0] === null ? 40 : w + k[0]) + (q - 0.5) * 12, s = k[1] * (hue === 10 ? 0.62 : hue === 3 ? 0.68 : 1), pale = at(seed * 31) < 0.2 && k[2] < 0.8, l = k[2] + (r - 0.5) * 0.07 + (pale ? 0.08 : 0) + (hue === 2 ? 0.03 : 0), warm = at(seed * 17) < 0.3
  return { wall: hsl(h, s, l), shade: hsl(h - 4, s * 0.95, l - 0.055), light: hsl(h + 4, s * 0.9, l + 0.05), paper: [0, 0.025, -0.03].map((d) => hsl(h + 5, hue === 10 || hue === 3 ? 0.55 : kindOf(path) === 'config' ? 0.4 : 0.78, 0.825 + d)), trim: hsl(40, 0.5, 0.93), base: hsl(h, s * 0.5, l - 0.2), roof: warm ? hsl(a + (q - 0.5) * 8, 0.44, 0.56) : hsl(w + (q - 0.5) * 14, hue === 10 ? 0.2 : hue === 3 ? 0.27 : 0.4, 0.5 + r * 0.08), accent: hsl(a, 0.46, 0.54) }
}
// a colour as one number for the graphics card, and back again there
export const UNPACK = 'vec3 unpack(float p){ vec3 c = vec3(floor(p / 65536.), floor(mod(p, 65536.) / 256.), mod(p, 256.)) / 255.; return pow(c, vec3(2.2)); }\n'
const ink = (h: string) => { C.set(h); return `vec3(${C.r.toFixed(4)}, ${C.g.toFixed(4)}, ${C.b.toFixed(4)})` }
// 0 text, 1 comment, 2 string, 3 keyword, 4 number, 5 a call, 6 a type. All dark enough to read on every wall.
export const INKS = `vec3 inkOf(uint k){ return k == 1u ? ${ink('#6b6a70')} : k == 2u ? ${ink('#a3341a')} : k == 3u ? ${ink('#6a2590')} : k == 4u ? ${ink('#8a4a00')} : k == 5u ? ${ink('#134f8c')} : k == 6u ? ${ink('#0b5a5e')} : ${ink('#1d232c')}; }\n`
