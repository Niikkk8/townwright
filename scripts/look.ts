// Dev: stills of a live town. Args: repo folder, then code|name pairs
import { serve } from '../server/index.ts'
import { open } from './browser.ts'
const [root, ...jobs] = process.argv.slice(2), s = await serve({ root, port: 0 }), { b, p } = await open(s.url + '?manual', { w: 1600, h: 900 })
await p.evaluate(() => { window.run = (s) => { for (let i = 0; i < s * 30; i++) town.frame(1 / 30, false); town.frame(1 / 30) } })
try { for (const j of jobs) { const k = j.lastIndexOf('|'); const r = await p.evaluate(j.slice(0, k)); if (r !== undefined) console.log(JSON.stringify(r)); await p.screenshot({ path: `shots/${j.slice(k + 1)}.png` }) } } finally { await b.close(); await s.close() } process.exit(0)
