// What it looks like when Claude stops and needs an answer. npx tsx scripts/wait-shot.ts <page.html> <outdir> [look]
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out, look = "1"] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 500)));
await p.goto(pathToFileURL(path.resolve(page)).href + "#still"); await p.waitForFunction(() => window.ready, null, { timeout: 40000 });
await p.evaluate((i) => { stopTune(); world(i); const f = files.find((x) => x.name === "items.mjs") ?? files.find((x) => !x.plot)!; put({ type: "agent", id: "a1", kind: "main", state: "read", path: f.path }, false); setFollow(true); const go = (n: number) => { for (let k = 0; k < n; k++) frame(1 / 30) }; go(200); window.go_ = go }, +look);
await p.screenshot({ path: `${out}/n0.png` });
await p.evaluate(() => { put({ type: "agent", id: "a1", kind: "main", state: "wait", path: null }, false); go_(25) }); await p.screenshot({ path: `${out}/n1.png` });
await p.evaluate(() => go_(110)); await p.screenshot({ path: `${out}/n2.png` }); console.log("title", await p.title());
await p.evaluate(() => { put({ type: "agent", id: "a1", kind: "main", state: "think", path: null }, false); go_(60) }); await p.screenshot({ path: `${out}/n3.png` }); await b.close();
