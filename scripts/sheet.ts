// contact sheet of a replay: url, seconds, count, out, [w h]
import { open, run } from './browser.ts'; import { execFileSync } from 'node:child_process'; import { mkdirSync, rmSync } from 'node:fs'
const [url, secs, n, out, w = 960, h = 540, cols = 4, from = 0] = process.argv.slice(2), { b, p } = await open(url + '?manual&go=follow', { w: +w, h: +h })
rmSync('shots/tmp', { recursive: true, force: true }); mkdirSync('shots/tmp', { recursive: true }); if (+from) await run(p, +from)
for (let i = 0; i < +n; i++) { await run(p, +secs / +n); await p.screenshot({ path: `shots/tmp/${String(i).padStart(3, '0')}.png` }) }
await b.close(); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'shots/tmp/%03d.png', '-vf', `scale=${Math.floor(2400 / +cols)}:-1,tile=${cols}x${Math.ceil(+n / +cols)}:padding=4`, '-frames:v', '1', out])
