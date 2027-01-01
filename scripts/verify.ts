// Plays a recording to the end and compares every wall with the file on disk. Args: page url, repo folder.
import { readFileSync } from 'node:fs'
import { open } from './browser.ts'
interface House {
  rows: { s: string; shown?: number }[]
  jobs: unknown[]
}
const [url, repo] = process.argv.slice(2), { b, p } = await open(url + '?manual&go=follow')
const step = (n: number) => p.evaluate((n) => { let k = 0; for (; k < n * 30; k++) { town.frame(1 / 30) } return { t: +town.tape?.t.toFixed(1), end: +town.tape?.end.toFixed(1), jobs: [...town.crew.list.values()].map((a) => a.jobs.length), play: town.tape?.playing } }, n)
const check = async (tag: string) => { const walls = await p.evaluate(() => [...(town.world.town as Map<string, House>)].map(([k, h]) => [k, h.rows.map((r) => r.s), h.rows.some((r) => r.shown !== undefined), h.jobs.length] as [string, string[], boolean, number])); let bad = 0; for (const [f, rows, half, jobs] of walls) { const d = readFileSync(repo + '/' + f, 'utf8').split(/\r?\n/); if (d.at(-1) === '') d.pop(); const t = d.map((s) => s.replace(/\t/g, '  ').replace(/[\u200b\ufeff\r]/g, '')); const diff = rows.length !== t.length || rows.some((r, i) => r !== t[i] && !r.startsWith('[line hidden')); if (diff || half || jobs) { bad++; console.log('DIFFERS', f, rows.length, t.length, half, jobs) } } console.log(tag, walls.length, 'walls,', bad, 'differ from disk, missed', await p.evaluate(() => town.state.missed)) }
let s, n = 0; do { s = await step(5); n += 5 } while (s.play && n < 400)
console.log('played in', n, 's of screen time', JSON.stringify(s)); await check('after playing')
for (const t of [5, 20, 0]) await p.evaluate((t) => town.act.seek(t), t)
await p.evaluate(() => town.act.seek(town.tape.end - 0.1)); await step(3); await check('after scrubbing')
await b.close()
