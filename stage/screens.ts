// Code on a canvas. Two kinds of picture: a sharp page for panels near the camera, and a cheap sketch of
// coloured bars for the rest. Text is never lit or tone mapped, so it keeps the colours written here.
import { colourLine, langOf } from '../web/syntax.ts'

export const COLS = 80 // characters across a panel
export const WIN = 48 // most lines a panel shows at once
export const PPU = 320 // canvas pixels for one world unit
export const WIDE = 4, LINE = 0.084, HEAD = 0.34, FOOT = 0.14 // panel sizes in world units
export const heightOf = (lines) => HEAD + FOOT + Math.max(8, Math.min(WIN, lines)) * LINE

//          text       comment    string     keyword    number     call       type
const INK = ['#dbe3f2', '#6f809c', '#b9e48b', '#c99cff', '#ffa977', '#86b4ff', '#62dccb']
const GUTTER = 0.3 * PPU

export function states(file) { // whether each line starts inside a block comment
  if (file.states) return file.states
  const lang = langOf(file.path), out = []
  let inside = false
  for (const l of file.lines) { out.push(inside); inside = colourLine(l, inside, lang).inBlock }
  return (file.states = out)
}
const runs = (file, i, text) => { // [from, to, colour] across one line
  const { colours } = colourLine(text, states(file)[i] ?? false, langOf(file.path), true), out = []
  for (let a = 0, b = 1; b <= text.length; b++) if (b === text.length || colours[b] !== colours[a]) { out.push([a, b, colours[a]]); a = b }
  return out
}
const tidy = (s) => s.replaceAll('\t', '  ')

function header(g, w, px, file, accent, size) {
  g.fillStyle = accent; g.fillRect(0, 0, w, Math.max(3, 0.03 * px))
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#f2f5fb'; g.font = `700 ${size}px "Familjen Grotesk", system-ui`
  g.fillText(file.name, 0.11 * px, 0.18 * px, w * 0.72)
  g.textAlign = 'right'; g.fillStyle = '#7f8da8'; g.font = `400 ${size * 0.72}px "Familjen Grotesk", system-ui`
  g.fillText(file.soon ? 'new file' : `${file.lines.length} lines`, w - 0.11 * px, 0.18 * px)
  g.textAlign = 'left'
  g.fillStyle = '#ffffff14'; g.fillRect(0, HEAD * px - 2, w, 2)
}

// view: { top: first line shown, rows: how many, shown(i): characters typed so far, mark(i): 0..1 freshness, gone: line, cursor: line }
// rows: [first, last] to repaint just those, leaving the rest of the page as it was
export function sharp(canvas, file, accent, view, rows = null) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, lh = LINE * PPU
  g.letterSpacing = '0.01px' // any spacing at all turns ligatures off, so => stays =>
  if (!rows) { g.fillStyle = '#0c1220'; g.fillRect(0, 0, w, h); header(g, w, PPU, file, accent, 50) }
  const cw = (w - GUTTER - 0.1 * PPU) / COLS
  g.font = '600 10px "JetBrains Mono", Consolas, monospace'
  const font = `600 ${(cw / (g.measureText('0').width / 10)).toFixed(2)}px "JetBrains Mono", Consolas, monospace`
  g.textBaseline = 'middle'
  for (let r = rows ? rows[0] : 0; r <= (rows ? rows[1] : view.rows - 1); r++) {
    const i = view.top + r
    if (i >= file.lines.length) break
    const y = HEAD * PPU + r * lh, mid = y + lh / 2 + 1, fresh = view.mark(i)
    if (rows) { g.fillStyle = '#0c1220'; g.fillRect(0, y, w, lh) }
    if (fresh > 0) {
      g.fillStyle = `rgba(52, 211, 153, ${0.2 * fresh})`; g.fillRect(0, y, w, lh)
      g.fillStyle = `rgba(52, 211, 153, ${fresh})`; g.fillRect(0, y, 6, lh)
    }
    if (view.gone === i) { g.fillStyle = '#fb7185'; g.fillRect(0, y - 2, w, 3) }
    g.font = font; g.textAlign = 'right'; g.fillStyle = fresh > 0 ? '#8ff0c4' : '#4d5b76'; g.fillText(String(i + 1), GUTTER - 0.08 * PPU, mid)
    g.textAlign = 'left'
    const full = tidy(file.lines[i]), n = Math.min(full.length, view.shown(i), COLS)
    for (const [a, b, c] of runs(file, i, full.slice(0, COLS))) {
      if (a >= n) break
      g.fillStyle = INK[c]; g.fillText(full.slice(a, Math.min(b, n)), GUTTER + a * cw, mid)
    }
    if (full.length > COLS && view.shown(i) >= COLS) { g.fillStyle = '#4d5b76'; g.fillText('…', GUTTER + COLS * cw, mid) }
    if (view.cursor === i) { g.fillStyle = accent; g.fillRect(GUTTER + n * cw + 2, y + 3, cw * 0.75, lh - 6) }
  }
}

export function sketch(canvas, file, accent, view) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, px = w / WIDE, lh = LINE * px
  g.fillStyle = '#0c1220'; g.fillRect(0, 0, w, h)
  header(g, w, px, file, accent, 19)
  const cw = (w - 0.3 * px - 0.1 * px) / COLS
  g.globalAlpha = 0.72
  for (let r = 0; r < view.rows; r++) {
    const i = view.top + r
    if (i >= file.lines.length) break
    const full = tidy(file.lines[i]).slice(0, COLS), y = HEAD * px + r * lh, n = view.shown(i)
    for (const [a, b, c] of runs(file, i, full)) {
      const t = full.slice(a, b), lead = t.length - t.trimStart().length, len = Math.min(n - a, t.trimEnd().length) - lead
      if (len <= 0) continue
      g.fillStyle = INK[c]; g.fillRect(0.3 * px + (a + lead) * cw, y + lh * 0.22, len * cw, lh * 0.56)
    }
    if (view.mark(i) > 0) { g.fillStyle = '#34d399'; g.fillRect(2, y, 5, lh) }
  }
  g.globalAlpha = 1
}
