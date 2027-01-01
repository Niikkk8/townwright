// Films one edit of a recording, frame by frame, with no buttons on screen. npx tsx scripts/wall-film.ts page.html out.mp4 look edit from seconds
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
const [, , page, out, look, edit, from, secs] = process.argv, FPS = 30, b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
p.on('pageerror', (x) => { console.log('ERR', x.message); process.exit(1) })
await p.goto('file:///' + page); await p.waitForFunction(() => window.ready, null, { timeout: 40000 }); await p.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}' })
await p.evaluate(([look, edit, from]) => { stopTune(); forceRes(1); world(look); const at = tape.events.filter((e) => e.m.type === 'edit')[edit].at; seekTo((at - 0.05) / tape.end); setFollow(true); tape.playing = true; const st = () => [...sites.values()].find((s) => s.v && !s.done); for (let i = 0; i < 400 && !(st()?.t! >= from!); i++) frame(1 / 30) }, [+look, +edit, +from])
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] })
for (let i = 0; i < +secs * FPS; i++) { await p.evaluate(() => frame(1 / 30)); if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 94 }))) await new Promise((r) => ff.stdin.once('drain', r)) }
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await b.close(); console.log('wrote', out)
