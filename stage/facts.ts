// What may be written about a file, and only that. Every sentence is counted from the repo; the wording says no more than was counted.
import type { Building } from './types.ts'
import type { Links } from './links.ts'
import type { World } from './world.ts'
const JS = /\.(m?[jt]sx?|cjs|cts)$/i // the import scan reads these, so only these get a word about imports or tests
export const TEST = /(\.(test|spec)\.|(^|\/)(tests?|__tests__)\/)/
const NAME = /^[A-Za-z_$][\w$]{2,}$/
const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')
export const day = (seconds: number) => { const d = new Date(seconds * 1000); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
const n = (v: number, one: string, many = one + 'S') => `${v.toLocaleString('en-US')} ${v === 1 ? one : many}`

export interface Fact { kind: string; text: string; value: number | null; weight: number }

// the functions and classes a test could name
export const names = (file: Building) => (file.tower?.floors ?? []).filter((q) => (q.kind === 'function' || q.kind === 'class') && NAME.test(q.name)).map((q) => q.name)
// how many test files name something in this one. all: every test file; otherwise only those that import it
export function namedIn(file: Building, links: Links, world: World, all = false) {
  const list = names(file)
  if (!list.length) return 0
  const re = new RegExp('(?<![\\w$])(' + list.map((s) => s.replaceAll('$', '\\$')).join('|') + ')(?![\\w$])')
  const from = all ? [...world.files.keys()] : [...(links.users.get(file.path) ?? [])]
  return from.filter((p) => p !== file.path && TEST.test(p) && world.files.has(p) && world.files.get(p)!.lines.some((l) => re.test(l))).length
}

// value: the figure to count up to, where there is one. weight: how much it is worth saying.
export function facts(file: Building, links: Links, world: World): Fact[] {
  const out: Fact[] = [], add = (kind: string, text: string, value: number | null, weight: number) => out.push({ kind, text, value, weight }), files = [...world.files.values()]
  const lines = file.lines.length, js = JS.test(file.path)
  add('lines', n(lines, 'LINE'), lines, 1)
  if (file.tower) add('floors', n(file.tower.floors.length, 'FLOOR'), file.tower.floors.length, 0.5)
  if (files.length > 2 && files.every((f) => f === file || f.lines.length < lines)) add('longest', `LONGEST FILE HERE · ${n(lines, 'LINE')}`, lines, 3)
  if (js) {
    const users = links.users.get(file.path)?.size ?? 0
    if (users) {
      add('users', `IMPORTED BY ${n(users, 'FILE')} HERE`, users, 1 + Math.min(3, users / 4))
      if (users > 1 && files.every((f) => f === file || (links.users.get(f.path)?.size ?? 0) < users)) add('most', 'MOST IMPORTED FILE HERE', null, 3.5)
    }
    if (!TEST.test(file.path) && files.some((f) => TEST.test(f.path)) && names(file).length) {
      const direct = namedIn(file, links, world)
      if (direct) add('tested', `NAMED IN ${n(direct, 'TEST FILE')}`, direct, 1.5)
      else if (!namedIn(file, links, world, true)) add('untested', 'NO TEST NAMES THIS', null, 2)
    }
  }
  const todo = file.lines.findIndex((l) => /\b(TODO|FIXME|HACK)\b/.test(l))
  if (todo >= 0) add('todo', `${/\b(TODO|FIXME|HACK)\b/.exec(file.lines[todo])![1]} ON LINE ${todo + 1}`, null, 2.5)
  if (file.born) add('born', `FIRST COMMITTED ${day(file.born)}`, null, 0.8)
  else if (file.fresh) add('new', 'NEW THIS SESSION', null, 3)
  else if (files.some((f) => f.born)) add('born', 'NO COMMIT WHEN THE SERVER STARTED', null, 2)
  return out
}
