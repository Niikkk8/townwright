import './home.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { MASK, maskLines } from '../server/deny.ts'
import { applyHunks, diffLines } from '../server/diff.ts'
import { installHooks } from '../server/hooks.ts'
import { serve } from '../server/index.ts'
import type { EditMessage, LiveMessage } from '../types/protocol.ts'

test('diff: random edits always rebuild the new text', () => {
  let seed = 7
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let k = 0; k < 400; k++) {
    const a = Array.from({ length: rnd(30) }, () => 'l' + rnd(9)), b = a.slice()
    for (let e = rnd(5); e > 0; e--) b.splice(rnd(b.length + 1), rnd(4), ...Array.from({ length: rnd(4) }, () => 'n' + rnd(5)))
    assert.deepEqual(applyHunks(a, diffLines(a, b)), b)
  }
  assert.deepEqual(diffLines(['a', 'b', 'c'], ['a', 'x', 'c']), [{ at: 1, del: 1, add: ['x'] }])
})

const top = mkdtempSync(path.join(os.tmpdir(), 'town-')), root = path.join(top, 'repo'), CANARY = 'CANARY_7c1'
const put = (f: string, s: string) => { mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); writeFileSync(path.join(root, f), s) }
mkdirSync(root); execFileSync('git', ['init', '-q', root])
put('src/a.ts', 'one\ntwo\nthree\n'); put('.env', CANARY); put('.gitignore', 'out/\n')
let s: Awaited<ReturnType<typeof serve>>, seen: LiveMessage[] = []
const wait = async (f: (m: EditMessage) => boolean, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 25))) { const m = (seen as EditMessage[]).find(f); if (m) return m } throw new Error('never came: ' + f + ' got ' + JSON.stringify(seen)) }
const post = (body: unknown, headers = {}) => fetch(s.url + 'events', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const ev = (hook_event_name: string, tool_name?: string, file?: string | null, extra = {}) => ({ session_id: 'aaaaaaaa-1', cwd: root, hook_event_name, tool_name, tool_use_id: 't', tool_input: file ? { file_path: path.join(root, file), content: CANARY } : { command: CANARY }, ...extra })
const raw = (opt: http.RequestOptions & { body?: string }) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port: new URL(s.url).port, ...opt }, (x) => { x.resume(); ok(x.statusCode) }); r.end(opt.body) })

test.before(async () => { s = await serve({ root, port: 0, record: path.join(top, 'tape.jsonl') }); s.town.on('message', (m) => seen.push(m)) })
test.after(async () => { await s.close(); assert.ok(!readFileSync(path.join(top, 'tape.jsonl'), 'utf8').includes(CANARY), 'recording leaks'); rmSync(top, { recursive: true, force: true }) })

test('refuses other hosts, web pages and non JSON', async () => {
  assert.equal(await raw({ path: '/stream', headers: { host: 'evil.test' } }), 403)
  assert.equal(await raw({ path: '/', headers: { host: `127.0.0.1:${new URL(s.url).port}`, 'sec-fetch-site': 'cross-site' } }), 403)
  assert.equal((await post({}, { origin: 'https://evil.test' })).status, 403)
  assert.equal((await post({}, { 'content-type': 'text/plain' })).status, 403)
  assert.equal((await fetch(s.url + '../../package.json')).status, 404)
})
test('an edit is credited to the agent that made it, even when the hook comes late', async () => {
  await post(ev('SessionStart')) // a session announces itself before it edits; with no agent about, a change counts as yours after 150 ms
  seen = []; put('src/a.ts', 'one\nTWO\nthree\n')
  await new Promise((r) => setTimeout(r, 200))
  await post(ev('PostToolUse', 'Edit', 'src/a.ts', { agent_id: 'sub1', agent_type: 'Explore' }))
  const m = await wait((m) => m.type === 'edit')
  assert.deepEqual([m.path, m.by, m.hunks], ['src/a.ts', 'aaaaaaaa/sub1', [{ at: 1, del: 1, add: ['TWO'] }]])
})
test('a change just before a session starts does not take the credit for its first edit', async () => {
  const home = path.join(top, 'early'); mkdirSync(path.join(home, 'src'), { recursive: true }); execFileSync('git', ['init', '-q', home]); writeFileSync(path.join(home, 'src/a.ts'), 'one\n')
  const t = await serve({ root: home, port: 0 }), got: LiveMessage[] = []
  try {
    await new Promise((r) => setTimeout(r, 400)); t.town.on('message', (m) => got.push(m))
    const say = (hook_event_name: string, extra = {}) => t.town.hook({ session_id: 'cccccccc-1', cwd: home, hook_event_name, ...extra })
    t.town.settle('src/a.ts', false); say('SessionStart'); writeFileSync(path.join(home, 'src/a.ts'), 'TWO\n')
    await new Promise((r) => setTimeout(r, 400)); say('PostToolUse', { tool_name: 'Edit', tool_use_id: 't', tool_input: { file_path: path.join(home, 'src/a.ts') } })
    assert.deepEqual((got as EditMessage[]).filter((m) => m.type === 'edit').map((m) => m.by), ['cccccccc'])
  } finally { await t.close() }
})
test('a shell edit has no path: the watcher sees it and the open shell gets the credit', async () => {
  seen = []; await post(ev('PreToolUse', 'Bash')); put('src/b.ts', 'new\n')
  const m = await wait((m) => m.type === 'edit' && m.path === 'src/b.ts')
  assert.deepEqual([m.by, m.created], ['aaaaaaaa', true]); await post(ev('PostToolUse', 'Bash'))
})
test('a shell that never closed does not steal an edit from the agent that made it', async () => {
  await new Promise((r) => setTimeout(r, 1100))
  const other = { agent_id: 'sub2', agent_type: 'Explore', tool_use_id: 'stuck' }
  await post(ev('PreToolUse', 'Bash', null, other)); seen = []; put('src/a.ts', 'one\nmain wrote this\n')
  await new Promise((r) => setTimeout(r, 800)); await post(ev('PreToolUse', 'Edit', 'src/a.ts'))
  assert.equal((await wait((m) => m.type === 'edit')).by, 'aaaaaaaa')
  await post(ev('PreToolUse', 'Read', 'src/a.ts', { ...other, tool_use_id: 'r' })); assert.equal(s.town.shells.get('aaaaaaaa/sub2')!.open.size, 0)
  await post(ev('PostToolUse', 'Bash', null, { ...other, tool_use_id: 'swap' })); await post(ev('PreToolUse', 'Bash', null, { ...other, tool_use_id: 'swap' }))
  assert.equal(s.town.shells.get('aaaaaaaa/sub2')!.open.size, 0); assert.equal(s.town.agents.get('aaaaaaaa/sub2')!.state, 'think')
})
test('your own edit has no painter', async () => {
  await new Promise((r) => setTimeout(r, 900)); seen = []; put('src/c.ts', 'mine\n')
  assert.equal((await wait((m) => m.path === 'src/c.ts')).by, null)
})
test('ignored and private files never show, from disk or from a hook', async () => {
  seen = []; put('out/x.js', CANARY); put('.env', CANARY + '2'); put('src/k.pem', CANARY)
  for (const f of ['.env', 'out/x.js', 'src/k.pem']) { await post(ev('PreToolUse', 'Write', f)); await post(ev('PostToolUse', 'Write', f, { tool_response: { type: 'create', content: CANARY } })) }
  await post({ session_id: 'aaaaaaaa-1', cwd: root, hook_event_name: 'UserPromptSubmit', prompt: CANARY })
  await new Promise((r) => setTimeout(r, 1900))
  const all = JSON.stringify([seen, s.town.snapshot()])
  for (const w of [CANARY, '.env', 'out/x', '.pem']) assert.ok(!all.includes(w), w)
})
test('subagents come and go; Stop does not remove anyone', async () => {
  seen = []; const sub = { agent_id: 'sub9', agent_type: 'general-purpose' }
  await post(ev('SubagentStart', undefined, null, sub)); await post(ev('Stop'))
  assert.ok(s.town.agents.has('aaaaaaaa/sub9')); assert.equal(s.town.agents.get('aaaaaaaa')!.state, 'done')
  await post(ev('SubagentStop', undefined, null, sub)); assert.ok(!s.town.agents.has('aaaaaaaa/sub9'))
})
test('a session in another repo is not in this town', async () => {
  await post({ ...ev('PreToolUse', 'Bash'), session_id: 'bbbbbbbb-1', cwd: top }); assert.ok(!s.town.agents.has('bbbbbbbb'))
})
test('late hooks do not bring an agent back, but its edit still lands', async () => {
  const sub = { agent_id: 'sub5', agent_type: 'Explore' }
  await post(ev('SubagentStart', undefined, null, sub)); await post(ev('SubagentStop', undefined, null, sub)); await post(ev('PostToolUse', 'Bash', null, sub))
  assert.ok(!s.town.agents.has('aaaaaaaa/sub5'))
  seen = []; put('src/late.ts', 'x\n'); await post(ev('PostToolUse', 'Write', 'src/late.ts', sub)); assert.equal((await wait((m) => m.path === 'src/late.ts')).by, 'aaaaaaaa/sub5')
})
test('moving a folder moves its houses', async () => {
  put('old/one.ts', '1\n'); put('old/deep/two.ts', '2\n'); await wait((m) => m.path === 'old/deep/two.ts'); seen = []
  renameSync(path.join(root, 'old'), path.join(root, 'moved')); await wait((m) => m.path === 'moved/deep/two.ts'); await wait((m) => (m as { type: string }).type === 'gone' && m.path === 'old/one.ts')
  assert.ok(s.town.files.has('moved/one.ts') && ![...s.town.files.keys()].some((f) => f.startsWith('old/')))
})
test('a busy ignored folder does not hold up real edits', async () => {
  let n = 0; const noise = setInterval(() => put('out/n' + (n++ % 5), 'x' + n), 25); seen = []; put('src/calm.ts', 'y\n')
  await wait((m) => m.path === 'src/calm.ts', 2600); clearInterval(noise)
})
test('lock files and svg get no house, even from a hook', async () => {
  seen = []; put('logo.svg', '<svg/>'); await post(ev('PostToolUse', 'Write', 'logo.svg')); await new Promise((r) => setTimeout(r, 300)); assert.ok(!s.town.files.has('logo.svg'))
})
test('a recording inside the repo does not record itself; a second start does not wipe it', async () => {
  const r2 = path.join(top, 'r2'); mkdirSync(r2); execFileSync('git', ['init', '-q', r2]); writeFileSync(path.join(r2, 'a.ts'), 'a\n')
  const tape = path.join(r2, 's.jsonl'), a = await serve({ root: r2, port: 0, record: tape }); writeFileSync(path.join(r2, 'a.ts'), 'b\n'); await new Promise((r) => setTimeout(r, 900))
  const size = readFileSync(tape, 'utf8').length; await assert.rejects(serve({ root: r2, port: +new URL(a.url).port, record: tape })); await new Promise((r) => setTimeout(r, 500))
  const text = readFileSync(tape, 'utf8'); assert.equal(text.length, size); assert.equal(text.trim().split('\n').length, 2); assert.ok(!a.town.files.has('s.jsonl')); await a.close()
  await assert.rejects(serve({ root: r2, port: 0, record: r2 }), /Cannot record/)
})
test('secrets without quotes are hidden in config files and left alone in code', () => {
  for (const l of ['API_KEY=abcdefghijklmnop1234', '  password: hunter2hunter2', 'ENV DB_PASSWORD=correcthorse']) for (const f of ['docker-compose.yml', 'Dockerfile', 'run.sh']) assert.deepEqual(maskLines([l], f), [MASK], l + f)
  assert.deepEqual(maskLines(['  -H "Authorization: Bearer abcdefghijklmnopqrstu"'], 'a.ts'), [MASK])
  for (const [l, f] of [['  token: ${{ secrets.GITHUB_TOKEN }}', 'ci.yml'], ['const token: TokenKind = nextToken()', 'a.ts'], ['password: required', 'x.yml'], ['API_KEY=$FROM_ENV_VAR', 'x.sh']] as [string, string][]) assert.deepEqual(maskLines([l], f), [l])
})
test('hooks install keeps what was there and removes cleanly', () => {
  put('.claude/settings.local.json', JSON.stringify({ permissions: { allow: ['x'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node .claude/hooks/send.mjs' }] }] } }))
  const f = installHooks(root, 5000), a = JSON.parse(readFileSync(f, 'utf8')); installHooks(root, 5001)
  assert.equal(a.hooks.Stop.length, 2); assert.equal(JSON.parse(readFileSync(f, 'utf8')).hooks.Stop.length, 2)
  installHooks(root, 1, true); assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { permissions: { allow: ['x'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node .claude/hooks/send.mjs' }] }] } })
  put('.claude/settings.local.json', '{oops'); assert.throws(() => installHooks(root, 1)); assert.equal(readFileSync(f, 'utf8'), '{oops')
})

test('the stage page is served beside the town', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'stage-'))
  execFileSync('git', ['init', '-q'], { cwd: root })
  const s = await serve({ root, port: 0 })
  try {
    for (const [url, type] of [['stage', 'text/html'], ['stage.js', 'text/javascript']] as [string, string][]) {
      const r = await fetch(s.url + url)
      assert.equal(r.status, 200, url); assert.match(r.headers.get('content-type')!, new RegExp(type))
    }
  } finally { await s.close() }
})
