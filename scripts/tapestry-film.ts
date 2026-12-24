// The tapestry as a video, one frame at a time, with its sound. Args: repo out.mp4 [width height fps]
// Dev only, like the other scripts here: needs ffmpeg and PLAYWRIGHT (see browser.ts).
import { spawn, execFileSync } from 'node:child_process'
import { writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { tapestryPage } from '../server/tapestry.ts'

const [repo, out, w = 1920, h = 1080, fps = 30] = process.argv.slice(2)
if (!out) throw new Error('usage: node scripts/tapestry-film.mjs repo out.mp4 [width height fps]')
const dir = mkdtempSync(path.join(tmpdir(), 'tapestry-')), page = path.join(dir, 't.html'), wav = path.join(dir, 'a.wav'), silent = path.join(dir, 'v.mp4')
writeFileSync(page, tapestryPage(repo).html)
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test')
const b = await chromium.launch({ channel: 'chromium', headless: !process.env.HEADED, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: +w, height: +h } })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
await p.goto(pathToFileURL(page).href + '?manual')
await p.waitForFunction(() => window.tapestry, null, { timeout: 60000 })
const duration = await p.evaluate(() => tapestry.duration)
writeFileSync(wav, Buffer.from(await p.evaluate(async () => { const a = await tapestry.sound(); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s) }), 'base64'))
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', silent], { stdio: ['pipe', 'inherit', 'inherit'] })
const frames = Math.ceil((duration + 0.8) * fps)
for (let i = 0; i < frames; i++) {
  await p.evaluate(([t, dt]) => tapestry.frame(t, dt), [Math.min(duration, i / fps), 1 / fps])
  const jpg = await p.screenshot({ type: 'jpeg', quality: 95 })
  if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r))
}
ff.stdin.end()
await new Promise((r, no) => ff.on('close', (c) => (c ? no(new Error('ffmpeg ' + c)) : r())))
await b.close()
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, '-i', wav, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out])
rmSync(dir, { recursive: true, force: true })
console.log(out, (frames / fps).toFixed(1), 's')
