// The truth about one repo: what may be shown, what changed, who did it. Emits small messages; never raw payloads.
import { closeSync, openSync, realpathSync, statSync, watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { execFile, execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { lstat, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { GIT, cleanEvent, isDenied, listFiles, nfc, readSafe, safeRel } from './deny.ts'
import { diffLines } from './diff.ts'
import { Folders } from './watch.ts'
import type { Agent, AgentState, LiveMessage, TownMessage } from '../types/protocol.ts'
import type { CleanEvent, HookPayload } from '../types/hooks.ts'

/** 'recursive' where the system can do it, 'folders' on Linux, 'poll' when watching fails */
export type HowToWatch = 'recursive' | 'folders' | 'poll'
interface Claim { id: string; at: number }
interface Shell { open: Set<string | null>; closed: Set<string | null>; at: number }
type Timer = ReturnType<typeof setTimeout>
/** An agent here also remembers when it finished. The field is hidden, so it never goes out with the message. */
type Known = Agent & { readonly doneAt?: number }

const SKIP = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lock|Cargo\.lock|poetry\.lock|composer\.lock|go\.sum)$|\.(min\.(js|css)|map|svg)$/
const EDIT = new Set<string | null>(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const LOOK = new Set<string | null>(['Read', 'Grep', 'Glob'])
const SHELL = new Set<string | null>(['Bash', 'PowerShell'])
const CLAIM_MS = 6000 // how long "this agent is writing that file" stays true
const WAIT_MS = 1500 // hooks can arrive 0.8 s after the write (measured, Windows, three agents); wait before guessing
const ALONE_MS = 150 // no agents about: it was you
const LATE_MS = 1500 // hooks can overtake each other by this much
const ONE_CASE = /^(win32|darwin)$/.test(process.platform) // Foo.ts and foo.ts are the same file
const POLL_MS = 2000 // only when the system will not watch files for us
const BULK = 25 // more files than this at once is a branch switch or a formatter, not an agent

// /tmp on macOS and 8.3 names on Windows are other spellings of the same folder. The file itself may not exist yet.
const real = (f: string) => { try { return path.join(realpathSync.native(path.dirname(f)), path.basename(f)) } catch { return f } }

// When each file arrived, in seconds, from git's history; renames keep the older date. Files not committed yet have none.
function bornDates(root: string) {
  const born = new Map<string, number>()
  try {
    const out = execFileSync('git', [...GIT(root), '-c', 'log.showSignature=false', 'log', '--reverse', '--no-merges', '-M', '--diff-filter=AR', '--name-status', '-z', '--format=%x01%at'], { encoding: 'utf8', maxBuffer: 64e6, timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    let t = 0
    const parts = out.split('\0')
    for (let i = 0; i < parts.length; i++) {
      const s = parts[i]!.replace(/^\n+/, '')
      if (s[0] === '\x01') { const [at, ...rest] = s.slice(1).split('\n'); t = Number(at); if (rest.join('')) parts.splice(i + 1, 0, rest.join('\n')); continue }
      if (s[0] === 'A') born.set(nfc(parts[++i] ?? ''), t)
      else if (s[0] === 'R') { const from = nfc(parts[++i] ?? ''), to = nfc(parts[++i] ?? ''); born.set(to, born.get(from) ?? t) }
    }
  } catch {} // no commits yet, or a history too long to read in time: the town still builds, without dates
  return born
}

export class Town extends EventEmitter<{ message: [LiveMessage]; trouble: [string] }> {
  root: string
  name: string
  files: Map<string, string[]>
  agents: Map<string, Known>
  claims: Map<string, Claim>
  asked: Map<string, { tool: string | null; at: number }>
  shells: Map<string, Shell>
  ignored: Map<string, boolean>
  dirty: Set<string>
  waiting: Map<string, Timer>
  left: Map<string, number>
  inside: Map<string, boolean>
  hide: string | null
  hidden!: number // files left out; set by load()
  scanned!: number
  born?: Map<string, number>
  start?: string // the line that starts Claude Code with our hooks
  watcher?: FSWatcher | Folders | null
  polling?: boolean
  poller?: Timer
  timer?: Timer
  since?: number | null // when the oldest change that is still waiting came in
  busy?: boolean
  closed?: boolean
  constructor(root: string, { hide = null }: { hide?: string | null } = {}) { // hide: absolute path of our own recording
    super()
    this.root = path.resolve(root)
    this.name = path.basename(this.root)
    this.files = new Map() // path -> lines (already masked)
    this.agents = new Map() // key -> { id, kind, state, path }
    this.claims = new Map() // path -> { id, at }
    this.asked = new Map() // agent id -> the question it is waiting on
    this.shells = new Map() // agent id -> { open, closed: call ids, at }
    this.ignored = new Map()
    this.dirty = new Set()
    this.waiting = new Map()
    this.left = new Map() // agent id -> when it left
    this.inside = new Map() // cwd -> is it in this repo
    this.hide = hide && nfc(path.relative(real(this.root), real(path.resolve(hide))).split(path.sep).join('/'))
  }
  skip(rel: string) { return isDenied(rel) || SKIP.test(rel) || rel === this.hide }
  // The first read of a big repo is slow when it is one file at a time: 35 s for 2,500 files, measured on a laptop. So read many at once.
  async load() {
    const list = listFiles(this.root).filter((f) => !this.skip(f)), ready = new Map<string, Buffer>()
    let i = 0
    await Promise.all(Array.from({ length: 32 }, async () => { while (i < list.length) { const f = list[i++]!, full = path.join(this.root, f); try { if ((await lstat(full)).isFile() && (await stat(full)).size <= 1_000_000) ready.set(f, await readFile(full)) } catch {} } }))
    return this.scan(ready)
  }
  scan(ready: Map<string, Buffer> | null = null) {
    this.scanned = Date.now()
    this.files.clear()
    let hidden = 0
    for (const f of listFiles(this.root)) {
      const r = this.skip(f) ? null : readSafe(this.root, f, { listed: true, bytes: ready?.get(f) ?? null })
      if (r) this.files.set(r.path, r.lines)
      else hidden++
      this.ignored.set(f, false)
    }
    this.hidden = hidden
    this.born = bornDates(this.root)
    return this
  }
  snapshot(): TownMessage {
    return { type: 'town', v: 1, name: this.name, files: [...this.files].map(([p, lines]) => ({ path: p, lines, ...(this.born?.has(p) ? { born: this.born.get(p) } : {}) })), agents: [...this.agents.values()] }
  }
  say(m: LiveMessage) { this.emit('message', m) }

  // ---- files
  // how: 'recursive' where the system can do it, 'folders' on Linux, 'poll' when watching fails
  async watch(how: HowToWatch = /^(win32|darwin)$/.test(process.platform) ? 'recursive' : 'folders') {
    const tell = (rel: string | null, renamed?: boolean) => (rel ? this.touch(nfc(String(rel).split(path.sep).join('/')), renamed) : this.relist('')) // no name: the system dropped events, so look at everything
    const fail = (e: NodeJS.ErrnoException) => {
      if (this.closed || this.polling) return
      this.watcher?.close(); this.watcher = null
      this.emit('trouble', `Cannot watch files (${e.code ?? e.message}), so changes are looked for every ${POLL_MS / 1000} seconds instead.${e.code === 'ENOSPC' ? ' Linux is out of file watches: raise fs.inotify.max_user_watches.' : ''}`)
      this.poll()
    }
    if (how === 'poll') return this.poll()
    if (how === 'folders') {
      this.watcher = new Folders(this.root, { skip: (f) => isDenied(f) || f === this.hide, ignored: (l) => this.checkIgnored(l), tell, fail })
      await this.watcher.add()
      if (!this.polling && !this.closed) await this.sweep(this.scanned - 1000) // what changed while the watches were going up
      return
    }
    try { this.watcher = watch(this.root, { recursive: true }, (kind, name) => tell(name, kind === 'rename')); this.watcher.on('error', fail) } catch (e) { fail(e as Error) }
  }
  poll() {
    this.polling = true
    let last = this.scanned
    const go = async () => { const now = Date.now(); if (await this.sweep(last - 1000)) last = now; if (!this.closed) this.poller = setTimeout(go, POLL_MS) }
    this.poller = setTimeout(go, POLL_MS)
  }
  // Everything git lists that is new, gone or written since then. False when git fails.
  sweep(since: number) {
    return new Promise<boolean>((done) => execFile('git', [...GIT(this.root), 'ls-files', '-co', '--exclude-standard', '-z'], { windowsHide: true, maxBuffer: 64e6 }, (e, out) => {
      if (e || this.closed) return done(false)
      const now = new Set(out.split('\0').filter(Boolean).map(nfc))
      for (const f of now) {
        try { const s = statSync(path.join(this.root, f)); if (!this.ignored.has(f) || Math.max(s.mtimeMs, s.ctimeMs) >= since) this.touch(f) } catch { if (this.files.has(f)) this.touch(f) }
      }
      for (const f of this.files.keys()) if (!now.has(f)) this.touch(f)
      done(true)
    }))
  }
  close() { this.closed = true; this.watcher?.close(); clearTimeout(this.poller); clearTimeout(this.timer); for (const w of this.waiting.values()) clearTimeout(w) }
  touch(rel: string, renamed = false) {
    if (rel === '.gitignore' || rel.endsWith('/.gitignore')) { this.ignored.clear(); (this.watcher as Partial<Folders> | null | undefined)?.add?.() } // a folder may just have become visible
    if (this.skip(rel) || this.ignored.get(rel)) return
    if (renamed && !this.files.has(rel)) { // a moved folder arrives as one name, not one per file
      let dir = null
      try { dir = statSync(path.join(this.root, rel)).isDirectory() } catch { dir = [...this.files.keys()].some((f) => f.startsWith(rel + '/')) }
      if (dir) return this.relist(rel)
    }
    this.dirty.add(rel)
    this.soon()
  }
  soon() { // wait for a quiet moment, but never longer than 400 ms
    this.since ??= Date.now()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(70, this.since + 400 - Date.now())))
  }
  relist(dir: string) {
    for (const f of this.files.keys()) if (!dir || f.startsWith(dir + '/')) this.dirty.add(f)
    execFile('git', [...GIT(this.root), 'ls-files', '-co', '--exclude-standard', '-z', '--', dir || '.'], { windowsHide: true, maxBuffer: 64e6 }, (e, out) => {
      if (!e) for (const f of out.split('\0').map(nfc)) if (f && !this.skip(f)) { this.ignored.set(f, false); this.dirty.add(f) }
      this.soon()
    })
  }
  async flush() {
    if (this.busy) { this.timer = setTimeout(() => this.flush(), 50); return }
    this.busy = true; this.since = null
    try {
      const all = [...this.dirty]
      this.dirty.clear()
      const ask = all.filter((f) => !this.ignored.has(f))
      if (ask.length) {
        let bad = await this.checkIgnored(ask)
        if (!bad) { // one odd path (a submodule) fails the whole batch: ask one by one, and do not remember failures
          bad = new Set()
          for (const f of ask.slice(0, 60)) { const one = await this.checkIgnored([f]); if (!one) bad.add(f); else this.ignored.set(f, one.has(f)) }
          for (const f of ask.slice(60)) this.dirty.add(f)
          if (ask.length > 60) this.soon()
          all.splice(0, all.length, ...all.filter((f) => !bad!.has(f) && !this.dirty.has(f)))
        } else for (const f of ask) this.ignored.set(f, bad.has(f))
      }
      const ok = all.filter((f) => !this.ignored.get(f)), bulk = ok.length > BULK
      for (const f of ok) this.settle(f, bulk)
    } finally { this.busy = false }
  }
  // One git process for the whole batch. Null when git fails.
  checkIgnored(list: string[]) {
    return new Promise<Set<string> | null>((done) => {
      const p = execFile('git', [...GIT(this.root), 'check-ignore', '--stdin', '-z'], { windowsHide: true, maxBuffer: 64e6 }, (e, out) => {
        if (e && e.code !== 1) return done(null)
        done(new Set(out.split('\0').filter(Boolean).map(nfc)))
      })
      p.stdin!.on('error', () => {})
      p.stdin!.end(list.join('\0') + '\0')
    })
  }
  settle(rel: string, bulk: boolean) {
    const who = this.claimed(rel)
    if (who || bulk) return this.publish(rel, who, bulk)
    if (this.waiting.has(rel)) return
    const guess = this.inShell() // who had a shell open when it changed; only used if no Edit hook turns up
    const decide = (alone: boolean) => this.waiting.set(rel, setTimeout(() => {
      if (alone && this.agents.size) return decide(false) // a session started meanwhile, so it may be its edit: give its hook the full time
      this.waiting.delete(rel); this.publish(rel, this.claimed(rel) ?? guess ?? this.inShell(), false)
    }, alone ? ALONE_MS : WAIT_MS))
    decide(!this.agents.size)
  }
  claimed(rel: string) {
    const c = this.claims.get(rel)
    return c && Date.now() - c.at < CLAIM_MS ? c.id : null
  }
  inShell() {
    const open = [...this.shells].filter(([, s]) => s.open.size > 0 || Date.now() - s.at < 700)
    return open.length === 1 ? open[0]![0] : null // two shells at once: do not guess
  }
  publish(rel: string, by: string | null, bulk = false, tries = 0) {
    if (this.skip(rel)) return
    clearTimeout(this.waiting.get(rel)); this.waiting.delete(rel)
    const old = this.files.get(rel)
    let r = readSafe(this.root, rel, { listed: true })
    if (!r) {
      // an editor or a virus scanner can hold the file for a moment: that is not a deleted file
      try { closeSync(openSync(path.join(this.root, rel), 'r')); r = readSafe(this.root, rel, { listed: true }) } catch (e) { if (/EBUSY|EPERM|EACCES/.test((e as NodeJS.ErrnoException).code!) && tries < 12) { this.waiting.set(rel, setTimeout(() => this.publish(rel, by, bulk, tries + 1), 250)); return } }
    }
    if (!r) {
      if (old && this.files.delete(rel)) this.say({ type: 'gone', path: rel, by })
      return
    }
    if (r.path !== rel) { // case or link games: the spelling on disk wins
      if (old && this.files.delete(rel)) { this.say({ type: 'gone', path: rel, by }); if (!this.files.has(r.path)) this.touch(r.path) } // Foo.ts became foo.ts
      return
    }
    const hunks = diffLines(old ?? [], r.lines)
    if (old && !hunks.length) return
    if (!old && ONE_CASE) for (const k of this.files.keys()) if (k !== rel && k.toLowerCase() === rel.toLowerCase()) this.touch(k) // perhaps the old spelling of this one
    this.files.set(rel, r.lines)
    this.say({ type: 'edit', path: rel, by, created: !old, bulk, hunks, total: r.lines.length })
  }

  // ---- agents. Input is a raw hook payload; only cleanEvent() output is used after the first line.
  hook(payload: HookPayload | null) {
    const e = cleanEvent(this.root, payload)
    if (!e || !e.session) return false
    if (!e.path && !this.here(payload!.cwd)) return false // a session in some other repo
    const main = e.session.slice(0, 8), id = e.agent ? `${main}/${e.agent}` : main
    if (/^(SessionStart|SubagentStart|UserPromptSubmit)$/.test(e.event)) this.left.delete(id)
    const over = this.left.has(id) || Date.now() - (this.agents.get(id)?.doneAt ?? 0) < LATE_MS // a straggler: use its edit, not its state
    if (e.event === 'SessionEnd') {
      for (const k of [...this.agents.keys()]) if (k === main || k.startsWith(main + '/')) this.leave(k)
      return true
    }
    if (e.event === 'SubagentStop') { if (e.agent) this.leave(id); return true }
    if (e.event === 'Stop') { this.shells.delete(id); this.set(id, e, 'done', null); const a = this.agents.get(id); if (a) Object.defineProperty(a, 'doneAt', { value: Date.now(), configurable: true }); return true }
    if (e.event === 'SessionStart' || e.event === 'SubagentStart') { this.set(id, e, 'think', null); return true }
    if (e.event === 'UserPromptSubmit') { this.set(id, e, 'think', null); return true }
    if (e.event === 'PermissionRequest' || e.event === 'Notification') { // Claude has stopped until you answer it in the terminal
      if (over || (e.event === 'Notification' && this.agents.get(id)?.state === 'wait')) return true
      this.asked.set(id, { tool: e.tool, at: Date.now() }); this.set(id, e, 'wait', e.path); return true
    }
    const pre = e.event === 'PreToolUse', ask = this.asked.get(id)
    if (ask && pre && e.tool === ask.tool && Date.now() - ask.at < LATE_MS) { if (EDIT.has(e.tool) && e.path) this.claims.set(e.path, { id, at: Date.now() }); return true } // the call it is asking about, overtaken by its own question
    if (ask) { this.asked.delete(id); if (!pre && this.agents.get(id)?.state === 'wait') this.set(id, e, 'think', null) } // answered
    if (over) { if (!pre && EDIT.has(e.tool) && e.path) { this.ignored.set(e.path, false); this.publish(e.path, id) } return true }
    // Hooks are separate processes, so a Post can overtake its Pre, and a refused command never gets a Post at all.
    const s: Shell = this.shells.get(id) ?? { open: new Set(), closed: new Set(), at: 0 }
    this.shells.set(id, s)
    if (pre && !SHELL.has(e.tool)) s.open.clear() // it moved on, so whatever was open is over
    if (EDIT.has(e.tool)) {
      // a finished edit keeps its claim for one more second only: the next change to this file may be someone else's
      if (e.path) this.claims.set(e.path, { id, at: Date.now() - (pre ? 0 : CLAIM_MS - 1000) })
      if (pre) this.set(id, e, 'write', e.path)
      else if (e.path) { this.ignored.set(e.path, false); this.publish(e.path, id) } // cleanEvent already ran check-ignore
    } else if (SHELL.has(e.tool)) {
      const late = pre && s.closed.has(e.call)
      if (pre && !late) s.open.add(e.call)
      if (!pre) { s.open.delete(e.call); s.closed.add(e.call) }
      s.at = Date.now()
      this.set(id, e, pre && !late ? 'run' : 'think', null)
    } else if (pre) this.set(id, e, LOOK.has(e.tool) ? 'read' : 'think', LOOK.has(e.tool) ? e.path : null)
    return true
  }
  set(id: string, e: CleanEvent, state: AgentState, at: string | null) {
    const old = this.agents.get(id), a: Agent = { id, kind: e.agentType ?? old?.kind ?? 'main', state, path: at && this.files.has(at) ? at : null }
    // a new file has no wall yet, so say where it will be
    if (at && !a.path && safeRel(this.root, at)) a.soon = at
    if (old && old.state === a.state && old.path === a.path && !a.soon) return
    this.agents.set(id, a)
    this.say({ type: 'agent', ...a })
  }
  here(cwd: unknown) {
    if (typeof cwd !== 'string' || !cwd || /^[\\/]{2}/.test(cwd)) return false
    if (!this.inside.has(cwd)) {
      let ok = false
      try { const r = path.relative(realpathSync.native(this.root), realpathSync.native(cwd)); ok = !path.isAbsolute(r) && r.split(path.sep)[0] !== '..' } catch {}
      this.inside.set(cwd, ok)
    }
    return this.inside.get(cwd)
  }
  leave(id: string) {
    this.left.set(id, Date.now())
    this.shells.delete(id)
    if (this.agents.delete(id)) this.say({ type: 'leave', id })
  }
}
