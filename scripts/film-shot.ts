// Films one shot of the real page, frame by frame, on a clock this script owns: the page never sees real time, so the same command gives the same film.
//   npx tsx scripts/film-shot.ts <page.html> <shot> <out.mp4> [--tall] [--fps 30] [--size 1] [--look 1] [--from 0] [--to 99] [--every 1]
// Preview: --size 0.5 --every 3 gives a third of the frames at half size, played at the right speed.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { SHOTS, type Film, type Shot } from './film-shots.ts'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
/** The film object with what this script keeps on it. The page's clock only moves when it says so. */
interface Recorder extends Film {
  T: number
  n: number
  each?: NonNullable<Shot['frame']> | ((t: number, dt: number) => number | void)
  signs: (NonNullable<Shot['signs']>[number] & { d: HTMLElement })[]
}
const args = process.argv.slice(2), opt = <T>(n: string, d: T): string | T => { const i = args.indexOf('--' + n); return i < 0 ? d : args.splice(i, 2)[1]! }, flag = (n: string) => { const i = args.indexOf('--' + n); return i < 0 ? false : (args.splice(i, 1), true) }
const tall = flag('tall'), FPS = +opt('fps', 30), size = +opt('size', 1), look = opt('look', null), from = +opt('from', 0), to = +opt('to', 1e9), every = +opt('every', 1), [page, name, out] = args as [page: string, name: string, out: string], shot = SHOTS[name]
if (!shot || !out) { console.log('shots:', Object.keys(SHOTS).join(', ')); process.exit(1) }
const began = Date.now(), b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
// the page is laid out at 1280 wide (720 for a phone shape) and drawn larger, so signs are readable on a phone
const p = await b.newPage({ viewport: tall ? { width: 720, height: 1280 } : { width: 1280, height: 720 }, deviceScaleFactor: 1.5 * size }); let errors = 0
p.on('pageerror', (x) => { errors++; console.log('ERR', x.message) }); p.on('console', (m) => { if (m.type() === 'log') console.log(m.text()); if (m.type() === 'error' && errors++ < 3) console.log(m.text().slice(0, 500)) })
await p.addInitScript((tall) => {
  let t = 1000, q: [id: number, f: FrameRequestCallback][] = [], id = 0; const seen = new Map<Animation, number>()
  performance.now = () => t; window.requestAnimationFrame = (f) => { q.push([++id, f]); return id }; window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i) }
  window.film = { tall, T: 0, n: 0, tick(this: Recorder, ms) { t += ms; this.T += ms / 1000; const l = q; q = []; window.forceRes?.(1); for (const [, f] of l) f(t); for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.set(a, t); a.pause() } a.currentTime = t - seen.get(a)! } } } as Recorder as Film
}, tall)
await p.goto('file:///' + page.replace(/\\/g, '/') + (shot.still ? '#still' : '')); await p.waitForFunction(() => window.ready, null, { timeout: 40000, polling: 100 })
await p.addStyleTag({ content: `#bar,#hint,#note,#legs,#tip,#hello,#top{display:none!important} .sign_{position:fixed;z-index:9;left:${tall ? 40 : 56}px;${tall ? 'bottom:250px;right:40px' : 'bottom:52px'};pointer-events:none} .sign_ b{display:inline-block;font-size:${tall ? 46 : 44}px;line-height:1.16;font-weight:600;padding:14px 28px 8px;border-width:4px;outline-width:6px;border-radius:9px} ${tall ? '#hello{left:40px!important;right:40px!important;bottom:auto!important;top:150px}' : ''}` })
if ((look ?? shot.look) != null) await p.evaluate((i) => world(i), +(look ?? shot.look)!)
if (shot.setup) await p.evaluate(shot.setup)
// words, in the enamel the app itself uses
const signs = (shot.signs ?? []).map((s) => ({ ...s })), secs = Math.min(to, shot.secs), total = Math.round(secs * FPS)
await p.evaluate((signs) => { (window.film as Recorder).signs = signs.map((s) => { const d = document.createElement('div'); d.className = 'sign_'; d.innerHTML = '<b class="enamel"></b>'; (d.firstChild as HTMLElement).innerHTML = s.text; d.style.opacity = String(0); document.body.append(d); return { ...s, d } }) }, signs)
if (shot.frame) await p.evaluate(`window.film.each = ${shot.frame.toString()}`)
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS / every), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', every > 1 ? '23' : '16', '-preset', every > 1 ? 'veryfast' : 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
let kept = 0
for (let i = 0; i < total; i++) {
  for (const k of shot.keys ?? []) { if (Math.round(k.at * FPS) === i) await p.keyboard[k.up ? 'up' : 'down'](k.key) }
  await p.evaluate(({ ms, t }) => { const F = window.film as Recorder, n = F.each?.(t, ms / 1000) ?? 1; for (let k = 0; k < n; k++) F.tick(ms); for (const s of F.signs) { const a = Math.min(1, Math.max(0, (t - s.from) / 0.25)), b = Math.min(1, Math.max(0, (s.to - t) / 0.2)), e = 1 - (1 - a) ** 3; s.d.style.opacity = String(Math.min(e, b)); s.d.style.transform = `translateY(${(1 - e) * 22}px)` } }, { ms: 1000 / FPS, t: i / FPS })
  if (i / FPS < from || i % every) continue
  kept++; if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: every > 1 ? 85 : 95 }))) await new Promise((r) => ff.stdin.once('drain', r))
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await b.close(); console.log(`${name}${tall ? ' tall' : ''}: ${kept} frames, ${((Date.now() - began) / 1000).toFixed(0)} s, errors ${errors}`); process.exit(errors ? 1 : 0)
