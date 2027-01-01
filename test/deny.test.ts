// node --test. Uses invented secrets in a temp repo, nothing real.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
import { isDenied, safeRel, listFiles, readSafe, maskLines, cleanEvent, MASK } from '../server/deny.ts';
import type { HookPayload } from '../types/hooks.ts';
const top = mkdtempSync(path.join(os.tmpdir(), 'deny-')), root = path.join(top, 'repo'), CANARY = 'CANARY_9f3';
const put = (f: string, s = CANARY) => { mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); writeFileSync(path.join(root, f), s); };
execFileSync('git', ['init', '-q', root]);
const BAD = ['.env', '.env.local', '.ENV', 'apps/web/.env.production', 'prod.env', 'k.pem', 'server.key', 'server.key.bak', 'id_rsa', 'id_ed25519.pub', 'credentials.json', 'gcp-credentials.json', '.npmrc', '.aws/config', 'token.json', 'my-token', 'secrets.yaml', 'service-account.json', 'x.sqlite', '.claude/settings.json'];
const OK = ['src/a.ts', 'src/tokenizer.ts', 'design-tokens.css', 'src/env.ts', 'README.md', 'src/keyboard.ts', 'src/monkey.js', 'environment.d.ts'];
for (const f of [...BAD, ...OK]) put(f);
put('ignored/x.ts'); put('.gitignore', 'ignored/\n'); put('bin.dat', 'a\0b'); put('long.ts', 'x\n'.repeat(5001)); writeFileSync(path.join(top, 'outside.ts'), CANARY);
test.after(() => rmSync(top, { recursive: true, force: true }));

test('denied names, any case, any folder', () => { for (const f of BAD) { assert.equal(isDenied(f), true, f); assert.equal(readSafe(root, f), null, f); } });
test('normal code stays visible', () => { for (const f of OK) assert.equal(readSafe(root, f)?.lines[0], CANARY, f); });
test('windows spellings of a denied name', () => { for (const f of ['.env.', '.env ', '.env::$DATA', 'src/a.ts:.env', '.\\.env', 'src\\..\\.env']) assert.equal(readSafe(root, f), null, f); });
test('outside the root', () => { for (const f of ['../outside.ts', path.join(top, 'outside.ts'), 'C:\\Windows\\win.ini', '\\\\host\\share\\a.ts', '', null, 'a\0b']) assert.equal(safeRel(root, f), null, String(f)); });
test('sibling folder that shares the prefix', () => { mkdirSync(root + '-2'); writeFileSync(root + '-2/a.ts', CANARY); assert.equal(safeRel(root, root + '-2/a.ts'), null); });
test('junction leaving the root', () => { mkdirSync(path.join(top, 'far')); writeFileSync(path.join(top, 'far/a.ts'), CANARY); symlinkSync(path.join(top, 'far'), path.join(root, 'link'), 'junction'); assert.equal(readSafe(root, 'link/a.ts'), null); });
test('file symlinks', (t) => { try { symlinkSync(path.join(root, '.env'), path.join(root, 'innocent.ts')); } catch (e) { return t.skip('no symlink right on this machine: ' + (e as NodeJS.ErrnoException).code); } assert.equal(readSafe(root, 'innocent.ts'), null); });
test('ignored, binary and long files', () => { for (const f of ['ignored/x.ts', 'bin.dat', 'long.ts']) assert.equal(readSafe(root, f), null, f); });
test('listing holds only showable names', () => { const l = listFiles(root); for (const f of OK) assert.ok(l.includes(f), f); for (const f of [...BAD, 'ignored/x.ts']) assert.ok(!l.includes(f), f); });
test('no git repo: throws, does not guess', () => { assert.throws(() => listFiles(path.join(top, 'far'))); assert.equal(readSafe(path.join(top, 'far'), 'a.ts'), null); });
test('secrets inside normal source are masked', () => {
  const j = (...a: string[]) => a.join('');
  for (const l of [j('const k = "AK', 'IAABCDEFGHIJKLMNOP"'), j('gh', 'p_abcdefghijklmnopqrstuvwxyz'), j('sk-', 'ant-abcdefghijklmnopqrstuvwx'), 'postgres://u:hunter22@db/x', "apiKey: 'abcdefghijklmnop'", 'PASSWORD="correcthorsebattery"']) assert.deepEqual(maskLines([l]), [MASK], l);
  for (const l of ['const token = next();', 'password: string;', 'apiKey: process.env.API_KEY,', "import x from 'https://a.dev/b.js'", 'sk-button { color: red }', "token = 'x'"]) assert.deepEqual(maskLines([l]), [l], l);
  const pem = [j('-----BEGIN PRIV', 'ATE KEY-----'), 'abc', j('-----END PRIV', 'ATE KEY-----'), 'after']; assert.deepEqual(maskLines(pem), [MASK, MASK, MASK, 'after']);
});
test('hook events never carry text', () => {
  const base = { session_id: 's1', transcript_path: 'C:\\x', cwd: root, hook_event_name: 'PostToolUse', tool_use_id: 't1', agent_id: 'a1', agent_type: 'general-purpose' };
  const w = (f: string, extra?: object) => ({ ...base, tool_name: 'Write', tool_input: { file_path: path.join(root, f), content: CANARY }, tool_response: { type: 'create', filePath: path.join(root, f), content: CANARY, structuredPatch: [], originalFile: null }, ...extra });
  const all = [w('src/a.ts'), w('.env'), { ...base, tool_name: 'Bash', tool_input: { command: 'cat .env ' + CANARY }, tool_response: { stdout: CANARY } },
    { ...base, tool_name: 'Read', tool_input: { file_path: path.join(root, 'src/a.ts') }, tool_response: { file: { content: CANARY } } },
    { ...base, hook_event_name: 'UserPromptSubmit', prompt: CANARY }, { ...base, hook_event_name: 'Stop', last_assistant_message: CANARY }, { ...base, hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: CANARY }, { ...base, tool_name: CANARY + ' <img>', agent_type: '<b>' }] as HookPayload[];
  for (const p of all) assert.ok(!JSON.stringify(cleanEvent(root, p)).includes(CANARY), p.tool_name as string);
  assert.deepEqual([cleanEvent(root, all[0])!.path, cleanEvent(root, all[0])!.created], ['src/a.ts', true]);
  assert.equal(cleanEvent(root, all[1])!.path, null); assert.equal(cleanEvent(root, { hook_event_name: 'Nope' }), null); assert.equal(cleanEvent(root, null), null);
});
test('added line numbers come from the patch', () => {
  const e = cleanEvent(root, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(root, 'src/a.ts') }, tool_response: { structuredPatch: [{ oldStart: 3, newStart: 3, lines: [' a', '-b', '+c', '+d', ' e', '+f', '\\ No newline at end of file'] }] } });
  assert.deepEqual(e!.added, [4, 5, 7]);
});
