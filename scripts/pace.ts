// Dev: frames a second in the two views that matter. npx tsx scripts/pace.ts <url>
import { open } from './browser.ts'
const { b, p } = await open(process.argv[2], { w: 1600, h: 900, free: true })
const measure = () => p.evaluate(() => new Promise((ok) => { let n = 0, from = 0; const f = (t: number) => { from ||= t; n++; t - from < 6000 ? requestAnimationFrame(f) : ok({ fps: +(n / (t - from) * 1000).toFixed(1), ratio: town.ratio }) }; requestAnimationFrame(f) }))
await new Promise((r) => setTimeout(r, 5000))
console.log('map  ', JSON.stringify(await measure()))
await p.evaluate(() => { const h = [...town.town.houses.values()].sort((a, c) => c.rows.length - a.rows.length)[0]; town.act.visit(h, 4) })
await new Promise((r) => setTimeout(r, 4000))
console.log('near ', JSON.stringify(await measure()))
await b.close()
