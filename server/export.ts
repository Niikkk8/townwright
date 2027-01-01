// One html file: the built page plus a gzipped recording. No server, no network.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { isDenied, maskLines } from './deny.ts'
import type { AgentMessage, EditMessage, GoneMessage, LeaveMessage, RepoFile } from '../types/protocol.ts'
const DIST = fileURLToPath(new URL('../dist-model/', import.meta.url))
// A recording may be old, edited or made by an earlier version, so everything is checked again here and only known fields are kept.
type Unknown<T> = { [K in keyof T]?: unknown }
type Line = Unknown<Omit<AgentMessage & EditMessage & GoneMessage & LeaveMessage, 'hunks'>> & { t?: unknown; hunks?: Unknown<EditMessage['hunks'][number]>[] }
type First = { type?: unknown; name?: unknown; files?: (Unknown<RepoFile>)[]; agents?: Line[] }
const S = (v: unknown) => (typeof v === 'string' ? v : null), N = (v: unknown) => (Number.isFinite(v) ? v as number : 0), show = (p: unknown): p is string => typeof p === 'string' && !isDenied(p), text = (l: unknown, p: string) => maskLines((Array.isArray(l) ? l : []).map(String), p)
const agent = (m: Line) => ({ id: S(m.id), kind: S(m.kind), state: S(m.state), path: show(m.path) ? m.path : null, ...(show(m.soon) ? { soon: m.soon } : {}) })
export function clean(m: Line | null | undefined) {
  const t = N(m?.t), path = m?.path
  if (m?.type === 'agent') return { t, type: 'agent', ...agent(m) }
  if (m?.type === 'leave') return { t, type: 'leave', id: S(m.id) }
  if (m?.type === 'gone' && show(path)) return { t, type: 'gone', path, by: S(m.by) }
  if (m?.type === 'edit' && show(path)) return { t, type: 'edit', path, by: S(m.by), created: !!m.created, bulk: !!m.bulk, total: N(m.total), hunks: (m.hunks ?? []).map((h) => ({ at: N(h.at), del: N(h.del), add: text(h.add, path) })) }
  return null
}
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'">` // the page cannot call out, whatever is in it
export function exportPage(tape: string, out: string) {
  let first: First | undefined, rest: Line[]; try { const b = readFileSync(tape); [first, ...rest] = (tape.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch (e) { throw new Error((e as NodeJS.ErrnoException).code === 'ENOENT' ? `No file at ${tape}` : `${tape} is not a recording`) }
  if (first?.type !== 'town' || !Array.isArray(first.files)) throw new Error(`${tape} is not a recording`)
  const town = { type: 'town', v: 1, name: S(first.name) ?? 'repo', files: first.files.filter((f) => show(f.path)).map((f) => ({ path: f.path, lines: text(f.lines, f.path as string), ...(N(f.born) > 0 ? { born: N(f.born) } : {}) })), agents: (first.agents ?? []).map(agent) }, events = rest.map(clean).filter(Boolean)
  const data = gzipSync(JSON.stringify({ town, events }), { level: 9 }).toString('base64')
  const js = readFileSync(DIST + 'city.js', 'utf8').replaceAll('</script', '<\\/script')
  const photos = Object.fromEntries(readdirSync(DIST + 'city').filter((f) => /\.(jpg|bin)$/.test(f)).map((f) => [f, `data:${f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream'};base64,${readFileSync(DIST + 'city/' + f).toString('base64')}`]))
  const html = readFileSync(DIST + 'city.html', 'utf8')
    .replace(/<meta charset[^>]*>/i, (m) => m + CSP)
    .replace('<script src="/city.js"></script>', () => `<script type="application/gzip" id="tape">${data}</script>\n<script>window.MATS=${JSON.stringify(photos)}</script>\n<script>${js}</script>`)
  writeFileSync(out, html)
  return { file: path.resolve(out), bytes: Buffer.byteLength(html), events: events.length, files: town.files.length }
}
