#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { NAME, SLUG, PORT, LINE } from '../brand.ts'

const HELP = `${NAME}. ${LINE}

  ${SLUG} [repo]                  open the town for a repo (default: this folder)
  ${SLUG} demo                    just look: a real session on a small repo, played back
  ${SLUG} [repo] --record s.jsonl also save the session
  ${SLUG} export s.jsonl out.html one page that replays it, no install needed
  ${SLUG} hooks [repo]            show agents: writes to that repo's .claude/settings.local.json
  ${SLUG} hooks [repo] --remove   take them out again

  --port <n>   default ${PORT}
  --no-open    do not open the browser`
const die: (m: string) => never = (m) => { console.error(m); process.exit(1) }
type Exported = ReturnType<typeof import('../server/export.ts').exportPage>
let a
try { a = parseArgs({ allowPositionals: true, options: { port: { type: 'string' }, record: { type: 'string' }, 'no-open': { type: 'boolean' }, remove: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } }) } catch (e) { die(`${(e as Error).message}\n\n${HELP}`) }
const { values: v, positionals: p } = a
if (v.help) { console.log(HELP); process.exit(0) }
const port = v.port === undefined ? PORT : Number(v.port)
if (!Number.isInteger(port) || port < 0 || port > 65535) die(`--port ${v.port} is not a port`)
const repo = (d?: string): string => {
  const dir = path.resolve(d ?? '.')
  if (!existsSync(dir) || !statSync(dir).isDirectory()) die(`No folder at ${dir}`)
  try { return path.resolve(execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LC_ALL: 'C' } }).replace(/\r?\n$/, '')) }
  catch (x) {
    const e = x as NodeJS.ErrnoException & { stderr?: string }
    if (e.code === 'ENOENT') die(`${NAME} needs git, and there is no git on this machine's PATH.`)
    const why = String(e.stderr ?? '')
    if (/dubious ownership/.test(why)) die(`Git does not trust ${dir} because another user owns it. Git says:\n\n${why.trim()}`)
    if (/must be run in a work tree/.test(why)) die(`${dir} is a bare git repo, so there are no files to build. Point ${NAME} at a checkout.`)
    if (!/not a git repository/.test(why)) die(`Git could not read ${dir}. Git says:\n\n${why.trim() || e.message}`) // on a Mac: no command line tools yet
    die(`${dir} is not a git repo yet.

${NAME} asks git which files are yours to show, so that ignored files such as .env stay hidden.
This makes it one. It commits nothing and sends nothing anywhere:

  git init "${dir}"

Add a .gitignore for anything private, then run ${SLUG} again.`)
  }
}

if (p[0] === 'demo') {
  const { exportPage } = await import('../server/export.ts'), { HOME } = await import('../server/hooks.ts'), { mkdirSync } = await import('node:fs'), { fileURLToPath, pathToFileURL } = await import('node:url')
  const out = path.join(HOME, 'demo.html'); let r: Exported
  try { mkdirSync(HOME, { recursive: true, mode: 0o700 }); r = exportPage(fileURLToPath(new URL('../assets/demo.jsonl.gz', import.meta.url)), out) } catch (e) { die((e as Error).message) }
  console.log(`A recorded session: ${r.files} files, no server, nothing sent anywhere.\n\n  ${out}\n\nFor your own repo, run ${SLUG} inside it.`)
  if (!v['no-open']) { const { openPage } = await import('../server/open.ts'); openPage(pathToFileURL(out).href, () => console.log(`Open it in a browser: ${out}`)) }
} else if (p[0] === 'print') {
  const { paperCity } = await import('../server/paper.ts'), { Town } = await import('../server/town.ts'), { writeFileSync } = await import('node:fs')
  const root = repo(p[1]), town = await new Town(root).load(), out = path.resolve(p[2] ?? `${town.name}-paper-city.pdf`)
  let r: ReturnType<typeof paperCity>; try { r = paperCity(town.name, town.files, { sheet: (v as { letter?: boolean }).letter ? 'letter' : 'a4' }); writeFileSync(out, r.bytes) } catch (e) { die((e as Error).message) }
  console.log(`${out}  ${r.list.length} buildings on ${r.pages} sheets.\nPrint at 100%, on thick paper. The walls carry your real source: check it before you share a photo.`)
} else if (p[0] === 'export') {
  if (!p[1] || !p[2]) die(HELP)
  const { exportPage } = await import('../server/export.ts')
  let r: Exported; try { r = exportPage(p[1], p[2]) } catch (e) { die((e as Error).message) }
  console.log(`${r.file}  ${(r.bytes / 1e6).toFixed(1)} MB, ${r.events} events, ${r.files} files of source inside.\nAnyone with this page can read that source. Check it before you share it.`)
} else if (p[0] === 'hooks') {
  const { installHooks } = await import('../server/hooks.ts')
  try { console.log(`${v.remove ? 'Removed from' : 'Written to'} ${installHooks(repo(p[1]), port, v.remove)}`) } catch (e) { die((e as Error).message) }
} else {
  const root = repo(p[0])
  const { serve } = await import('../server/index.ts')
  const { hookFile } = await import('../server/hooks.ts')
  const s = await serve({ root, port, record: v.record, log: (m) => console.error(m) }).catch((e: NodeJS.ErrnoException) => die(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try --port ${port + 1}` : e.message))
  const at = Number(new URL(s.url).port); let file: string | null = null
  try { file = hookFile(at); s.town.start = `claude --settings "${file}"` } catch (e) { console.error(`Could not write the hook file: ${(e as Error).message}. Edits still show, agents do not.`) }
  console.log(`${s.town.name}: ${s.town.files.size} file${s.town.files.size === 1 ? '' : 's'} on walls, ${s.town.hidden} left out (binary, too big, lock files or looks private)

  ${s.url}

${file ? `To see your agents, start Claude Code in that repo like this:
  claude --settings "${file}"
or run "${SLUG} hooks" once for the repo. Edits show up either way.` : ''}
${v.record ? `\nRecording to ${path.resolve(v.record)}. It holds the source of every file shown, so do not commit it.\n` : ''}
Ctrl+C to stop`)
  if (!v['no-open']) {
    const { openPage } = await import('../server/open.ts')
    openPage(s.url, () => console.log(`\nNo browser opened. Go to ${s.url}`))
  }
  const stop = async () => { await s.close(); process.exit(0) }
  process.on('SIGINT', stop); process.on('SIGTERM', stop)
}
