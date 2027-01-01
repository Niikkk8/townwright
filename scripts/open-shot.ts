// The opening, frame by frame and in real time: npx tsx scripts/open-shot.ts <page.html> <outdir>. Prints frame times, then takes stills at fixed moments.
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
let errors = 0; p.on("pageerror", (e) => { errors++; console.log("ERR", e.message) }); p.on("console", (m) => { if (m.type() === "error") { errors++; console.log(m.text().slice(0, 700)) } });
await p.goto(pathToFileURL(path.resolve(page)).href); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
const gaps = await p.evaluate(() => new Promise<number[]>((ok) => { const l: number[] = []; let a = performance.now(); const f = (t: number) => { l.push(t - a); a = t; document.body.classList.contains("opening") ? requestAnimationFrame(f) : ok(l.length > 9 ? l.slice(2) : [0]) }; requestAnimationFrame(f) }));
gaps.sort((a, b) => a - b); console.log("opening frames", gaps.length, "typical ms", gaps[gaps.length >> 1]!.toFixed(1), "worst 5%", gaps[Math.floor(gaps.length * 0.95)]!.toFixed(1), "worst", gaps.at(-1)!.toFixed(0));
await p.waitForTimeout(400); await p.screenshot({ path: `${out}/o9.png` });
await p.waitForTimeout(9000); await p.screenshot({ path: `${out}/o10.png` }); await p.waitForTimeout(5000); await p.screenshot({ path: `${out}/o11.png` }); console.log("later:", await p.evaluate(() => `${tape.playing ? "playing" : "still"} at ${tape.t.toFixed(1)}`));
await p.reload(); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
for (const [i, at] of [900, 1900, 3000, 4300].entries()) { await p.waitForTimeout(i ? at - [900, 1900, 3000, 4300][i - 1] - 250 : at - 250); await p.screenshot({ path: `${out}/o${i}.png` }) }
console.log("errors", errors); await b.close();
