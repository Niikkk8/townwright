// A repo's history as plain facts: who, when, what grew, what fell. No file contents are ever read.
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { GIT, isDenied, maskLines, MASK, nfc } from './deny.ts'

const LOCK = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lock|Cargo\.lock|poetry\.lock|composer\.lock|go\.sum)$/
const PICTURE = /\.(min\.(js|css)|map|svg)$/

export function chronicle(root) {
  const run = (args) => execFileSync('git', [...GIT(root), '-c', 'core.quotepath=false', '-c', 'log.showSignature=false', ...args], { encoding: 'utf8', maxBuffer: 256e6, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
  let out = ''
  try { out = run(['log', '--reverse', '--no-merges', '--no-renames', '--raw', '--numstat', '--format=%x01%h%x02%at%x02%ad%x02%an%x02%s', '--date=format:%H %Y-%m-%d']) } catch {} // no commits yet
  const commits = []
  for (const block of out.split('\x01').slice(1)) {
    const [head, ...rows] = block.split('\n'), [hash, at, when, author, subject = ''] = head.split('\x02')
    const files = new Map(), c = { hash, at: Number(at), hour: Number(when.slice(0, 2)), day: when.slice(3), author: author.trim().split(/\s+/)[0] || 'someone', subject: maskLines([subject])[0], deps: 0, files: [] }
    // hidden whole, but what sort of work it was still tells the story
    if (c.subject === MASK) c.subject = `${subject.match(/^(feat|fix|docs|test|ci|build|chore|refactor|style|revert)\b/i)?.[1].toLowerCase() ?? 'note'}: a secret matter`
    for (const l of rows) {
      if (l[0] === ':') { const [meta, file] = l.split('\t'), f = nfc(file ?? ''); if (f && !isDenied(f)) files.set(f, { path: f, add: 0, del: 0, status: meta.split(' ').at(-1)[0] }) }
      else { const [a, d, file] = l.split('\t'), f = files.get(nfc(file ?? '')); if (f) { f.add = Number(a) || 0; f.del = Number(d) || 0 } }
    }
    for (const f of files.values()) { if (LOCK.test(f.path)) c.deps += f.add; else if (!PICTURE.test(f.path)) c.files.push(f) }
    commits.push(c)
  }
  return { name: path.basename(path.resolve(root)), commits }
}
