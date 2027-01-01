// The picture in the README. npx tsx scripts/gif.ts [recording] -> docs/town.gif and docs/town.png
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { exportPage } from '../server/export.ts'
import { open } from './browser.ts'
const page = path.resolve('shots/gif.html'), F = 'shots/gif', FPS = 10; rmSync(F, { recursive: true, force: true }); mkdirSync(F, { recursive: true }); mkdirSync('docs', { recursive: true }); exportPage(process.argv[2] ?? 'recordings/demo.jsonl', page)
const { b, p } = await open(pathToFileURL(page) + '?manual', { w: 1120, h: 640 }); let n = 0
await p.addStyleTag({ content: '#dock,#keys,#play,#bar,.dock{display:none!important}' })
const roll = async (s: number, speed = 1) => { for (let i = 0; i < s * FPS; i++) { await p.evaluate((d) => { town.frame(d / 2, false); town.frame(d / 2) }, speed / FPS); await p.screenshot({ path: `${F}/${String(n++).padStart(4, '0')}.png` }) } }
const side = (on: boolean) => p.evaluate((on) => { for (const i of ['side', 'crew']) document.getElementById(i)!.style.visibility = on ? '' : 'hidden' }, on)
const skip = (s: number) => p.evaluate((s) => { for (let i = 0; i < s * 30; i++) town.frame(1 / 30, false) }, s)
// wait until the camera stands in front of a building that is going up
const next = () => p.evaluate(() => { window.had ??= new Set(); for (let i = 0; i < 9000; i++) { const w = town.eye.who, j = w?.job; if (j && j.m.created && !had.has(j.b.path) && j.i + j.k > 1 && town.eye.p.distanceTo(w.p) < 14) { had.add(j.b.path); return j.b.path } town.frame(1 / 30, false) } return null })
await skip(2); await roll(1.1); await p.evaluate(() => town.act.follow()); await side(false)
for (let i = 0; i < 2; i++) { console.log(await next()); await roll(2.7, 1.5) }
await side(true); await p.evaluate(() => { town.act.map(); town.time(1) }); await roll(2, 1.6); await p.evaluate(() => town.time(2)); await roll(2, 1.5); await b.close()
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${F}/%04d.png`, ...a])
ff('-vf', 'scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', 'docs/town.gif'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${F}/0008.png`, 'docs/town.png']); console.log(n, 'frames')
