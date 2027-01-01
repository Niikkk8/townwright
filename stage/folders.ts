// Which block a file stands in. A top folder that holds most of the repo (src/, packages/) is cut into the folders inside it,
// and those again, so that no block swallows the sheet. `cut` remembers the folders cut so far: adding a file never undoes one.
const dirs = (p: string) => p.split('/').slice(0, -1)
const LEAST = 3 // fewer files than this do not make a block of their own
export function folders(paths: string[], cut = new Set<string>()) {
  const key = (p: string) => { const d = dirs(p); let n = Math.min(1, d.length); while (n < d.length && cut.has(d.slice(0, n).join('/'))) n++; return d.slice(0, n).join('/') }
  const most = Math.max(30, paths.length * 0.3)
  for (let round = 0; round < 40; round++) {
    const by = new Map<string, string[]>()
    for (const p of paths) (by.get(key(p)) ?? by.set(key(p), []).get(key(p))!).push(p)
    const big = [...by].filter(([k, l]) => k && !cut.has(k) && l.length > most && l.some((p) => dirs(p).length > k.split('/').length))
    if (!big.length) break
    for (const [k] of big) cut.add(k)
  }
  const size = new Map<string, number>(), at = new Map<string, string>()
  for (const p of paths) { const k = key(p); at.set(p, k); size.set(k, (size.get(k) ?? 0) + 1) }
  // a folder of one or two files stays with the files beside it
  for (const [p, k] of at) if (k.includes('/') && size.get(k)! < LEAST) { const up = k.slice(0, k.lastIndexOf('/')); at.set(p, up) }
  return at
}
