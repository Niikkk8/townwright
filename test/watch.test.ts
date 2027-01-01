// The same changes seen through each way of watching. Linux uses 'folders'; 'poll' is what is left when watching fails.
import './home.ts'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { serve } from '../server/index.ts'
import { opener, openPage } from '../server/open.ts'
import type { HowToWatch } from '../server/town.ts'
import type { EditMessage, LiveMessage } from '../types/protocol.ts'

const WIN = process.platform === 'win32', nap = (ms: number) => new Promise((r) => setTimeout(r, ms))
for (const how of ({ darwin: ['recursive', 'poll'], win32: ['recursive', 'poll', 'folders'] } as Partial<Record<NodeJS.Platform, HowToWatch[]>>)[process.platform] ?? (['folders', 'poll'] as HowToWatch[])) test(`changes on disk, ${how}`, async (t) => {
  const top = mkdtempSync(path.join(tmpdir(), 'town-watch-')), root = path.join(top, 'my repo'), at = (f: string) => path.join(root, f)
  const put = (f: string, s: string) => { mkdirSync(path.dirname(at(f)), { recursive: true }); writeFileSync(at(f), s) }
  mkdirSync(root); execFileSync('git', ['init', '-q', root])
  put('.gitignore', 'out/\n'); put('src/a.ts', 'a\n'); put('Upper.ts', 'u\n'); put('cafe\u0301.ts', 'c\n'); put('out/x.ts', 'x\n'); put('node_modules/m/i.js', 'm\n'); put('box/own.ts', 'b\n'); mkdirSync(at('empty/deep'), { recursive: true })
  execFileSync('git', ['init', '-q', at('other')]); put('other/o.ts', 'o\n')
  const s = await serve({ root, port: 0, watch: how }); let seen: LiveMessage[] = []; s.town.on('message', (m) => seen.push(m))
  t.after(async () => { await s.close(); rmSync(top, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
  const came = async (type: string, f: string) => { for (const end = Date.now() + 9000; Date.now() < end; await nap(25)) if (seen.some((m) => m.type === type && (m as EditMessage).path === f)) return; assert.fail(`${type} ${f} never came: ${JSON.stringify(seen)}`) }
  if (how === 'folders') assert.deepEqual([...(s.town.watcher as unknown as { all: Map<string, unknown> }).all.keys()].sort(), ['', 'box', 'empty', 'empty/deep', 'src']) // not out, node_modules, .git or the other repo

  put('src/a.ts', 'a2\n'); await came('edit', 'src/a.ts')
  put('empty/deep/n.ts', 'n\n'); await came('edit', 'empty/deep/n.ts')
  put('new/one/two/f.ts', 'f\n'); await came('edit', 'new/one/two/f.ts'); put('new/one/g.ts', 'g\n'); await came('edit', 'new/one/g.ts')
  put('src/.a.tmp', 'a3\n'); seen = []; renameSync(at('src/.a.tmp'), at('src/a.ts')); await came('edit', 'src/a.ts') // how many editors save
  rmSync(at('src/a.ts')); await came('gone', 'src/a.ts')
  rmSync(at('new'), { recursive: true, maxRetries: 5, retryDelay: 100 }); await came('gone', 'new/one/two/f.ts')
  put('new/one/two/f.ts', 'again\n'); seen = []; put('new/one/two/h.ts', 'h\n'); await came('edit', 'new/one/two/h.ts')

  // an accent in two spellings is one building, under one name
  const cafe = [...s.town.files.keys()].filter((f) => f.normalize('NFC') === 'caf\u00e9.ts'); assert.equal(cafe.length, 1); put('cafe\u0301.ts', 'c2\n'); await came('edit', cafe[0]!)
  // only the case of the name changes
  renameSync(at('Upper.ts'), at('upper.ts')); await came('gone', 'Upper.ts'); await came('edit', 'upper.ts'); assert.ok(!s.town.files.has('Upper.ts'))
  // a moved folder. Windows will not move one that holds a watched folder, so there only the other two ways are tried
  if (!WIN || how !== 'folders') { seen = []; renameSync(at('box'), at('crate')); await came('edit', 'crate/own.ts'); await came('gone', 'box/own.ts'); put('crate/own.ts', 'b2\n'); await nap(100); seen = []; put('crate/late.ts', 'l\n'); await came('edit', 'crate/late.ts'); assert.ok(![...s.town.files.keys()].some((f) => f.startsWith('box/'))) }

  put('out/x.ts', 'x2\n'); put('node_modules/m/i.js', 'm2\n'); await nap(how === 'poll' ? 2600 : 900)
  assert.ok(![...s.town.files.keys(), ...seen.map((m) => (m as EditMessage).path)].some((f) => /^(out|node_modules|other)\//.test(f)))
  put('.gitignore', '# nothing\n'); await came('edit', '.gitignore'); await nap(500); put('out/y.ts', 'y\n'); await came('edit', 'out/y.ts')
})
test('no watches left: says so and goes on by looking', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'town-full-')), said: string[] = []; execFileSync('git', ['init', '-q', root]); writeFileSync(path.join(root, 'a.ts'), 'a\n')
  const s = await serve({ root, port: 0, watch: 'folders', log: (m) => said.push(m) }); t.after(async () => { await s.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
  for (let i = 0; i < 2; i++) (s.town.watcher as unknown as { fail(e: Error): void } | undefined)?.fail(Object.assign(new Error('x'), { code: 'ENOSPC' }))
  assert.equal(said.length, 1); assert.match(said[0]!, /max_user_watches/)
  const edit = new Promise<EditMessage>((r) => s.town.on('message', (m) => m.type === 'edit' && r(m))); writeFileSync(path.join(root, 'a.ts'), 'b\n'); assert.equal((await edit).path, 'a.ts')
})
test('opening the page', async () => {
  assert.deepEqual((['win32', 'darwin', 'linux'] as const).map((p) => opener('u', p)[0]), ['cmd', 'open', 'xdg-open'])
  const old = process.env.PATH; process.env.PATH = '' // nothing there to open it with
  try { await new Promise<void>((ok) => openPage('http://127.0.0.1:1/', ok, 'linux')) } finally { process.env.PATH = old }
})
