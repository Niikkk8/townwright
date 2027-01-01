// Photographs the code on the scaffold for each edit of a recording. npx tsx scripts/wall-shot.ts page.html outdir [look] [tag]
import { createRequire } from 'node:module'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
const [, , page, out, look = '1', tag = 'w'] = process.argv, b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); let e = 0; setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1) }, 55000)
p.on('pageerror', (x) => e++ < 4 && console.log('ERR', x.message, String(x.stack).slice(0, 400))); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && e++ < 4 && console.log(m.text().slice(0, 1500)))
await p.goto('file:///' + page); await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 25000 }), new Promise((_, no) => p.once('pageerror', no))]).catch(async (x) => { console.log('did not start:', x.message); await b.close(); process.exit(1) })
await p.evaluate((i) => { stopTune(); world(i) }, +look)
// goes straight to each edit instead of playing the whole session
const edits = await p.evaluate(() => tape.events.filter((e) => e.m.type === 'edit').map((e) => e.at))
for (const [i, at] of edits.slice(0, 5).entries()) {
  const on = await p.evaluate((at) => { seekTo(0); seekTo((at - 0.05) / tape.end); setFollow(true); tape.playing = true; const go = (ok: () => boolean) => { let k = 0; while (k++ < 400 && !ok()) frame(1 / 30) }, st = () => [...sites.values()].find((s) => s.v && !s.done); go(() => st()?.t! > 3.6); const s = st(); return s ? `${s.f.name} ${s.kind} wall ${!!s.v!.wall} open ${s.v!.open.length} rows ${s.code!.rows.length} hidden score ${wallView(s).s.toFixed(1)}` : 'no site' }, at)
  await p.screenshot({ path: `${out}/${tag}${i}.png` }); console.log(i, on)
}
await b.close(); console.log('errors', e); process.exit(e ? 1 : 0)
