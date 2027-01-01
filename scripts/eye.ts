// What a stranger sees: npx tsx scripts/eye.ts <page.html> <outdir>. No keys, no help, real time, then the first things they would click.
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const [page, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
const t0 = Date.now();
await p.goto(pathToFileURL(path.resolve(page)).href);
const shot = async (n: string) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + "s"); };
await p.waitForTimeout(700); await shot("a1");
await p.waitForTimeout(2500); await shot("a2");
await p.waitForTimeout(6000); await shot("a3");
await p.waitForTimeout(8000); await shot("a4");
await p.mouse.click(720, 480); await p.waitForTimeout(2500); await shot("a5");
await p.keyboard.press("Escape"); await p.mouse.move(700, 450);
for (let i = 0; i < 8; i++) await p.mouse.wheel(0, -300);
await p.waitForTimeout(2000); await shot("a6");
console.log("errors", errors.length, errors.slice(0, 3));
await b.close();
