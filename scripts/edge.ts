import { serve } from '../server/index.ts'
import { open } from './browser.ts'
for (const d of process.argv.slice(2)) {
  let t = Date.now(); const s = await serve({ root: 'demo/' + d, port: 0 }); const scan = Date.now() - t; t = Date.now()
  const { b, p } = await open(s.url), load = Date.now() - t
  const fps = await p.evaluate(() => new Promise((ok) => { let n = 0, s = performance.now(); const f = (t: number) => (n++, t - s < 5000 ? requestAnimationFrame(f) : ok({ fps: +(n / 5).toFixed(1), ratio: town.ratio, files: town.world.town.size, blank: [...town.world.town.values()].filter((h) => h.slots.includes(-1)).length, over: Object.entries<{ used: number; n: number }>(town.world.kit.pool).concat([['house', town.world.houses.pool.box]]).filter(([, v]) => v.used > v.n).map(([k, v]) => k + ' ' + v.used + '/' + v.n), letters: town.world.letters.n, lines: [...town.world.town.values()].reduce((a, h) => a + h.rows.length, 0) })); setTimeout(() => requestAnimationFrame(f), 1500) }))
  await p.screenshot({ path: `shots/e-${d}.png` }); await p.click('#walk'); await p.waitForTimeout(2600); await p.keyboard.down('w'); await p.waitForTimeout(1500); await p.screenshot({ path: `shots/e-${d}-walk.png` })
  console.log(d, 'scan', scan, 'ms, page', load, 'ms', JSON.stringify(fps)); await b.close(); await s.close()
}
process.exit(0)
