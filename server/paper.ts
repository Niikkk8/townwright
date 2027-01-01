// Your repo as a paper city: a building to cut out and fold for each big file, its own code on the walls, and a plan to stand them on.
import { blocks } from '../stage/blocks.ts'
import { Pdf, wide } from './pdf.ts'
import type { Spot, Stroke } from './pdf.ts'

/** One building to cut out: the file, its walls in millimetres, and where it ended up. */
export interface PaperBuilding {
  path: string
  lines: string[]
  w: number
  d: number
  h: number
  rows: number // lines of code on one wall
  name: string
  folder: string
  roof: string
  starts: Map<number, string> // first lines of functions
  sheet?: number
  at?: Spot
}

export const SHEETS: Record<string, [w: number, h: number]> & { a4: [w: number, h: number] } = { a4: [210, 297], letter: [215.9, 279.4] }
const INK = '#243648', SOFT = '#7b8898', FOLD = '#8a97a6', PAPER = '#faf6ea', SHADE = '#efe8d6'
const ROOFS = ['#c8694c', '#5f9e86', '#d9ae4d', '#6c8fc4', '#9a7fb8', '#b98a63', '#8aa04e', '#c77b98']
const TEST = /(\.(test|spec)\.|(^|\/)(tests?|__tests__)\/)/, CODE = /\.([cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|vue|svelte|astro|css|scss|html|sql|sh|lua|dart|ex|exs|scala|zig)$/
const GLUE = 9, LIP = 7, ROW = 1.55, SIZE = 1.36, HEAD = 9 // mm
const EM = 0.6 // a Courier letter is this wide

// the buildings: which files, how big, what is on each wall
export function city(files: Map<string, string[]>, most = 12): PaperBuilding[] {
  const all = [...files].filter(([p, l]) => l.length >= 8).map(([path, lines]) => ({ path, lines }))
  const rank = (f: { path: string }) => (CODE.test(f.path) ? 0 : 2) + (TEST.test(f.path) ? 1 : 0) // the program first, then its tests, then its papers
  const picked = all.sort((a, b) => rank(a) - rank(b) || b.lines.length - a.lines.length || a.path.localeCompare(b.path)).slice(0, most)
  const folders = [...new Set(picked.map((f) => f.path.split('/').slice(0, -1).join('/')))].sort()
  return picked.sort((a, b) => a.path.localeCompare(b.path)).map((f) => {
    const small = f.lines.length < 160, w = small ? 40 : 48, d = small ? 30 : 36, per = f.lines.length / 4
    const h = Math.max(38, Math.min(196, Math.ceil(per + 1) * ROW + HEAD + 3)), rows = Math.floor((h - HEAD - 2) / ROW)
    const at = f.path.lastIndexOf('/')
    return { ...f, w, d, h, rows, name: f.path.slice(at + 1), folder: at < 0 ? '' : f.path.slice(0, at), roof: ROOFS[folders.indexOf(at < 0 ? '' : f.path.slice(0, at)) % ROOFS.length], starts: new Map(blocks(f.path, f.lines).filter((b) => b.kind !== 'imports').map((b) => [b.from, b.name])) }
  })
}
const across = (b: PaperBuilding) => LIP + 2 * b.w + 2 * b.d + GLUE, down = (b: PaperBuilding) => LIP + b.d + b.h
const fit = (s: string, size: number, room: number) => Math.min(size, room / wide(s))

// one building, flat. x, y: its top left corner, lips included
function net(pdf: Pdf, b: PaperBuilding, x: number, y: number) {
  const x0 = x + LIP, roof = y + LIP, top = roof + b.d, foot = top + b.h, cut: Stroke = { line: INK, pen: 0.25 }, tab: Stroke = { fill: '#ffffff', line: INK, pen: 0.25 }
  const walls = [b.w, b.d, b.w, b.d]
  // tabs first, so that the walls lie over their edges
  pdf.poly([[x0, roof], [x, roof + 4], [x, top - 4], [x0, top]], tab).poly([[x0 + b.w, roof], [x0 + b.w + LIP, roof + 4], [x0 + b.w + LIP, top - 4], [x0 + b.w, top]], tab).poly([[x0, roof], [x0 + 4, y], [x0 + b.w - 4, y], [x0 + b.w, roof]], tab)
  const end = x0 + 2 * b.w + 2 * b.d
  pdf.poly([[end, top], [end + GLUE, top + 5], [end + GLUE, foot - 5], [end, foot]], tab)
  // the roof carries the name
  pdf.box(x0, roof, b.w, b.d, { fill: b.roof, ...cut })
  const big = fit(b.name, 6, b.w - 6); pdf.text(b.name, x0 + b.w / 2, roof + b.d / 2 + big * 0.35, big, { font: 'head', colour: '#ffffff', middle: true })
  // the code runs round the building: front, right, back, left
  let line = 0, left = x0
  walls.forEach((w, i) => {
    pdf.box(left, top, w, b.h, { fill: i % 2 ? SHADE : PAPER, ...cut })
    const name = i ? `${b.name}, line ${Math.min(line + 1, b.lines.length)}` : b.name, s = fit(name, i ? 2.3 : 4.2, w - 5)
    pdf.text(name, left + 2.5, top + 6, s, { font: 'head', colour: i ? SOFT : INK })
    const cols = Math.floor((w - 8.6) / (SIZE * EM))
    for (let r = 0; r < b.rows && line < b.lines.length; r++, line++) {
      const yy = top + HEAD + (r + 1) * ROW, start = b.starts.has(line)
      if (start && r) pdf.line([left, yy - ROW * 0.82], [left + w, yy - ROW * 0.82], { line: FOLD, pen: 0.14 }) // a floor for each function
      const t = b.lines[line]!.replaceAll('\t', '  ').trimEnd()
      if (!t) continue
      pdf.text(String(line + 1).padStart(4), left + 1.6, yy, SIZE, { font: 'mono', colour: '#a3adb8' })
      pdf.text(t.length > cols ? t.slice(0, cols - 1) + '\u00bb' : t, left + 6.2, yy, SIZE, { font: start ? 'bold' : 'mono', colour: /^\s*(\/\/|#|\/?\*)/.test(t) ? SOFT : INK })
    }
    if (i === 3 && line < b.lines.length) pdf.text(`${b.lines.length - line} more lines did not fit`, left + 2.5, foot - 0.9, 1.5, { colour: SOFT })
    left += w
  })
  // folds are dashed, over the solid edges
  const fold: Stroke = { line: '#ffffff', pen: 0.32 }, dash: Stroke = { line: FOLD, pen: 0.25, dash: [1.6, 1.1] }
  const folds: [Spot, Spot][] = [[[x0, top], [x0 + b.w, top]], [[x0, roof], [x0 + b.w, roof]], [[x0, roof], [x0, top]], [[x0 + b.w, roof], [x0 + b.w, top]]]
  let v = x0; for (const w of walls) { v += w; folds.push([[v, top], [v, foot]]) }
  for (const [a, c] of folds) pdf.line(a, c, fold).line(a, c, dash)
}

export function paperCity(name: string, files: Map<string, string[]>, { sheet = 'a4', most = 12 }: { sheet?: string; most?: number } = {}) {
  const size = SHEETS[sheet] ?? SHEETS.a4, list = city(files, most), pdf = new Pdf(size), [W, H] = size, day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  if (!list.length) throw new Error('No file here is long enough to build. It takes eight lines.')
  // the plan: where each one stands
  pdf.page()
  const title = fit(name, 15, W - 30)
  pdf.box(9, 9, W - 18, H - 18, { line: INK, pen: 0.5 }).box(11, 11, W - 22, H - 22, { line: INK, pen: 0.15 })
  pdf.text(name, 17, 29, title, { font: 'head' }).text(`${files.size} files. The ${list.length} here are the longest. ${day}.`, 17, 36, 3.6, { colour: SOFT })
  const cols = 3, gapX = (W - 34 - 3 * 48) / 2, step = Math.min(50, (H - 92) / 4)
  list.forEach((b, i) => {
    const x = 17 + (i % cols) * (48 + gapX), y = 45 + Math.floor(i / cols) * step
    pdf.box(x, y, b.w, b.d, { line: INK, pen: 0.25, dash: [2, 1.2] })
    for (let k = 3; k < b.w + b.d; k += 3) pdf.line([x + Math.max(0, k - b.d), y + Math.min(b.d, k)], [x + Math.min(b.w, k), y + Math.max(0, k - b.w)], { line: '#d5dbe1', pen: 0.12 })
    pdf.text(b.name, x, y + b.d + 4, fit(b.name, 3.4, 48), { font: 'head' })
    if (b.folder) pdf.text(b.folder + '/', x, y + b.d + 7.2, fit(b.folder + '/', 2.5, 48), { colour: SOFT })
  })
  const how = ['Print at 100% (actual size) on the thickest paper your printer takes, 160 gsm or more.', 'Cut the solid lines. Score the dashed ones with a blunt knife, then fold them away from you.', 'Glue the long tab first, then the roof. Stand each building on its place above.']
  how.forEach((t, i) => pdf.text(`${i + 1}.  ${t}`, 17, H - 30 + i * 5.4, 3.5))
  // buildings, as many on a sheet as go in
  const tall = H - 20
  let y = Infinity, sheets = 0
  for (const b of [...list].sort((a, c) => down(c) - down(a))) {
    if (y + down(b) > 10 + tall) { pdf.page(); sheets++; y = 10; pdf.text(`${name}  \u00b7  sheet ${sheets}`, W / 2 + 20, 14, 2.6, { colour: SOFT }) }
    b.sheet = sheets; b.at = [(W - across(b)) / 2, y]; net(pdf, b, ...b.at); y += down(b) + 6
  }
  return { bytes: pdf.end(`${name}, a paper city`), list, pages: sheets + 1 }
}
