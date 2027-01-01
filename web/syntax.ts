// Small colouring for walls: 0 text, 1 comment, 2 string, 3 keyword, 4 number. Not a parser.
const KEY = new Set('import export from default function return const let var if else for while do switch case break continue new class extends super this typeof instanceof in of try catch finally throw async await yield static null undefined true false type interface enum implements public private readonly def None True False elif lambda pass with as fn pub use mut impl struct match go func package select insert update delete create table where and or not'.split(' '))
const HASH = /^(py|rb|sh|ya?ml|toml|ps1|gitignore|editorconfig|env|conf|ini)$/, PROSE = /^(md|mdx|txt|license|notice)$/
export type Lang = 'prose' | 'hash' | 'sql' | 'tag' | 'c'
export const langOf = (path: string): Lang => {
  const x = path.toLowerCase().split('/').pop()!.split('.').pop()!
  return PROSE.test(x) ? 'prose' : HASH.test(x) ? 'hash' : x === 'sql' ? 'sql' : /^(html|xml|vue|svelte)$/.test(x) ? 'tag' : 'c'
}
export function colourLine(line: string, inBlock: boolean, lang: Lang, rich = false) { // rich: also 5 for a call, 6 for a type or a key
  const out = new Uint8Array(line.length)
  if (lang === 'prose') {
    if (/^\s*```/.test(line)) { out.fill(1); return { colours: out, inBlock: !inBlock } }
    if (inBlock) out.fill(4)
    else if (/^#{1,6} /.test(line)) out.fill(3)
    else { for (const m of line.matchAll(/`[^`]+`/g)) out.fill(4, m.index, m.index + m[0].length); for (const m of line.matchAll(/\*\*[^*]+\*\*|\]\([^)]+\)/g)) out.fill(2, m.index, m.index + m[0].length) }
    return { colours: out, inBlock }
  }
  const open = lang === 'tag' ? '<!--' : '/*', close = lang === 'tag' ? '-->' : '*/'
  let i = 0
  while (i < line.length) {
    if (inBlock) { const e = line.indexOf(close, i), end = e < 0 ? line.length : e + close.length; out.fill(1, i, end); inBlock = e < 0; i = end; continue }
    const c = line[i]
    if (lang !== 'hash' && line.startsWith(open, i)) { inBlock = true; continue }
    if ((lang === 'c' && line.startsWith('//', i)) || (lang === 'hash' && c === '#' && (i === 0 || line[i - 1] === ' ')) || (lang === 'sql' && line.startsWith('--', i))) { out.fill(1, i); break }
    if (c === '"' || c === '`' || (c === "'" && lang !== 'tag')) {
      let j = i + 1
      while (j < line.length && line[j] !== c) j += line[j] === '\\' ? 2 : 1
      j = Math.min(j + 1, line.length); out.fill(2, i, j); i = j; continue
    }
    const m = /^[A-Za-z_$][\w$]*|^\d[\w.]*/.exec(line.slice(i, i + 80))
    if (m) { out.fill(/\d/.test(m[0][0]!) ? 4 : KEY.has(lang === 'sql' ? m[0].toLowerCase() : m[0]) ? 3 : !rich ? 0 : line[i + m[0].length] === '(' ? 5 : /^[A-Z][A-Za-z0-9]*[a-z]/.test(m[0]) || (line[i + m[0].length] === ':' && line[i + m[0].length + 1] !== ':') ? 6 : 0, i, i + m[0].length); i += m[0].length } else i++
  }
  return { colours: out, inBlock }
}
