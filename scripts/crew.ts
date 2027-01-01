// Plays the recorded session in a real browser and photographs it. npx tsx scripts/crew.ts page.html outdir [look] [seconds]
import { createRequire } from 'node:module'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
const [, , page, out, look = '1', secs = '40', from = '0', tag = 'k'] = process.argv, b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); let e = 0
p.on('pageerror', (x) => e++ < 4 && console.log('ERR', x.message, String(x.stack).slice(0, 400))); p.on('console', (m) => m.type() === 'error' && e++ < 4 && console.log(m.text().slice(0, 1500)))
await p.goto(/^http/.test(page) ? page : 'file:///' + page); await p.waitForFunction(() => window.ready, null, { timeout: 15000 }); await p.evaluate((i) => world(i), +look); await p.waitForTimeout(600); if (+from) await p.evaluate((t) => seekTo(t / tape.end), +from); await p.click('#play'); const n = 9
for (let i = 0; i < n; i++) { await p.waitForTimeout((+secs * 1000) / n); await p.screenshot({ path: `${out}/${tag}${i}.png` }); console.log(i, await p.evaluate(() => `${tape.t.toFixed(1)}/${tape.end.toFixed(1)} sites ${[...sites.values()].map((s) => `${s.f.name} ${s.kind} ${s.t.toFixed(1)}/${s.T.toFixed(1)}`)} | ${[...agents.values()].map((a) => a.state + (a.trip ? '>' : ':') + a.f?.name)}`)) }
await b.close()
