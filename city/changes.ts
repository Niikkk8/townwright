// What is different between the file as it was when the page opened and the file now. Not the list of edits: something
// written and taken out again does not show up.
export interface Row {
  n?: number // not for a line that is gone
  t: string
  k?: 'new' | 'cut'
}
export interface Diff {
  rows: Row[]
  add: number
  cut: number
  spots: number[] // the row each change starts at
}
export function diff(was: string[], now: string[]): Diff {
  let a = 0, b = was.length, c = now.length; while (a < b && a < c && was[a] === now[a]) a++; while (b > a && c > a && was[b - 1] === now[c - 1]) { b--; c-- }
  const n = b - a, m = c - a, rows: Row[] = []; for (let i = 0; i < a; i++) rows.push({ n: i + 1, t: now[i] })
  if (n * m > 6e6) { for (let i = a; i < b; i++) rows.push({ k: 'cut', t: was[i] }); for (let j = a; j < c; j++) rows.push({ k: 'new', n: j + 1, t: now[j] }) } // too much of it is different to line up
  else {
    const W = m + 1, L = new Uint32Array((n + 1) * W); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * W + j] = was[a + i] === now[a + j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1])
    let i = 0, j = 0; while (i < n || j < m) if (i < n && j < m && was[a + i] === now[a + j]) { rows.push({ n: a + j + 1, t: now[a + j] }); i++; j++ } else if (i < n && (j >= m || L[(i + 1) * W + j] >= L[i * W + j + 1])) rows.push({ k: 'cut', t: was[a + i++] }); else { rows.push({ k: 'new', n: a + j + 1, t: now[a + j] }); j++ }
  }
  for (let j = c; j < now.length; j++) rows.push({ n: j + 1, t: now[j] })
  let add = 0, cut = 0; const spots: number[] = []; rows.forEach((r, i) => { if (r.k === 'new') add++; else if (r.k === 'cut') cut++; if (r.k && !rows[i - 1]?.k) spots.push(i) })
  return { rows, add, cut, spots }
}
