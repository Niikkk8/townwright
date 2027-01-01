// One still per view, quickly: npx tsx scripts/still.ts <page.html> <out.png> [look] [walk]. Used while tuning light.
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out, look = "1", walk] = process.argv.slice(2), b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 600)));
await p.goto(pathToFileURL(path.resolve(page)).href); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
await p.evaluate(([i, w]) => { stopTune?.(); world(i); if (w) steer.place(W().street); for (let k = 0; k < 12; k++) frame(1 / 30) }, [+look, walk] as [number, string | undefined]);
await p.screenshot({ path: out }); await b.close();
