// The smallest PDF that can hold lines, washes and text. Sizes in millimetres, y down from the top. Uses the fonts every reader has.
import { deflateSync } from 'node:zlib'
export type Spot = [x: number, y: number]
export interface Stroke { fill?: string | null; line?: string | null; pen?: number; dash?: number[] | null; open?: boolean }
export type Font = 'mono' | 'bold' | 'sans' | 'head'
export interface Lettering { font?: Font; colour?: string; middle?: boolean }

const K = 72 / 25.4, n = (v: number) => (Math.round(v * 1000) / 1000).toString()
const FONTS: Record<Font, string> = { mono: 'Courier', bold: 'Courier-Bold', sans: 'Helvetica', head: 'Helvetica-Bold' }
// the readers' own fonts know western letters only: anything else is shown as a dot, never dropped, so columns still line up
const latin = (s: string) => [...s].map((c) => (c.codePointAt(0)! >= 32 && c.codePointAt(0)! < 127) || (c >= '\u00a1' && c <= '\u00ff') ? c : '\u00b7').join('')
const esc = (s: string) => latin(s).replace(/[\\()]/g, '\\$&')
const rgb = (h: string) => [1, 3, 5].map((i) => n(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ')
// about how wide Helvetica Bold sets a text, in ems: only used to make a name fit, so it guesses wide
export const wide = (s: string) => [...s].reduce((w, c) => w + (/[ilj.,:;'|!]/.test(c) ? 0.3 : /[mwMW@]/.test(c) ? 0.92 : /[A-Z]/.test(c) ? 0.74 : 0.6), 0)

export class Pdf {
  w: number
  h: number
  pages: string[][]
  out!: string[] // the page being drawn; page() starts one
  constructor([w, h]: [w: number, h: number]) { this.w = w; this.h = h; this.pages = [] }
  page() { this.out = []; this.pages.push(this.out); return this }
  y(v: number) { return n((this.h - v) * K) }
  poly(points: Spot[], { fill = null, line = null, pen = 0.2, dash = null, open = false }: Stroke = {}) {
    this.out.push(`q ${fill ? rgb(fill) + ' rg ' : ''}${line ? rgb(line) + ' RG ' : ''}${n(pen * K)} w 1 j ${dash ? `[${dash.map((d) => n(d * K)).join(' ')}] 0 d ` : ''}${points.map(([x, y], i) => `${n(x * K)} ${this.y(y)} ${i ? 'l' : 'm'}`).join(' ')} ${open ? 'S' : fill && line ? 'b' : fill ? 'f' : 's'} Q`)
    return this
  }
  box(x: number, y: number, w: number, h: number, o?: Stroke) { return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o) }
  line(a: Spot, b: Spot, o?: Stroke) { return this.poly([a, b], { open: true, line: '#243648', ...o }) }
  text(s: string, x: number, y: number, size: number, { font = 'sans', colour = '#243648', middle = false }: Lettering = {}) { // size in mm; y is the foot of the letters
    if (middle) x -= (wide(s) * size) / 2
    this.out.push(`BT /${font} ${n(size * K)} Tf ${rgb(colour)} rg ${n(x * K)} ${this.y(y)} Td (${esc(s)}) Tj ET`)
    return this
  }
  end(title: string) {
    const names = Object.keys(FONTS) as Font[], objects: Buffer[] = [], add = (s: string | Buffer) => objects.push(Buffer.isBuffer(s) ? s : Buffer.from(s, 'latin1'))
    const first = 3 + names.length
    add('<</Type/Catalog/Pages 2 0 R>>')
    add(`<</Type/Pages/Count ${this.pages.length}/Kids[${this.pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}]>>`)
    for (const f of names) add(`<</Type/Font/Subtype/Type1/BaseFont/${FONTS[f]}/Encoding/WinAnsiEncoding>>`)
    this.pages.forEach((p, i) => {
      add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(this.w * K)} ${n(this.h * K)}]/Resources<</Font<<${names.map((f, j) => `/${f} ${3 + j} 0 R`).join('')}>>>>/Contents ${first + i * 2 + 1} 0 R>>`)
      const z = deflateSync(Buffer.from(p.join('\n'), 'latin1'))
      add(Buffer.concat([Buffer.from(`<</Length ${z.length}/Filter/FlateDecode>>stream\n`), z, Buffer.from('\nendstream')]))
    })
    add(`<</Title(${esc(title)})/Creator(Townwright)>>`)
    const parts = [Buffer.from('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n', 'latin1')], at: number[] = []
    let size = parts[0]!.length
    objects.forEach((o, i) => { const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')]); at.push(size); size += b.length; parts.push(b) })
    parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R/Info ${objects.length} 0 R>>\nstartxref\n${size}\n%%EOF\n`))
    return Buffer.concat(parts)
  }
}
