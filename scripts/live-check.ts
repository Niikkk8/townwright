// Opens a live town and photographs it while a real Claude Code session works. npx tsx scripts/live-check.ts <url> <outdir> [seconds]
import { createRequire } from "node:module";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [url, out, secs = 55] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let errors = 0;
p.on("pageerror", (e) => { errors++; console.log("ERR", e.message) }); p.on("console", (m) => m.type() === "error" && (errors++, console.log(m.text().slice(0, 300))));
await p.goto(url); await p.waitForFunction(() => window.ready, null, { timeout: 30000 }); const t0 = Date.now(); let last = "";
for (let i = 0; i < 12; i++) { await p.waitForTimeout(Math.max(0, (i * +secs * 1000) / 12 - (Date.now() - t0))); await p.screenshot({ path: `${out}/l${String(i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 80 });
  const s = await p.evaluate(() => [...agents.values()].map((a) => `${a.id.slice(0, 6)} ${a.state} ${a.f?.path ?? ""}`).join(" | ") + ` sites ${sites.size}`); if (s !== last) console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", (last = s)) }
console.log("errors", errors); await b.close();
