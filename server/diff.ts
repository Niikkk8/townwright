import type { Hunk } from '../types/protocol.ts'

// Line diff as splices to apply in order: [{ at, del, add: [...] }], positions in the text as it is when each one runs.
export function diffLines(a: string[], b: string[]): Hunk[] {
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let e = 0
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e)
  if (!A.length && !B.length) return []
  if (!A.length || !B.length || A.length * B.length > 4e6) return [{ at: s, del: A.length, add: B }]
  // longest common subsequence, plain table: A and B are what is left after the shared ends
  const w = B.length + 1, t = new Uint16Array((A.length + 1) * w)
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--)
      t[i * w + j] = A[i] === B[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!)
  const out: Hunk[] = []
  let i = 0, j = 0, cur: Hunk | null = null
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { cur = null; i++; j++; continue }
    if (!cur) out.push((cur = { at: s + j, del: 0, add: [] }))
    if (j >= B.length || (i < A.length && t[(i + 1) * w + j]! >= t[i * w + j + 1]!)) { cur.del++; i++ }
    else { cur.add.push(B[j]!); j++ }
  }
  return out
}
export function applyHunks(lines: string[], hunks: Hunk[]) {
  const out = lines.slice()
  for (const h of hunks) out.splice(h.at, h.del, ...h.add)
  return out
}
