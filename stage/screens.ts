// Code on a canvas. Text is never lit or tone mapped, so it keeps the colours written here.
import { colourLine, langOf } from '../web/syntax.ts'
import { LOOK } from './look.ts'
import type { Building } from './types.ts'
import type { Sheet } from './look.ts'

export const COLS = 80 // characters across an opened floor
export const WIN = 40 // most lines it shows at once
export const PPU = 320 // canvas pixels for one world unit
export const WIDE = 4, LINE = 0.084, HEAD = 0.34, FOOT = 0.14 // sizes of an opened floor, in world units
export const heightOf = (lines: number) => HEAD + FOOT + Math.max(4, Math.min(WIN, lines)) * LINE

//          text       comment    string     keyword    number     call       type
export const INK = LOOK.ink
const PAGE: Sheet = LOOK.sheet ?? LOOK // what an opened floor is made of
const GUTTER = 0.3 * PPU, EDGE = LOOK.draft ? 5 : 0 // the ruled border is left alone

/** A file, as far as its text goes. */
export type Source = Pick<Building, 'path' | 'lines' | 'states'>
export function states(file: Source) { // whether each line starts inside a block comment
  if (file.states) return file.states
  const lang = langOf(file.path), out: boolean[] = []
  let inside = false
  for (const l of file.lines) { out.push(inside); inside = colourLine(l, inside, lang).inBlock }
  return (file.states = out)
}
const runs = (file: Source, i: number, text: string) => { // [from, to, colour] across one line
  const { colours } = colourLine(text, states(file)[i] ?? false, langOf(file.path), true), out: [from: number, to: number, colour: number][] = []
  for (let a = 0, b = 1; b <= text.length; b++) if (b === text.length || colours[b] !== colours[a]) { out.push([a, b, colours[a]]); a = b }
  return out
}
const tidy = (s: string) => s.replaceAll('\t', '  ')
export function fontFor(g: CanvasRenderingContext2D, cw: number) {
  g.font = '600 10px "JetBrains Mono", Consolas, monospace'
  return `600 ${(cw / (g.measureText('0').width / 10)).toFixed(2)}px "JetBrains Mono", Consolas, monospace`
}

export interface CodeLine {
  x: number
  mid: number
  cw: number // the width of one character
  cols: number
  gutter: number
  shown?: number // characters typed so far
  number?: string
  ink?: string[]
  rest?: string
}
// one line of code, its number in the gutter to the left. Returns how many characters were drawn.
export function code(g: CanvasRenderingContext2D, file: Source, i: number, { x, mid, cw, cols, gutter, shown = 1e9, number = LOOK.number, ink = INK, rest = LOOK.number }: CodeLine) {
  if (i >= file.lines.length) return 0
  g.textAlign = 'right'; g.fillStyle = number; g.fillText(String(i + 1), x - gutter, mid)
  g.textAlign = 'left'
  const full = tidy(file.lines[i]), n = Math.min(full.length, shown, cols)
  for (const [a, b, c] of runs(file, i, full.slice(0, cols))) {
    if (a >= n) break
    g.fillStyle = ink[c]; g.fillText(full.slice(a, Math.min(b, n)), x + a * cw, mid)
  }
  if (full.length > cols && shown >= cols) { g.fillStyle = rest; g.fillText('…', x + cols * cw, mid) }
  return n
}

export interface View {
  title: string
  note: string
  top: number // the first line in the window
  rows: number
  shown(i: number): number // characters typed so far
  mark(i: number): number // how fresh a line is, 1 to 0
  gone?: number // lines were cut out above this one
  cursor?: number
}
// The opened floor.
// rows: [first, last] to repaint just those, leaving the rest of the page as it was
export function sharp(canvas: HTMLCanvasElement, file: Source, accent: string, view: View, rows: [number, number] | null = null) {
  const g = canvas.getContext('2d')!, w = canvas.width, lh = LINE * PPU
  g.letterSpacing = '0.01px' // any spacing at all turns ligatures off, so => stays =>
  if (!rows) {
    g.fillStyle = PAGE.paper; g.fillRect(0, 0, w, canvas.height)
    g.fillStyle = accent; g.fillRect(0, 0, w, 0.03 * PPU)
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = PAGE.title; g.font = `700 52px "${LOOK.face}", system-ui`
    g.fillText(view.title, 0.11 * PPU, 0.18 * PPU, w * 0.62)
    g.textAlign = 'right'; g.fillStyle = PAGE.dim; g.font = `400 36px "${LOOK.face}", system-ui`
    g.fillText(view.note, w - 0.11 * PPU, 0.18 * PPU)
    g.fillStyle = PAGE.title + '14'; g.fillRect(0, HEAD * PPU - 2, w, 2)
    if (LOOK.draft) { g.fillStyle = PAGE.title; g.fillRect(0, HEAD * PPU - 6, w, 3); g.lineWidth = 5; g.strokeStyle = PAGE.title; g.strokeRect(2.5, 2.5, w - 5, canvas.height - 5) } // ruled, as a sheet is
  }
  const cw = (w - GUTTER - 0.1 * PPU) / COLS
  const font = fontFor(g, cw)
  g.textBaseline = 'middle'
  for (let r = rows ? rows[0] : 0; r <= (rows ? rows[1] : view.rows - 1); r++) {
    const i = view.top + r
    if (i >= file.lines.length || r >= view.rows) break
    const y = HEAD * PPU + r * lh, mid = y + lh / 2 + 1, fresh = view.mark(i)
    if (rows) { g.fillStyle = PAGE.paper; g.fillRect(EDGE, y, w - EDGE * 2, lh) }
    if (fresh > 0) {
      g.fillStyle = `rgba(${PAGE.fresh ?? '52, 211, 153'}, ${(PAGE.fresh ? 0.34 : 0.2) * fresh})`; g.fillRect(EDGE, y, w - EDGE * 2, lh)
      if (PAGE.fresh) { g.globalAlpha = fresh; g.fillStyle = accent; g.fillRect(EDGE, y, 12, lh); g.globalAlpha = 1 } else { g.fillStyle = `rgba(52, 211, 153, ${fresh})`; g.fillRect(0, y, 6, lh) }
    }
    if (view.gone === i) { g.fillStyle = LOOK.redInk ?? '#fb7185'; g.fillRect(0, y - 2, w, 3) }
    g.font = font
    const n = code(g, file, i, { x: GUTTER, mid, cw, cols: COLS, gutter: 0.08 * PPU, shown: view.shown(i), number: fresh > 0 ? PAGE.freshNumber ?? '#2fbf80' : PAGE.number, ink: PAGE.ink, rest: PAGE.number })
    if (view.cursor === i) { g.fillStyle = accent; g.fillRect(GUTTER + n * cw + 2, y + 3, cw * 0.75, lh - 6) }
  }
}
