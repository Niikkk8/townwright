// How sharp the picture is and how many frames a second, over the first 40 seconds of a visit; then the cost of a frame at each sharpness. npx tsx scripts/sharp-check.ts <page.html>
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1440, height: 810 } }); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto(pathToFileURL(path.resolve(process.argv[2])).href); await p.waitForFunction(() => window.ready); await p.evaluate(() => { window.N = 0; const f = () => { N++; requestAnimationFrame(f) }; f() });
for (let i = 0; i < 10; i++) { const a = await p.evaluate(() => [N, performance.now()]); await p.waitForTimeout(4000); console.log(await p.evaluate(([n, t]) => `${((performance.now()) / 1000).toFixed(0)}s  sharp ${resNow().toFixed(2)}  fps ${(((N - n) * 1000) / (performance.now() - t)).toFixed(0)}  drawing ${tookNow().toFixed(1)} ms`, a)) } await b.close();
