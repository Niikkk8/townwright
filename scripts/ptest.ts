// Layout checks: nesting, order, no overlaps, and that a new file moves nothing.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { frame, hash, memo, plan, recall, wingsOf } from '../model/plan.ts'
import type { Frame, Row, TownPlan } from '../model/types.ts'
type Area = { x: number; z: number; w: number; d: number }
const mk = (path: string, n: number) => { const rows = Array.from({ length: n }, (_, i) => ({ s: i % 24 === 23 ? '' : i % 24 ? '  '.repeat(1 + (i % 3)) + 'x'.repeat(20 + (hash(path + i) * 60 | 0)) : 'function a() {' }) as Row), b = { rows, wings: wingsOf(rows, path) } as unknown as Frame; frame(b); return { path, b } }
const E = 1e-6, dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''), apart = (a: Area, b: Area) => a.x + a.w <= b.x + E || b.x + b.w <= a.x + E || a.z - a.d >= b.z - E || b.z - b.d >= a.z - E
const check = (P: TownPlan, files: { path: string; b: Frame }[]) => {
  for (const n of P.nodes) { const u = n.up; if (u && u !== P.root) { assert.ok(n.y === u.y + 2, 'one step per level'); assert.ok(n.x >= u.x && n.x + n.w <= u.x + u.w + E && n.z <= u.z && n.z - n.d >= u.z - u.d - E, n.dir + ' leaves ' + u.dir) }
    if (u === P.root) assert.ok(apart(n, P.root), n.dir + ' touches the root island'); for (const a of n.kids) for (const b of n.kids) if (a !== b) assert.ok(apart(a, b), `${a.dir} over ${b.dir}`) }
  for (const f of files) { const l = P.lots.get(f.path)!; assert.equal(l.dir, dirOf(f.path)); const n = P.all.get(l.dir)!, s = { x: l.x, z: l.z, w: f.b.w, d: f.b.d }; assert.ok(l.x >= n.x && l.x + f.b.w <= n.x + n.w + 1.3 && l.z <= n.z && l.z - f.b.d >= n.z - n.d - 3, f.path + ' outside its folder'); for (const k of n.kids) if (n !== P.root) assert.ok(apart(s, k), f.path + ' stands on ' + k.dir) }
}
for (const repo of ['demo/stray', 'demo/oper8']) {
  const paths = execFileSync('git', ['-C', repo, 'ls-files'], { encoding: 'utf8' }).trim().split('\n').filter((p) => !p.startsWith('"')), files = paths.map((p) => mk(p, 5 + (hash(p) * 400 | 0))); const t = performance.now(), P = plan(files), ms = performance.now() - t; check(P, files)
  let area = 0; for (const f of files) area += f.b.w * (f.b.d + 7); console.log(repo, files.length, 'files', P.nodes.length, 'folders, deepest', Math.max(...P.nodes.map((n) => n.depth)), Math.round(P.w) + 'x' + Math.round(P.d), 'filled', (area / P.w / P.d * 100 | 0) + '%', ms.toFixed(0), 'ms', P.root.kids.map((k) => k.name + ':' + k.sum).join(' '))
  const R = plan([...files].reverse()); for (const f of files) assert.deepEqual(R.lots.get(f.path), P.lots.get(f.path))
  const nu = mk(paths.find((p) => p.includes('/'))!.replace(/[^/]+$/, 'aaa-new.ts'), 90), more = [...files.slice(3), nu], Q = recall(memo(P), more)!; assert.ok(Q); check(Q, more); for (const f of files.slice(3)) assert.deepEqual([Q.lots.get(f.path)!.x, Q.lots.get(f.path)!.z], [P.lots.get(f.path)!.x, P.lots.get(f.path)!.z])
}
const deep = [mk('src/main/java/com/a/A.java', 30), mk('src/main/java/com/b/B.java', 30), mk('README.md', 10)], D = plan(deep); check(D, deep); assert.equal(D.root.kids[0]!.name, 'src/main/java/com'); check(plan([]), []); console.log('ok')
