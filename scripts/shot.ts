// Dev: stills. Args: page, then code|name pairs run in order
import { open } from './browser.ts'
const [url, ...jobs] = process.argv.slice(2), { b, p } = await open(url + '?manual', { w: 1600, h: 900 })
await p.evaluate(() => { window.run = (s) => { for (let i = 0; i < s * 30; i++) town.frame(1 / 30, false); town.frame(1 / 30) } })
for (const j of jobs) { const k = j.lastIndexOf('|'); const r = await p.evaluate(j.slice(0, k)); if (r !== undefined) console.log(JSON.stringify(r)); await p.screenshot({ path: `shots/${j.slice(k + 1)}.png` }) } await b.close()
