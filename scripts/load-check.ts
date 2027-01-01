// Where the time goes before the city is on screen, three loads. npx tsx scripts/load-check.ts <page.html>
import { createRequire } from "node:module"; import path from "node:path"; import { pathToFileURL } from "node:url";
import type { Playwright } from '../types/playwright.ts'
interface Profile {
  nodes: { id: number; callFrame: { functionName: string; lineNumber: number; columnNumber: number } }[]
  samples: number[]
  timeDeltas: number[]
}
const { chromium } = createRequire(import.meta.url)("../../oper8/node_modules/.pnpm/@playwright+test@1.65.2/node_modules/@playwright/test") as Playwright;
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (let k = 0; k < 3; k++) { const p = await b.newPage({ viewport: { width: 1440, height: 810 } }), c = await p.context().newCDPSession(p); await c.send("Profiler.enable"); await c.send("Profiler.setSamplingInterval", { interval: 500 }); await c.send("Profiler.start"); const t = Date.now();
  await p.goto(pathToFileURL(path.resolve(process.argv[2])).href, { waitUntil: "commit" }); await p.waitForFunction(() => window.ready, null, { timeout: 40000 }); const ms = Date.now() - t, { profile } = await c.send("Profiler.stop") as unknown as { profile: Profile };
  if (k === 1) { const self = new Map<string, number>(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, i) => { const n = by.get(id)!.callFrame, key = `${n.functionName || "(anon)"}:${n.lineNumber}:${n.columnNumber}`; self.set(key, (self.get(key) ?? 0) + dt[i]! / 1000) }); console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, v]) => `${v.toFixed(0).padStart(6)} ms  ${n}`).join("\n")) }
  console.log("ready", ms, "ms"); await p.close() } await b.close();
