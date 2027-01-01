// Dev only. PLAYWRIGHT=<path to a @playwright/test folder>. Uses the real GPU.
import { createRequire } from 'node:module'
import type { Page, PageOptions, Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test') as Playwright
export const open = async (url: string, { w = 1280, h = 720, free = false, ...ctx }: PageOptions & { w?: number; h?: number; free?: boolean } = {}) => {
  const b = await chromium.launch({ channel: 'chromium', headless: !process.env.HEADED, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(free ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] })
  const p = await b.newPage({ viewport: { width: w, height: h }, ...ctx })
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.stack!.slice(0, 900))); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 1500)))
  await p.goto(url); await p.waitForFunction(() => window.town && document.body.classList.contains('ready'), null, { timeout: 60000 })
  return { b, p }
}
// manual clock: run n seconds at 30 steps a second, then look
export const run = (p: Page, s: number) => p.evaluate((n: number) => { for (let i = 0; i < n * 30; i++) window.town.frame(1 / 30) }, s)
