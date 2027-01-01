// Dev: frame rate of the replay in a visible window. HEADED=1. Args: page w h
import { open } from './browser.ts'
const [url, w = 1920, h = 1080] = process.argv.slice(2), { b, p } = await open(url, { w: +w, h: +h })
const m = (s: number) => p.evaluate((s) => new Promise((ok) => { const d: number[] = []; let l = performance.now(), c = 0; const a = l; requestAnimationFrame(function g(t) { d.push(t - l); l = t; if (t - a < s * 1000) return requestAnimationFrame(g); const o = [...d].sort((x, y) => x - y); ok({ fps: +(d.length / s).toFixed(1), p95: +o[Math.floor(o.length * 0.95)]!.toFixed(1), max: Math.round(o.at(-1)!), over33: d.filter((x) => x > 34).length, ratio: town.ratio, calls: town.renderer.info.render.calls, tris: town.renderer.info.render.triangles }) }) }), s)
await p.waitForTimeout(2500); console.log('map   ', JSON.stringify(await m(6))); await p.click('[data-do=follow]'); console.log('follow', JSON.stringify(await m(45)))
await p.keyboard.down('w'); console.log('fly   ', JSON.stringify(await m(5))); await p.keyboard.up('w'); await b.close()
