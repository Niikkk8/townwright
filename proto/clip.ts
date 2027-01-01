import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import type { WebGLInfo } from 'three'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
const dir = process.argv[2], names: Record<string, string> = { a: 'a-white-model', b: 'b-night-hall', c: 'c-ground' }
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
const b = await chromium.launch({ channel: 'chromium', args })
for (const k of (process.argv[3] ?? 'abc')) { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => console.log(k, e.message)); await p.goto(`file:///${dir}/${k}.html?manual`); await p.waitForSelector('body.ready'); await p.addStyleTag({ content: 'p{display:none}' })
  const L = await p.evaluate(() => LOOP), ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '30', '-i', '-', '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${dir}/${names[k]}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let i = 0; i < Math.floor(L * 30) - 1; i++) { await p.evaluate((t) => at(t), i / 30); if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 95 }))) await new Promise((r) => ff.stdin.once('drain', r)) }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r))
  await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(600); for (const [n, t, s] of [['still', 7, null], ['wide', 7, 'wide']]) { await p.evaluate(([t, s]) => { at(t, s); at(t, s) }, [t, s] as [number, string | null]); await p.screenshot({ path: `${dir}/${names[k]}-${n}.png` }) } await p.close() }
await b.close()
const h = await chromium.launch({ channel: 'chromium', headless: false, args })
for (const k of (process.argv[3] ?? 'abc')) { const p = await h.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto(`file:///${dir}/${k}.html`); await p.waitForSelector('body.ready'); await p.waitForTimeout(1500)
  const f = await p.evaluate(() => new Promise((ok) => { const d: number[] = []; let l = performance.now(); const s = l; requestAnimationFrame(function g(t) { d.push(t - l); l = t; t - s < 9000 ? requestAnimationFrame(g) : ok({ fps: +(d.length / 9).toFixed(1), p95: +d.sort((a, b) => a - b)[Math.floor(d.length * 0.95)]!.toFixed(1), calls: (info as unknown as WebGLInfo).render.calls, tris: (info as unknown as WebGLInfo).render.triangles }) }) }))
  await p.keyboard.down('w'); await p.mouse.move(900, 500); await p.mouse.down(); await p.mouse.move(1000, 480, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(700); await p.keyboard.up('w'); await p.screenshot({ path: `shots/walk-${k}.png` }); console.log(k, JSON.stringify(f)); await p.close() }
await h.close()
