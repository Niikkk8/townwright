// 15 s clip from a recording, one step per frame, so it is smooth whatever the machine. Args: page, out.mp4, [w h]
import { spawn } from 'node:child_process'
import { open } from './browser.ts'
const [url, out, w = 1920, h = 1080] = process.argv.slice(2), FPS = 60, { b, p } = await open(url + '?manual', { w: +w, h: +h })
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
await p.addStyleTag({ content: '#open,#tapebar,#modes,#plate,#climb,#keys,#dot{display:none!important} #crew{zoom:1.5;top:22px;left:22px}' })
const step = (n: number) => p.evaluate((n) => { for (let i = 0; i < n; i++) town.frame(1 / 60) }, n)
const until = async (f: () => unknown, max = 120) => { for (let i = 0; i < max * 6; i++) { if (await p.evaluate(f)) return; await step(10) } throw new Error('never: ' + f) }
let frames = 0
const roll = async (s: number) => { for (let i = 0; i < s * FPS; i++) { await step(1); const j = await p.screenshot({ type: 'jpeg', quality: 96 }); frames++; if (!ff.stdin.write(j)) await new Promise((r) => ff.stdin.once('drain', r)) } }
await p.evaluate(() => { town.act.follow(); window.find = (f) => [...town.crew.list.values()].find((p) => p.job?.house.path.endsWith(f)) })
// 1. lines appearing on the wall
await p.evaluate(() => { const e = town.eye, f = e.follow.bind(e); e.follow = (dt: number) => { const v = f(dt); return v * 0.78 } })
await until(() => find('.ts')?.working && find('.ts').job.col > 8); await roll(4.2)
// 2. a subagent flies in and a new house rises as it paints
await until(() => find('moods.mjs')); await p.evaluate(() => town.act.follow(find('moods.mjs'))); await step(40)
await roll(1.7)
await p.evaluate(() => { const h = find('moods.mjs').job.house, e = town.eye; e.from = null; let t = 0; e.shot = e.follow; e.follow = (dt: number) => { t += dt; const k = Math.min(1, t / 6), d = 10.6 - 3.2 * k * k * (3 - 2 * k); e.look.position.set(h.x + h.dir * (3.4 - 2.2 * k), 1.9 + 1.3 * k, h.z + h.dir * d); e.gaze(e.look.position.clone().set(h.x - h.dir * 0.2, 2.6 + 1.1 * k, h.z)); return 50 } })
await until(() => find('moods.mjs')?.job.row >= 2); await roll(5.4)
// 3. the whole town, flags where the session changed something
await p.evaluate(() => { const e = town.eye; e.follow = e.shot; town.act.follow() }); await until(() => !town.tape.playing || town.tape.t > 26.5); await p.evaluate(() => { const e = town.eye; e.az = 0.15; e.tilt = 0.36; e.zoom = 0.74; e.set('map'); e.from = null }); await step(20)
await p.evaluate(() => { const e = town.eye, m = e.map.bind(e); e.map = (dt: number) => { e.az += dt * 0.1; e.zoom += dt * 0.03; return m(dt) } }); await roll(3.2)
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log(out, frames / FPS, 's'); await b.close()
