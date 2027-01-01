// The change list and the before/after view, after a whole recording. npx tsx scripts/changes-shot.ts <page.html> <outdir>
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1440, height: 810 } });
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 400)));
await p.goto(pathToFileURL(path.resolve(page)).href + "#still"); await p.waitForFunction(() => window.ready, null, { timeout: 40000 }); const at = () => p.evaluate(() => `${$("title").textContent} | ${$("count").textContent} | ${$("next").textContent} | scroll ${$("scroll").scrollTop | 0}`);
console.log("before: button hidden", !(await p.isVisible("#changes_"))); await p.evaluate(() => { seekTo(0.999); tape.playing = false }); await p.waitForTimeout(600); console.log("count", await p.textContent("#many")); await p.click("#changes_"); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/h0.png` }); console.log((await p.innerText("#changed")).replace(/\n+/g, " / "));
await p.locator("#changed button", { hasText: "server.ts" }).click(); await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/h1.png` }); console.log(await at());
for (let i = 0; i < 9; i++) { await p.keyboard.press("n"); await p.waitForTimeout(i ? 150 : 900); if (!i) await p.screenshot({ path: `${out}/h2.png` }); console.log("N:", await at()) }
await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/h3.png` }); await p.evaluate(() => seekTo(0)); await p.waitForTimeout(500); console.log("rewound: button hidden", !(await p.isVisible("#changes_"))); await b.close();
