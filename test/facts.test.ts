import test from 'node:test'
import assert from 'node:assert/strict'
import { day, facts, namedIn } from '../stage/facts.ts'
import type { Links } from '../stage/links.ts'
import type { Building } from '../stage/types.ts'
import type { World } from '../stage/world.ts'

// a file, a world and its links, with no more in them than the facts are counted from
const file = (path: string, src: string, floors: unknown[] = [], extra = {}) => ({ path, lines: src.split('\n'), tower: { floors }, ...extra }) as unknown as Building
const fn = (name: string) => ({ name, kind: 'function', from: 0, to: 1 })
const make = (list: Building[], users: Record<string, string[]> = {}) => [{ files: new Map(list.map((f) => [f.path, f])) }, { users: new Map(Object.entries(users).map(([k, v]) => [k, new Set(v)])) }] as unknown as [World, Links]
const texts = (f: Building, links: Links, world: World) => facts(f, links, world).map((q) => q.text)

test('only what was counted is said, in the singular when it is one', () => {
  const a = file('a.js', 'x', [fn('build')], { born: Date.UTC(2026, 11, 23, 12) / 1000 }), b = file('b.js', 'x\ny'), [world, links] = make([a, b], { 'a.js': ['b.js'] })
  assert.deepEqual(texts(a, links, world), ['1 LINE', '1 FLOOR', 'IMPORTED BY 1 FILE HERE', 'FIRST COMMITTED 23 DEC 2026'])
  assert.equal(day(Date.UTC(2026, 0, 2, 12) / 1000), '2 JAN 2026')
})
test('tests: named, not named, and nothing said when there is nothing to go on', () => {
  const a = file('a.js', 'x', [fn('build')]), t = file('test/a.test.js', "import './a'\nbuild()"), o = file('test/o.test.js', 'rebuild()\nbuilder()')
  let [world, links] = make([a, t, o], { 'a.js': ['test/a.test.js'] })
  assert.ok(texts(a, links, world).includes('NAMED IN 1 TEST FILE'))
  assert.equal(namedIn(a, links, world, true), 1, 'part of a longer word does not count');
  [world, links] = make([a, o])
  assert.ok(texts(a, links, world).includes('NO TEST NAMES THIS'));
  [world, links] = make([a, t]) // a test names it without importing it: neither claim would be right
  assert.ok(!texts(a, links, world).some((s) => /TEST/.test(s)));
  [world, links] = make([a])
  assert.ok(!texts(a, links, world).some((s) => /TEST/.test(s)), 'no test files at all')
  for (const s of texts(a, links, world)) assert.doesNotMatch(s, /PASS|COVERED|TESTED|APPROVED/)
})
test('no word about imports or tests in a language the scan does not read', () => {
  const a = file('a.py', 'x', [fn('build')]), t = file('tests/t.js', ''), [world, links] = make([a, t])
  assert.deepEqual(texts(a, links, world), ['1 LINE', '1 FLOOR'])
})
test('history: missing, unreadable, or made just now', () => {
  const a = file('a.md', 'x'), b = file('b.md', 'x', [], { born: 1 }), c = file('c.md', 'x', [], { fresh: true })
  let [world, links] = make([a, b, c])
  assert.ok(texts(a, links, world).includes('NO COMMIT WHEN THE SERVER STARTED'))
  assert.ok(texts(c, links, world).includes('NEW THIS SESSION'));
  [world, links] = make([a])
  assert.ok(!texts(a, links, world).some((s) => /COMMIT/.test(s)), 'no dates at all: history was not readable')
})
test('superlatives need to be true of one file only', () => {
  const a = file('a.js', 'x\nTODO: y\nz'), b = file('b.js', 'x'), c = file('c.js', 'x'), [world, links] = make([a, b, c], { 'b.js': ['a.js', 'c.js'], 'c.js': ['a.js'] })
  assert.ok(texts(a, links, world).includes('LONGEST FILE HERE · 3 LINES'))
  assert.ok(texts(a, links, world).includes('TODO ON LINE 2'))
  assert.ok(texts(b, links, world).includes('MOST IMPORTED FILE HERE'))
  b.lines = ['1', '2', '3']
  assert.ok(!texts(a, links, world).some((s) => /LONGEST/.test(s)), 'a tie is not a longest')
})
