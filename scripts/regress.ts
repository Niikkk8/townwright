// Browser checks for bugs found in review. Arg: a replay page.
import assert from 'node:assert/strict'
import { open, run } from './browser.ts'
const { b, p } = await open(process.argv[2] + '?manual')
await p.evaluate(() => { town.act.follow([...town.crew.list.values()][0]); }); await run(p, 8)
await p.click('#crew button'); await p.evaluate(() => town.act.seek(12)); await run(p, 1)
assert.ok(await p.evaluate(() => town.crew.list.get(town.eye.who.id) === town.eye.who), 'camera follows a painter that no longer exists')
const roof = await p.evaluate(() => { const T = town, h = [...T.world.town.values()].find((h) => h.cols === 1 && h.rows.length > 50 && h.h < 0.42), n = h.rows.length
  T.apply({ type: 'edit', path: h.path, by: null, bulk: true, hunks: [{ at: 20, del: n - 20, add: [] }], total: 20 }); for (let i = 0; i < 90; i++) T.frame(1 / 30); const one = [h.parts.roof[0], !!h.parts.hut, !!h.parts.tank]
  T.apply({ type: 'edit', path: h.path, by: null, bulk: true, hunks: [{ at: 20, del: 0, add: Array(120).fill('x') }], total: 140 }); for (let i = 0; i < 90; i++) T.frame(1 / 30); return [one, [h.parts.roof[0], !!h.parts.hut, !!h.parts.chim]] })
assert.deepEqual(roof, [['prism', false, false], ['slab', true, false]])
const ms = await p.evaluate(() => { const t = performance.now(); town.apply({ type: 'edit', path: 'big/huge.ts', by: null, created: true, hunks: [{ at: 0, del: 0, add: Array.from({ length: 4900 }, (_, i) => 'const a' + i + ' = ' + i) }], total: 4900 }, true); town.frame(1 / 30); return Math.round(performance.now() - t) })
console.log('ok. 4,900 new lines at once:', ms, 'ms'); assert.ok(ms < 1500); await b.close()
