// Linux has no recursive file watching. Node imitates it with a watch on every file, node_modules included, and that runs into
// the system's limit. So there we watch folders ourselves, and only the ones git does not ignore.
import { existsSync, lstatSync, readdirSync, watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import path from 'node:path'

export interface FolderRules {
  skip(rel: string): boolean
  ignored(list: string[]): Promise<Set<string> | null> // null: git could not say
  tell(rel: string | null, renamed?: boolean): void // no name: the system dropped events
  fail(e: NodeJS.ErrnoException): void // no watches left
}
export interface Folders extends FolderRules {}

export class Folders {
  root!: string
  all: Map<string, FSWatcher>
  closed?: boolean
  constructor(root: string, { skip, ignored, tell, fail }: FolderRules) { Object.assign(this, { root, skip, ignored, tell, fail }); this.all = new Map() }
  close() { this.closed = true; for (const w of this.all.values()) w.close(); this.all.clear() }
  drop(rel: string) { for (const [d, w] of this.all) if (d === rel || d.startsWith(rel + '/')) { w.close(); this.all.delete(d) } }
  // Watch a folder and everything below it. Each folder is watched before it is read, so nothing made meanwhile is missed.
  async add(rel = '') {
    for (let level = [rel]; level.length && !this.closed;) {
      const next: string[] = []
      for (const d of level) {
        if (!this.on(d)) continue
        let list; try { list = readdirSync(path.join(this.root, d), { withFileTypes: true }) } catch { continue }
        if (d && list.some((e) => e.name === '.git')) { this.drop(d); continue } // another repo inside this one
        for (const e of list) if (e.isDirectory()) next.push(d ? `${d}/${e.name}` : e.name) // links are not followed
      }
      level = await this.visible(next)
    }
  }
  async visible(list: string[]) {
    const ask = list.filter((d) => !this.skip(d))
    if (!ask.length) return []
    const bad = await this.ignored(ask)
    if (bad) return ask.filter((d) => !bad.has(d))
    const ok: string[] = []; for (const d of ask) { const one = await this.ignored([d]); if (one && !one.has(d)) ok.push(d) } // one odd path fails the batch
    return ok
  }
  on(d: string) {
    if (this.closed) return false
    if (this.all.has(d)) return true
    try {
      const w = watch(path.join(this.root, d), (kind, name) => this.event(d, kind, name))
      w.on('error', () => { if (this.all.get(d) === w) this.drop(d) })
      this.all.set(d, w); return true
    } catch (e) { if (/ENOSPC|EMFILE|ENFILE/.test((e as NodeJS.ErrnoException).code!)) this.fail(e as Error); else if (!d) this.fail(e as Error); return false }
  }
  event(d: string, kind: string, name: string | null) {
    if (this.closed) return
    if (!name) return this.tell(null)
    const rel = d ? `${d}/${name}` : name
    if (this.skip(rel)) return
    if (kind === 'rename') {
      this.drop(rel) // a moved folder would go on reporting under its old name
      let dir = false; try { dir = lstatSync(path.join(this.root, rel)).isDirectory() } catch {}
      if (dir) { this.visible([rel]).then((v): unknown => v.length && this.add(rel).then(() => this.closed || this.tell(rel, true))); return }
    }
    if (d && name === path.basename(d) && !existsSync(path.join(this.root, rel))) return // a folder reporting about itself
    this.tell(rel, kind === 'rename')
  }
}
