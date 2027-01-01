// Installs the package the way a stranger gets it and uses it once. Run with: npm run smoke
// Works in temp folders with a space and an accent in their names, never in your home folder, and publishes nothing.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAME, SLUG } from '../brand.ts'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import type { EditMessage, Message, TownMessage } from '../types/protocol.ts'

const WIN = process.platform === 'win32', here = fileURLToPath(new URL('..', import.meta.url)), npmCli = process.env.npm_execpath
if (!npmCli) throw new Error('Run it with: npm run smoke')
const top = mkdtempSync(path.join(tmpdir(), 'smoke-')), app = path.join(top, 'my app'), repo = path.join(top, 'caf\u00e9 repo'), home = path.join(top, 'my home'), tape = path.join(top, 's.jsonl')
const env = { ...process.env, [`${SLUG.toUpperCase().replace(/\W/g, '_')}_HOME`]: home }
const npm = (cwd: string, ...a: string[]) => execFileSync(process.execPath, [npmCli, ...a], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const put = (f: string, s: string) => { mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); writeFileSync(path.join(repo, f), s) }
const until = async <T>(what: string, f: () => T, ms = 20000): Promise<NonNullable<T>> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) { const v = f(); if (v) return v } throw new Error(`never happened: ${what}`) }
const step = (s: string) => console.log('ok  ' + s)
let child: ChildProcessWithoutNullStreams | undefined, out = ''
try {
  mkdirSync(app); mkdirSync(repo)
  npm(here, 'pack', '--pack-destination', top)
  const tgz = readdirSync(top).find((f) => f.endsWith('.tgz')); assert.ok(tgz)
  writeFileSync(path.join(app, 'package.json'), '{"private":true}'); npm(app, 'install', '--no-audit', '--no-fund', path.join(top, tgz))
  const shim = path.join(app, 'node_modules', '.bin', SLUG), main = path.join(app, 'node_modules', SLUG, 'dist', 'town.js')
  assert.ok(!readFileSync(main, 'utf8').includes('\r'), 'the command has Windows line ends')
  const help = WIN ? execFileSync(`"${shim}.cmd" --help`, { shell: true, env, encoding: 'utf8' }) : execFileSync(shim, ['--help'], { env, encoding: 'utf8' })
  assert.ok(help.startsWith(NAME)); step('packed, installed, the command starts')

  execFileSync('git', ['init', '-q', repo]); put('src/a.ts', 'one\n'); put('.env', 'CANARY'); put('.gitignore', 'out/\n'); put('out/x.ts', 'CANARY')
  const args = [repo, '--no-open', '--port', '0', '--record', tape]
  child = WIN ? spawn(process.execPath, [main, ...args], { env }) : spawn(shim, args, { env }) // Windows: not the .cmd, which could not be stopped cleanly
  child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d)); child.on('error', (e) => (out += e))
  const url = await until('the server starts', () => { if (child!.exitCode !== null) throw new Error(`it stopped: ${out}`); return /http:\/\/127\.0\.0\.1:\d+\//.exec(out)?.[0] })
  const page = await (await fetch(url)).text(); assert.ok(page.includes(`<title>${NAME}`), page.slice(0, 200)); assert.equal((await fetch(url + 'app.js')).status, 200); step('the page is served')

  let text = ''; const seen: Message[] = [], stream = await fetch(url + 'stream')
  ;(async () => { const dec = new TextDecoder(); for await (const c of stream.body!) { text += dec.decode(c, { stream: true }); const parts = text.split('\n\n'); text = parts.pop()!; for (const p of parts) if (p.startsWith('data: ')) seen.push(JSON.parse(p.slice(6))) } })().catch(() => {})
  const first = await until('the first message', () => seen[0] as TownMessage); assert.deepEqual(first.files.map((f) => f.path).sort(), ['.gitignore', 'src/a.ts']); step('only files that may be shown are in it')
  const came = (type: string, f: string) => until(`${type} ${f}`, () => seen.some((m) => m.type === type && (m as EditMessage).path === f))
  put('src/a.ts', 'two\n'); await came('edit', 'src/a.ts'); put('new/deep/b.ts', 'b\n'); await came('edit', 'new/deep/b.ts'); rmSync(path.join(repo, 'src/a.ts')); await came('gone', 'src/a.ts'); step('edits, new folders and deletes arrive')

  // the hook, run through a shell from the settings file we print, as Claude Code would
  const settings = /claude --settings "([^"]+)"/.exec(out)![1]!, cmd = JSON.parse(readFileSync(settings, 'utf8')).hooks.PreToolUse[0].hooks[0].command
  execFileSync(cmd, { shell: true, env, input: JSON.stringify({ session_id: 'smoke-01', cwd: repo, hook_event_name: 'PreToolUse', tool_name: 'Read', tool_use_id: 't', tool_input: { file_path: path.join(repo, 'new', 'deep', 'b.ts') } }) })
  assert.equal((await until('the agent appears', () => seen.find((m) => m.type === 'agent'))).path, 'new/deep/b.ts'); step('a hook event puts an agent in the town')
  assert.ok(!JSON.stringify(seen).includes('CANARY'))

  const gone = new Promise((r) => child!.once('exit', (code) => r(code))); child.kill('SIGTERM'); const code = await gone
  if (!WIN) { assert.equal(code, 0); step('it stops cleanly') } // Windows has no signals, so there it is cut off
  const html = path.join(top, 'town.html'); execFileSync(process.execPath, [main, 'export', tape, html], { env, stdio: 'ignore' }); assert.ok(existsSync(html)); assert.ok(!readFileSync(tape, 'utf8').includes('CANARY')); step('the recording exports')
  console.log(`\n${NAME} works on ${process.platform} ${process.arch}, node ${process.version}`)
} catch (e) { console.error(out); throw e } finally {
  if (child && child.exitCode === null && child.signalCode === null) { const g = new Promise((r) => child!.once('exit', r)); child.kill(); await g }
  rmSync(top, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
