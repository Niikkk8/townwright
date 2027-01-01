// A hostile repo, a hostile web page, hostile hook payloads and a doctored recording. Every value here is fake.
import './home.ts'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { isDenied, maskLines, MASK } from '../server/deny.ts'
import { exportPage } from '../server/export.ts'
import { serve } from '../server/index.ts'

const X = 'CANARY', dir = (p: string) => mkdtempSync(path.join(tmpdir(), p)), put = (r: string, f: string, s: string) => { mkdirSync(path.dirname(path.join(r, f)), { recursive: true }); writeFileSync(path.join(r, f), s) }
const git = (r: string, ...a: string[]) => execFileSync('git', ['-C', r, ...a], { stdio: 'pipe' }), j = (...a: string[]) => a.join('') // joined so that no scanner mistakes this file for a leak
const hidden = (l: string, f = 'a.ts') => maskLines([l], f)[0] === MASK

test('lines that must be hidden', () => {
  const r = 'aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY'
  for (const l of [j('const k = "sk-', 'ant-api03-', r, '"'), j('AKIA', 'ABCDEFGHIJKLMNOP'), j('token: "gh', 'p_', r, '"'), j('gl', 'pat-', r), j('x = "https://hooks.slack', '.com/services/T0/B0/', r, '"'), j('xo', 'xb-123456789012-abcdef'), j('postgres', '://admin:hunter22@db.example.com/x'),
    j('AccountKey=', r, r, '=='), 'const password = "hunter22"', `const x = fallback ?? "${r}"`, `h = '${'a1b2c3d4e5'.repeat(4)}'`, r + r, `"${r}${r}",`, j('Authorization: Bear', 'er ', r), j('S', 'G.', r, '.', r), j('eyJ', 'hbGciOiJIUzI1.eyJ', 'zdWIiOiIxMjM0.abc')]) assert.ok(hidden(l), l)
  for (const [l, f] of [['STRIPE_KEY=abcd1234efgh', 'deploy.sh'], ['  client_secret: abcd1234efgh', 'c.yml'], ['db_password = abcd1234efgh', 'x.tfx.conf']] as [string, string][]) assert.ok(hidden(l, f), l)
  assert.deepEqual(maskLines([j('-----BEGIN OPENSSH ', 'PRIVATE KEY-----'), 'abc', j('-----END OPENSSH ', 'PRIVATE KEY-----'), 'after']), [MASK, MASK, MASK, 'after'])
})
test('ordinary code stays readable', () => {
  for (const l of ['const token = nextToken(stream)', 'import { useState } from "react"', 'function passwordField(props) {', "import x from '@very-long-scope/some-quite-long-package-name/dist/index'", 'type Password = string', '  className="flex items-center justify-between px-4 py-2"', 'const url = "https://example.com/a/b/c"', 'export const API_KEY = process.env.API_KEY', '// '.padEnd(80, '=')]) assert.equal(maskLines([l], 'a.tsx')[0], l)
})
test('a secret beyond the cut is not sent, one across the cut is seen', () => {
  assert.ok(!maskLines([' '.repeat(5000) + X])[0]!.includes(X)); assert.ok(hidden('x'.repeat(230) + j(' sk-', 'ant-aB3dE5fG7hJ9kL1mN3pQ5')))
})
test('no line can stall the search', () => {
  const t = performance.now()
  for (const s of ['+', '=', ' ', 'a+', 'a://', 'token', '"', "'a", 'sk-', 'eyJ', 'password ', '_key', 'https://hooks.', 'a.b/']) for (const f of ['a.ts', 'a.yml']) maskLines([s.repeat(1e6 / s.length) + '!', ...Array(250).fill(s.repeat(4000 / s.length) + '!')], f)
  assert.ok(performance.now() - t < 9000, `${performance.now() - t} ms`)
})
test('names that never get a building', () => {
  for (const f of ['.env', '.ENV.local', 'prod.env.bak', 'a/.env.example', 'x/.envrc', 'server.PEM', 'k.key.old', 'id_rsa', 'id_ed25519.pub', 'aws-credentials.txt', 'my-secrets.yaml', 'serviceAccountKey.json', 'foo-firebase-adminsdk-x.json', 'google-services.json', '.npmrc', '.git/config', 'x/.ssh/y', '.claude/settings.json', '.mcp.json', 'session.har', '.bash_history', 'cookies.txt', '.env ', '.env.', '.env::$DATA', 'terraform.tfstate.backup', 'token.txt', 'dump.sql.dump']) assert.ok(isDenied(f), f)
  for (const f of ['src/env.ts', 'tokens.css', 'tokenizer.ts', 'keyboard.ts', 'environment.md', 'cookies.ts']) assert.ok(!isDenied(f), f)
})

interface Ask {
  method?: string
  url?: string
  headers?: http.OutgoingHttpHeaders
  body?: string
}
const ask = (port: number, { method = 'GET', url = '/', headers = {}, body }: Ask = {}) => new Promise<{ code?: number; s: string; h: http.IncomingHttpHeaders }>((ok, no) => { const q = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (r) => { let s = ''; r.on('data', (d) => { s += d; if (url === '/stream' && s.includes('\n\n')) { ok({ code: r.statusCode, s, h: r.headers }); q.destroy() } }); r.on('end', () => ok({ code: r.statusCode, s, h: r.headers })) }); q.on('error', no); q.end(body) })

test('hostile repo, client, hooks and recording', async (t) => {
  const r = dir('town-bad-'), out = dir('town-out-'), away = path.join(out, 'away'), ran = path.join(out, 'ran')
  mkdirSync(away); writeFileSync(path.join(away, 'private.ts'), X)
  git(r, 'init', '-q')
  put(r, '.gitignore', 'ignored/\nsecret-plan.md\n'); put(r, 'ignored/a.ts', X); put(r, 'secret-plan.md', X); put(r, '.env', `A=${X}`); put(r, 'x.pem', X); put(r, 'bin.dat', `\0${X}`)
  put(r, 'ok.ts', `const a = 1\nconst password = "${X}hunter"\nconst html = "</script><img src=x onerror=alert(1)>"\n`); put(r, 'README.md', '<!--<script>alert(1)</script>-->\n')
  put(r, 'hook.sh', `#!/bin/sh\ntouch '${ran.replaceAll('\\', '/')}'\n`); chmodSync(path.join(r, 'hook.sh'), 0o755); git(r, 'config', 'core.fsmonitor', path.join(r, 'hook.sh').replaceAll('\\', '/')) // git would run this
  let link = false; try { symlinkSync(away, path.join(r, 'linked'), process.platform === 'win32' ? 'junction' : 'dir'); link = true } catch {}
  const tape = path.join(out, 's.jsonl'), s = await serve({ root: r, port: 0, record: tape }), port = Number(new URL(s.url).port); t.after(() => { rmSync(r, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
  const said: string[] = []; s.town.on('message', (m) => said.push(JSON.stringify(m)))
  try {
    const first = await ask(port, { url: '/stream' })
    assert.equal(first.code, 200); assert.ok(first.s.includes('ok.ts')); assert.ok(!first.s.includes(X), 'the page got a hidden value'); assert.ok(link); assert.ok(!first.s.includes('linked'))
    assert.ok(!existsSync(ran), 'git ran a program named by the repo')

    // a web page on another site, and DNS tricks
    for (const headers of [{ host: `evil.example:${port}` }, { host: 'evil.example' }, { host: `127.0.0.1.evil.example:${port}` }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }]) for (const url of ['/', '/stream']) assert.equal((await ask(port, { url, headers })).code, 403, JSON.stringify(headers))
    for (const url of ['/../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '//etc/passwd', '/ok.ts', '/.env', '/app.js/../../brand.mjs', '/licenses.txt', '/__proto__', '/constructor']) assert.equal((await ask(port, { url })).code, 404, url)
    for (const method of ['PUT', 'DELETE', 'OPTIONS', 'POST']) assert.notEqual((await ask(port, { method })).code, 200, method)
    const json = { 'content-type': 'application/json' }, post = (b: unknown, headers: http.OutgoingHttpHeaders = json) => ask(port, { method: 'POST', url: '/events', headers, body: typeof b === 'string' ? b : JSON.stringify(b) })
    assert.equal((await post('{}', { 'content-type': 'text/plain' })).code, 403); assert.equal((await post('{}', { ...json, origin: 'https://evil.example' })).code, 403); assert.equal((await post('{"a":')).code, 400)
    assert.equal((await ask(port)).h['access-control-allow-origin'], undefined)

    // hook payloads: text, prompts, paths outside, odd types
    const base = { session_id: 'abcdefgh-1', cwd: r, hook_event_name: 'PostToolUse', tool_name: 'Edit' }
    for (const p of [null, [], 7, 'x', { hook_event_name: {} }, { ...base, tool_input: { file_path: path.join(r, 'ok.ts'), new_string: X }, tool_response: { originalFile: X, structuredPatch: [{ newStart: 1, lines: ['+' + X] }] } }, { ...base, hook_event_name: 'UserPromptSubmit', prompt: X }, { ...base, tool_name: 'Bash', tool_input: { command: X }, tool_response: { stdout: X } },
      ...[path.join(r, '.env'), path.join(away, 'private.ts'), path.join(r, 'linked', 'private.ts'), '..\\..\\x', '\\\\evil\\share\\x', '//evil/share/x', path.join(r, 'secret-plan.md'), 'a\0b', { a: X }].map((file_path) => ({ ...base, hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path } })),
      { ...base, session_id: `<img src=x>${X}` }, { ...base, agent_id: 'a1', agent_type: `<b>${X}</b>`, hook_event_name: 'SubagentStart' }, { ...base, __proto__: { x: X }, constructor: X }]) assert.ok([204, 400].includes((await post(p)).code!))
    // edits on disk to things that are hidden, and one that adds a secret to a file that is shown
    put(r, '.env', `B=${X}`); put(r, 'ignored/a.ts', X + X); writeFileSync(path.join(away, 'private.ts'), X + X); put(r, 'ok.ts', `const a = 2\nconst api_key = "${X}aaaaaaaaaaaa"\n`); put(r, 'new.pem', X)
    await new Promise((k) => setTimeout(k, 2600))
    assert.ok(said.some((m) => m.includes('"edit"') && m.includes('ok.ts')), 'the edit itself must show'); assert.ok(!said.join('\n').includes(X), said.find((m) => m.includes(X))); assert.ok(!said.join('\n').includes('private.ts')); assert.ok(!existsSync(ran))
  } finally { await s.close() }
  const raw = readFileSync(tape, 'utf8'); assert.ok(!raw.includes(X), 'the recording holds a hidden value'); assert.ok(!raw.includes(r.replaceAll('\\', '\\\\')), 'the recording holds a full path')

  // a recording someone else made: hidden files, raw secrets, extra fields, markup
  const bad = path.join(out, 'bad.jsonl'), page = path.join(out, 'p.html')
  writeFileSync(bad, [{ type: 'town', name: '</script><script>alert(1)</script>', at: X, extra: X, files: [{ path: '.env', lines: [X] }, { path: 'a.ts', lines: [`password = "${X}abc"`, 'fine'], more: X }], agents: [{ id: 'm', kind: 'main', state: 'think', path: '.env', note: X }] }, { t: 1, type: 'edit', path: 'a.ts', by: 'm', total: 2, hunks: [{ at: 0, del: 1, add: [`const secret = "${X}abcdefghijk"`], z: X }] }, { t: 2, type: 'edit', path: 'id_rsa', total: 1, hunks: [{ at: 0, del: 0, add: [X] }] }, { t: 3, type: X }].map((x) => JSON.stringify(x)).join('\n'))
  const e = exportPage(bad, page), html = readFileSync(page, 'utf8'), inside = gunzipSync(Buffer.from(/id="tape">([^<]*)</.exec(html)![1]!, 'base64')).toString()
  assert.equal(e.files, 1); assert.equal(e.events, 1); assert.ok(!html.includes(X) && !inside.includes(X), inside); assert.ok(!html.includes('alert(1)')); assert.match(html, /Content-Security-Policy" content="default-src 'none'/); assert.ok(!/(src|href)=["']?https?:/i.test(html.replace(/<script>[\s\S]*<\/script>/, '')))
})
