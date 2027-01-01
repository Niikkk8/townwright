// Import links, checked on a small made-up repo, then counted on the demo repos.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { links, route, spans } from '../model/links.ts'
import { frame, plan, wingsOf } from '../model/plan.ts'
import type { House, Row } from '../model/types.ts'
const town = (files: [path: string, text: string][]) => { const houses = new Map<string, House>(); for (const [path, text] of files) { const rows = text.split('\n').map((s) => ({ s }) as Row), b = { path, name: path.split('/').pop(), rows, wings: wingsOf(rows, path) } as unknown as House; frame(b); houses.set(path, b) } const P = plan([...houses.values()].map((b) => ({ path: b.path, b }))); for (const b of houses.values()) b.lot = P.lots.get(b.path)!; return { houses, P } }
const t = town([['packages/a/package.json', '{\n  "name": "@x/a"\n}'], ['packages/a/src/index.ts', 'export {}'], ['packages/b/main.ts', "import { q } from '@x/a'\nimport './side.js'\nimport fs from 'node:fs'\nimport nope from './missing'"], ['packages/b/side.ts', "const x = await import('../a/src/index')"], ['web/src/x.ts', 'export {}'], ['web/src/y.tsx', "import x from '@/x'"]])
assert.deepEqual(links(t.houses).map((l) => l.from + '>' + l.to).sort(), ['packages/a/src/index.ts>packages/b/main.ts', 'packages/a/src/index.ts>packages/b/side.ts', 'packages/b/side.ts>packages/b/main.ts', 'web/src/x.ts>web/src/y.tsx'])
for (const repo of ['demo/stray', 'demo/oper8']) { const files = execFileSync('git', ['-C', repo, 'ls-files'], { encoding: 'utf8' }).trim().split('\n').filter((p) => /\.(m?[jt]sx?|json|css)$/.test(p) && !/lock/.test(p)).map((p) => [p, readFileSync(repo + '/' + p, 'utf8')] as [string, string]), { houses, P } = town(files), l = links(houses), over = spans(P, l), r = l.map((x) => route(P, houses, over, x)).filter((x) => x !== null); for (const q of r) for (const v of q.p.flat()) assert.ok(Number.isFinite(v)); console.log(repo, l.length, 'links', over.size, 'footbridges', r.length, 'walks, longest', Math.round(Math.max(...r.map((q) => q.len!))) + ' m') }
