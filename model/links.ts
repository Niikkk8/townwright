import type { Folder, House, Link, Route, Span, Spot, TownPlan } from './types.ts'

// Which file imports which, read from the source on the walls, and the streets between them.
const IMP = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*|@import\s+)['"]([^'"]+)['"]/g, END = ['', '.ts', '.tsx', '.js', '.mjs', '.jsx', '.css', '.json', '.svelte', '.vue', '/index.ts', '/index.tsx', '/index.js', '/index.mjs']
const up = (d: string) => (d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '')
export function links(houses: Map<string, House>) {
  const names = new Map<string, string>(), out: Link[] = [], seen = new Set<string>(); for (const b of houses.values()) if (b.name === 'package.json') { const r = b.rows.find((r) => /^\s{0,4}"name"\s*:/.test(r.s)), n = r?.s.match(/:\s*"([^"]+)"/)?.[1]; if (n) names.set(n, up(b.path)) }
  const find = (p: string) => { for (const q of [p, p.replace(/\.m?jsx?$/, '')]) for (const e of END) if (houses.has(q + e)) return q + e; return null }
  const join = (d: string, s: string) => { const o = d ? d.split('/') : []; for (const x of s.split('/')) if (x === '..') { if (!o.length) return null; o.pop() } else if (x && x !== '.') o.push(x); return o.join('/') }
  for (const b of houses.values()) { if (!/\.(m?[jt]sx?|css|svelte|vue)$/.test(b.path)) continue
    for (const r of b.rows) for (const m of r.s.matchAll(IMP)) { const s = m[1]; let to: string | null = null; if (s[0] === '.') { const j = join(up(b.path), s); to = j && find(j) } else if (/^[@~]\//.test(s)) { for (let d = up(b.path); !to; d = up(d)) { to = find((d ? d + '/' : '') + 'src/' + s.slice(2)) ?? find((d ? d + '/' : '') + s.slice(2)); if (!d) break } } else { const n = [...names.keys()].find((k) => s === k || s.startsWith(k + '/')); if (n) { const d = names.get(n), p = d ? d + '/' : ''; to = (s !== n && (find(p + s.slice(n.length + 1)) ?? find(p + 'src/' + s.slice(n.length + 1)))) || find(p + 'src/index') || find(p + 'index') || p + 'package.json' } }
      const k = to + '>' + b.path; if (to && to !== b.path && houses.has(to) && !seen.has(k)) { seen.add(k); out.push({ from: to, to: b.path }) } } }
  return out
}
const chain = (n: Folder | null | undefined) => { const o: Folder[] = []; for (; n; n = n.up) o.push(n); return o }
export function meet(P: TownPlan, a: string, b: string) { const A = chain(P.all.get(up(a))), B = chain(P.all.get(up(b))), top = A.find((n) => B.includes(n)); return { top, A: A.slice(0, A.indexOf(top!)), B: B.slice(0, B.indexOf(top!)) } }
// Neighbours that import each other get a footbridge over the gap between them.
export function spans(P: TownPlan, list: Link[]) {
  const out = new Map<string, Span>(); for (const l of list) { const { top, A, B } = meet(P, l.from, l.to); if (!A.length || !B.length || top === P.root) continue; let [p, q] = [A.at(-1)!, B.at(-1)!]; if (p.x > q.x) [p, q] = [q, p]; if (Math.abs(p.z - q.z) > 0.01 || q.x - p.x - p.w > 4) continue; const k = p.dir + '|' + q.dir, o = out.get(k) ?? { p, q, n: 0 }; o.n++; out.set(k, o) }
  return out
}
// The walk from one building to another, along streets, down stairs and over bridges. Null when there is open water between them.
export function route(P: TownPlan, houses: Map<string, House>, over: Map<string, Span>, l: Link) {
  const { top, A, B } = meet(P, l.from, l.to); if (top === P.root && (A.length || B.length)) return null
  const stair = (n: Folder) => n.x + n.w - 2.1 - 1.4 * Math.min(1, n.w / 26) + 1.05, last = [A.at(-1), B.at(-1)] as const, pair = last[0] && last[1] && (over.get(last[0].dir + '|' + last[1].dir) ?? over.get(last[1].dir + '|' + last[0].dir))
  const leg = (path: string, line: Folder[]) => { const b = houses.get(path), L = b!.lot, n0 = P.all.get(up(path)), o: Spot[] = [[L.x + b!.w * 0.5, L.y, L.z + 1.7], [L.x + b!.w * 0.5, L.y, L.z + 4.1]]; let z = L.z + 4.1
    const front = (n: Folder) => { const f = n.z - 1.1; if (z < n.z - 11) { o.push([n.x + 0.9, n.y, z], [n.x + 0.9, n.y, f]) } else o.push([o.at(-1)![0], n.y, f]); z = f }
    for (const n of line) { front(n); if (pair && n === line.at(-1)) break; const s = stair(n); o.push([s, n.y, n.z - 0.6], [s, n.y - 2, n.z + 2.2], [s, n.y - 2, n.z + 3]); z = n.z + 3 } return { o, z } }
  const a = leg(l.from, A), b = leg(l.to, B); let mid: Spot[] = []; if (pair) { const f = pair.p.z - 1.1, x0 = pair.p.x + pair.p.w, x1 = pair.q.x, y = pair.p.y; mid = [[x0, y, f], [(x0 + x1) / 2, y + 0.45, f], [x1, y, f]]; if (last[0] === pair.q) mid.reverse() } else if (Math.abs(a.z - b.z) > 1) mid = [[top!.x + 0.9, top!.y, a.z], [top!.x + 0.9, top!.y, b.z]]
  const p = [...a.o, ...mid, ...b.o.reverse()], at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); return { p, at, len: at.at(-1) }
}
