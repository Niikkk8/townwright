// The page on a phone: opening, playing, menu open, a file open. npx tsx scripts/phone-shot.ts <page.html> <outdir>
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto(pathToFileURL(path.resolve(page)).href); await p.waitForFunction(() => window.ready, null, { timeout: 40000 });
await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/p0.png` }); await p.waitForFunction(() => !document.body.classList.contains("opening"), null, { timeout: 20000 }); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/p1.png` });
await p.waitForTimeout(8000); await p.screenshot({ path: `${out}/p2.png` }); await p.tap("#more_"); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/p3.png` });
await p.tap("#all"); await p.evaluate(() => go(files.find((f) => f.name === "items.mjs") ?? files[0])); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/p4.png` });
console.log("overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "small targets", await p.evaluate(() => [...document.querySelectorAll("button")].filter((q) => q.offsetWidth && (q.offsetWidth < 40 || q.offsetHeight < 40)).map((q) => q.id || q.textContent.slice(0, 20)))); await b.close();
