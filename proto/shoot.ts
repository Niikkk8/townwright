import { createRequire } from 'node:module'
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)('../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
const [dir, which, ...times] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const k of which) { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log(k, e.stack!.slice(0, 500))); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(k, m.text().slice(0, 900)))
  await p.goto('file:///' + dir + '/' + k + '.html?manual'); await p.waitForSelector('body.ready', { timeout: 40000 }); await p.addStyleTag({ content: 'p{display:none}' })
  for (const s of times) { const [t, shot] = s.split(':'); await p.evaluate(([t, s]) => { at(t, s); at(t, s) }, [+t!, shot] as [number, string | undefined]); await p.screenshot({ path: `shots/p-${k}-${shot ?? 'home'}-${t}.png` }) } await p.close() }
await b.close()
