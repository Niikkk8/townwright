import test from 'node:test'
import assert from 'node:assert/strict'
import { diff, type Diff } from '../city/changes.ts'
const show = (d: Diff) => d.rows.map((r) => (r.k === 'new' ? '+' : r.k === 'cut' ? '-' : ' ') + r.t).join('|')
test('changes: what was added, taken out and left alone', () => {
  const d = diff(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e'])
  assert.equal(show(d), ' a|-b|+x| c| d|+e'); assert.deepEqual([d.add, d.cut, d.spots], [2, 1, [1, 5]]); assert.deepEqual(d.rows.filter((r) => r.n).map((r) => r.n), [1, 2, 3, 4, 5])
})
test('changes: a new file, an emptied file, and nothing at all', () => {
  assert.deepEqual([diff([], ['a', 'b']).add, diff(['a', 'b'], []).cut, diff(['a'], ['a']).spots.length], [2, 2, 0])
})
test('changes: both sides can always be read back out of the rows', () => {
  let s = 7; const r = (n: number) => (s = (s * 16807) % 2147483647) % n
  for (let k = 0; k < 300; k++) { const was = Array.from({ length: r(14) }, () => 'abcd'[r(4)]!), now = Array.from({ length: r(14) }, () => 'abcd'[r(4)]!), { rows } = diff(was, now); assert.deepEqual(rows.filter((x) => x.k !== 'new').map((x) => x.t), was); assert.deepEqual(rows.filter((x) => x.k !== 'cut').map((x) => x.t), now) }
})
test('changes: two long files with nothing in common do not hang', () => {
  const t = Date.now(), d = diff(Array.from({ length: 6000 }, (_, i) => 'a' + i), Array.from({ length: 6000 }, (_, i) => 'b' + i)); assert.deepEqual([d.add, d.cut], [6000, 6000]); assert.ok(Date.now() - t < 1500)
})
