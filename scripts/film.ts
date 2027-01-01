// The 30 s launch film, from the recorded Stray session. It opens on code going in, shows the building site and the streets, and cuts instead of flying.
// npx tsx scripts/film.ts <exported page as a file: URL> out.mp4 [w h]
import { spawn } from 'node:child_process'
import { open } from './browser.ts'
import { NAME, LINE } from '../brand.ts'
const [url, out, w = 1920, h = 1080] = process.argv.slice(2), FPS = 60, { b, p } = await open(url + '?manual', { w: +w, h: +h })
await p.addStyleTag({ content: '#crew,#dock,#side,#head,.name.d2,.name.d3{display:none!important}#say{bottom:56px!important}#end{position:fixed;left:50%;top:7%;transform:translateX(-50%);padding:18px 34px;border-radius:14px;background:#1b2229f2;color:#fff;text-align:center;white-space:nowrap;font:400 30px "Familjen Grotesk",sans-serif;opacity:0}#end b{display:block;font-size:72px;line-height:1.1}' })
await p.evaluate(() => { document.body.classList.add('noside'); dispatchEvent(new Event('resize')) })
await p.evaluate(([name, line]) => { const e = document.createElement('div'); e.id = 'end'; const t = document.createElement('b'); t.textContent = name; e.append(t, line); document.body.append(e) }, [NAME, LINE])
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
let n = 0
const roll = async (s: number, each?: (t: number) => void) => { for (let i = 0; i < s * FPS; i++) { if (each) await p.evaluate(each, i / FPS); await p.evaluate(() => town.frame(1 / 60)); if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 95 }))) await new Promise((r) => ff.stdin.once('drain', r)); n++ } }
// run the session, undrawn, until an agent has a job on this file; then stand it at the wall and cut there
const cut = async (file: string) => {
  for (let i = 0; ; i++) {
    const there = await p.evaluate((f) => {
      const a = [...town.life.list.values()].find((a) => a.job?.b.path.endsWith(f) && !a.job.done)
      if (!a) return false
      for (const o of town.life.list.values()) o.hold = o === a ? 0 : 1 // the others wait for their own shot
      a.fly = null; a.p.copy(a.spot(a.p.clone())); a.at = a.last0; town.act.follow(a); town.eye.cut = true
      return true
    }, file)
    if (there) return
    if (i > 2000) throw new Error('nobody wrote ' + file)
    await p.evaluate(() => { for (let k = 0; k < 3; k++) town.frame(1 / 30, false) })
  }
}
const above = (zoom: number, az: number) => p.evaluate(([zoom, az]) => { town.act.map(); town.eye.zoom = zoom; town.eye.az = az; town.eye.cut = true }, [zoom, az])
const drift = () => { town.eye.zoom -= 0.0004; town.eye.az += 0.0005 }
// a camera of our own that glides from one [from, look at] to another, measured from a building's front left corner
const glide = async (file: string, s: number, a: number[], b: number[]) => {
  await p.evaluate(([file, s, a, b]) => {
    const h = [...town.town.houses.values()].find((h) => h.path.endsWith(file)), o = [h.lot.x, h.lot.y, h.lot.z]
    window.glide = (t) => {
      const k = Math.min(1, t / s), v = a.map((x, i) => x + (b[i]! - x) * k + o[i % 3]), e = town.eye
      town.act.free(); e.p.set(v[0], v[1], v[2]); e.pv.set(0, 0, 0); e.yaw = Math.atan2(v[0] - v[3], v[2] - v[5]); e.pitch = Math.atan2(v[4] - v[1], Math.hypot(v[3] - v[0], v[5] - v[2]))
    }
    window.glide(0)
  }, [file, s, a, b] as [string, number, number[], number[]])
  await roll(s, (t) => window.glide(t))
}
await p.evaluate(() => { town.tape.playing = true })
await cut('notes.ts'); await roll(5.5)
await above(0.5, -0.12); await roll(2.5, drift)
await cut('moods.mjs'); await roll(4.5)
await glide('moods.mjs', 4.5, [10.5, 6.5, 9.5, 2.2, 2.6, -1], [-3.5, 4.6, 8.5, 2.6, 2.4, -1])
await cut('server.ts'); await roll(4)
await glide('behaviour/notes.ts', 3, [-12, 8.5, 13.5, 2, 1.5, -2], [-4.5, 7, 12, 6, 1.5, -2])
await above(0.62, 0.3); await roll(1, drift); await p.evaluate(() => { town.time(1) }); await roll(2, drift); await p.evaluate(() => town.time(2)); await roll(3, (t) => { town.eye.zoom -= 0.0003; town.eye.az += 0.0005; document.getElementById('end')!.style.opacity = String(Math.min(1, Math.max(0, (t - 0.6) * 2))) })
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log(out, n / FPS, 's'); await b.close()
