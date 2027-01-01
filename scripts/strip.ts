// Dev: contact sheet of a run. Args: page, out.png, seconds between frames, count, [code before]
import { execFileSync } from 'node:child_process'
import { open } from './browser.ts'
const [url, out, gap, n, code] = process.argv.slice(2), { b, p } = await open(url + '?manual', { w: 960, h: 540 }), f: string[] = []
if (code) await p.evaluate(code)
for (let i = 0; i < +n; i++) { await p.evaluate((g) => { for (let i = 0; i < g * 30; i++) town.frame(1 / 30, false); town.frame(1 / 30) }, +gap); f.push('-i', `shots/s${i}.png`); await p.screenshot({ path: `shots/s${i}.png` }) }
await b.close(); execFileSync('ffmpeg', ['-v', 'error', '-y', ...f, '-filter_complex', `${Array.from({ length: +n }, (_, i) => `[${i}]`).join('')}xstack=inputs=${n}:layout=${Array.from({ length: +n }, (_, i) => `${(i % 4) * 960}_${Math.floor(i / 4) * 540}`).join('|')},scale=2000:-1`, '-frames:v', '1', out])
