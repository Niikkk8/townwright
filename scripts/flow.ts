// The first forty seconds as a contact sheet, in real time, with nobody touching anything. npx tsx scripts/flow.ts <page.html> <outdir> [start when the recording reaches this second]
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out, from = 0] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto(pathToFileURL(path.resolve(page)).href); await p.waitForFunction(() => window.ready, null, { timeout: 40000 }); await p.waitForFunction(() => !document.body.classList.contains("opening"));
if (+from) await p.waitForFunction((n) => tape.t >= n, +from, { timeout: 45000 });
const t0 = Date.now(); for (let i = 0; i < 12; i++) { await p.waitForTimeout(Math.max(0, i * 2800 - (Date.now() - t0))); await p.screenshot({ path: `${out}/f${String(i).padStart(2, "0")}.jpg`, quality: 80, type: "jpeg" }) }
console.log("tape", await p.evaluate(() => `${tape.t.toFixed(0)} of ${tape.end.toFixed(0)}`)); await b.close();
