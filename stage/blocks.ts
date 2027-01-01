// A file cut into the things it is made of: imports, functions, classes, constants, tests, headings.
// Not a parser. A new thing starts on a line that begins at the left edge; that is right often enough to build with.
import type { Block, BlockKind } from './types.ts'
const CODE = /\.(m?[jt]sx?|cjs|cts|py|rs|go|java|kt|swift|rb|php|c|h|cc|cpp|hpp|cs|sh)$/i
const NOTE = /^\s*(\/\/|#|\/\*|\*|""")/

function named(line: string): { name: string; kind: BlockKind } {
  let m: RegExpExecArray | null
  if ((m = /\bclass\s+([\w$]+)/.exec(line)) && /^\s*(export\s+)?(default\s+)?(abstract\s+)?class\b/.test(line)) return { name: m[1]!, kind: 'class' }
  if ((m = /\b(?:function\*?|def|fn|func)\s+([\w$]+)/.exec(line))) return { name: m[1]!, kind: 'function' }
  if ((m = /^(?:export\s+)?(?:interface|type|enum|struct|trait|impl)\s+([\w$]+)/.exec(line))) return { name: m[1]!, kind: 'class' }
  if ((m = /^(?:export\s+)?(?:const|let|var)\s+([\w$]+)/.exec(line))) return { name: m[1]!, kind: /=>|\bfunction\b/.test(line) ? 'function' : 'value' }
  if ((m = /^(?:test|it|describe)\(\s*(['"`])(.*?)\1/.exec(line))) return { name: m[2]!, kind: 'test' }
  if (/^(import|from|use|package|#include)\b/.test(line) || /^(const|let|var)\s.*\brequire\(/.test(line)) return { name: 'imports', kind: 'imports' }
  if ((m = /^export\s+default\b/.exec(line))) return { name: 'default export', kind: 'function' }
  if ((m = /^([\w$.]+)\s*=[^=]/.exec(line))) return { name: m[1]!, kind: 'value' }
  return { name: line.trim().slice(0, 24), kind: 'value' }
}

export function blocks(path: string, lines: string[]): Block[] {
  const out: Block[] = []
  if (/\.(md|mdx)$/i.test(path)) {
    lines.forEach((l, i) => { const m = /^#{1,3}\s+(.*)/.exec(l); if (m || !out.length) out.push({ from: i, name: m ? m[1]! : 'intro', kind: 'heading' } as Block) })
  } else if (CODE.test(path)) {
    let quoted = false, note = -1
    lines.forEach((l, i) => {
      const inside = quoted
      if ((l.match(/(?<!\\)`/g)?.length ?? 0) % 2) quoted = !quoted
      if (inside) return
      if (NOTE.test(l) && !/^\s/.test(l)) { if (note < 0) note = i; return }
      if (/^[^\s\})\]`'"|&?:.+\-*,]/.test(l)) {
        const what = named(l), last = out.at(-1)
        if (!(what.kind === 'imports' && last?.kind === 'imports')) out.push({ from: note >= 0 ? note : i, ...what } as Block)
      }
      if (l.trim()) note = -1
    })
  }
  if (!out.length) for (let i = 0; i < Math.max(1, lines.length); i += 40) out.push({ from: i, name: i ? `from line ${i + 1}` : path.slice(path.lastIndexOf('/') + 1), kind: 'value' } as Block)
  out[0].from = 0
  out.forEach((b, i) => { b.to = i + 1 < out.length ? out[i + 1].from : Math.max(b.from + 1, lines.length) })
  // a run of short constants is one thing, not ten slivers
  const tidy: Block[] = []
  for (const b of out) {
    const last = tidy.at(-1)
    if (last && last.kind === 'value' && b.kind === 'value' && b.to - b.from <= 4 && last.to - last.from <= 14) { last.to = b.to; last.more = (last.more ?? 0) + 1 }
    else tidy.push({ ...b })
  }
  // and no tower of a hundred floors
  while (tidy.length > 22) {
    let best = 0
    for (let i = 1; i < tidy.length - 1; i++) if (tidy[i + 1].to - tidy[i].from < tidy[best + 1].to - tidy[best].from) best = i
    const [a, b] = [tidy[best], tidy[best + 1]], keep = b.to - b.from > a.to - a.from ? b : a
    tidy.splice(best, 2, { ...keep, from: a.from, to: b.to, more: (a.more ?? 0) + (b.more ?? 0) + 1 })
  }
  return tidy
}
export const title = (b: Block) => (b.kind === 'function' ? `${b.name}()` : b.name) + (b.more ? `  +${b.more}` : '')
