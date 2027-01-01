import './home.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { folders } from '../stage/folders.ts'
import { Town } from '../server/town.ts'
import type { HookPayload } from '../types/hooks.ts'
import type { LiveMessage, Tape } from '../types/protocol.ts'
import { hookSettings } from '../server/hooks.ts'
import { exportPage } from '../server/export.ts'

const many = (dir: string, n: number) => Array.from({ length: n }, (_, i) => `${dir}/f${i}.ts`)
test('folders: one that holds most of the repo is cut into the folders inside it', () => {
  const at = folders([...many('packages/a/src', 40), ...many('packages/b', 20), 'packages/x.json', 'README.md', ...many('docs', 4)])
  assert.equal(at.get('packages/b/f1.ts'), 'packages/b'); assert.ok(at.get('packages/a/src/f1.ts')!.startsWith('packages/a'))
  assert.equal(at.get('packages/x.json'), 'packages'); assert.equal(at.get('README.md'), ''); assert.equal(at.get('docs/f1.ts'), 'docs')
})
test('folders: a small repo is left alone, a flat folder cannot be cut, and a cut stays', () => {
  assert.equal(folders(many('src/a', 12)).get('src/a/f1.ts'), 'src')
  assert.equal(folders(many('src', 400)).get('src/f1.ts'), 'src')
  const cut = new Set<string>(); folders([...many('src/a', 30), ...many('src/b', 30)], cut)
  assert.equal(folders([...many('src/a', 4), ...many('src/b', 4)], cut).get('src/a/f1.ts'), 'src/a')
})

const root = mkdtempSync(path.join(os.tmpdir(), 'town-ask-')); execFileSync('git', ['init', '-q', root]); mkdirSync(path.join(root, 'src')); writeFileSync(path.join(root, 'src/a.ts'), 'one\n')
test.after(() => rmSync(root, { recursive: true, force: true }))
const ev = (hook_event_name: string, tool_name?: string, extra = {}): HookPayload => ({ session_id: 'aaaaaaaa-1', cwd: root, hook_event_name, tool_name, tool_use_id: 't1', tool_input: { command: 'CANARY' } as HookPayload['tool_input'], ...extra })
const state = (t: Town) => t.agents.get('aaaaaaaa')?.state
test('a question to you shows as waiting, and an answer ends it', () => {
  const t = new Town(root).scan(), said: LiveMessage[] = []; t.on('message', (m) => said.push(m))
  t.hook(ev('SessionStart')); t.hook(ev('PreToolUse', 'Bash')); t.hook(ev('PermissionRequest', 'Bash')); assert.equal(state(t), 'wait')
  t.hook(ev('Notification', undefined, { notification_type: 'permission_prompt', message: 'CANARY' })); assert.equal(state(t), 'wait')
  t.hook(ev('PostToolUse', 'Bash')); assert.equal(state(t), 'think')
  t.hook(ev('PermissionRequest', 'Bash')); t.hook(ev('PreToolUse', 'Read', { tool_input: { file_path: path.join(root, 'src/a.ts') } })); assert.equal(state(t), 'read')
  t.hook(ev('PermissionRequest', 'Bash')); t.hook(ev('Stop')); assert.equal(state(t), 'done')
  assert.ok(!JSON.stringify(said).includes('CANARY')); t.close()
})
test('the question can arrive before the call it is about', () => {
  const t = new Town(root).scan()
  t.hook(ev('SessionStart')); t.hook(ev('PermissionRequest', 'Bash')); t.hook(ev('PreToolUse', 'Bash')); assert.equal(state(t), 'wait'); t.close()
})
test('hooks never make Claude wait for us', () => { for (const g of Object.values(hookSettings(1).hooks).flat()) for (const h of g.hooks) assert.equal(h.async, true) })
test('the demo ships, plays the session, and cannot call out', () => {
  const out = path.join(root, 'demo.html'), r = exportPage(fileURLToPath(new URL('../assets/demo.jsonl.gz', import.meta.url)), out), html = readFileSync(out, 'utf8')
  assert.ok(r.files > 100 && r.events > 40); assert.ok(html.includes("default-src 'none'"))
  const { events } = JSON.parse(gunzipSync(Buffer.from(/id="tape">([^<]*)</.exec(html)![1]!, 'base64')).toString()) as Tape
  assert.ok(events.some((e) => e.type === 'edit' && e.by!.includes('/')), 'a helper writes something')
})
test('the main page is the city, its photographs load, and only the live stream names your folder', async () => {
  const { serve } = await import('../server/index.ts'), s = await serve({ root, port: 0, log: () => {} }), at = new URL(s.url).origin
  const get = async (u: string): Promise<[status: number, type: string | null, r: Response]> => { const r = await fetch(at + u); return [r.status, r.headers.get('content-type'), r] }
  const [ok, , page] = await get('/'); assert.equal(ok, 200); assert.ok((await page.text()).includes('/city.js')); assert.match(page.headers.get('content-security-policy') ?? '', /img-src 'self'/)
  for (const f of ['d0.jpg', 'day.bin', 'room.jpg']) assert.equal((await get('/city/' + f))[0], 200)
  for (const f of ['mat.json', '../city.html', '..%2fcity.html', 'nope.jpg']) assert.equal((await get('/city/' + f))[0] === 200 && !f.startsWith('..'), false)
  const r = await fetch(at + '/stream'), rd = r.body!.getReader(), first = new TextDecoder().decode((await rd.read()).value); assert.match(first, /"root":/); await rd.cancel()
  assert.equal(new Town(root).scan().snapshot().root, undefined, 'a recording starts from the snapshot, so it never holds the folder'); s.close?.()
})
