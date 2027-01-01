// Turns what the server (or a recording) says into the plan of a city: files, folders, who uses whom, and empty plots for files to come.
import { live, tapeIn } from '../web/feed.ts'
import { folders } from '../stage/folders.ts'
import { graph } from '../stage/links.ts'
import type { LiveMessage, RepoFile, TownMessage } from '../types/protocol.ts'
import type { Plan, Planned } from './types.ts'
const MOST = 2500 // more buildings than this and a laptop cannot draw it
export const uses = (files: Planned[]) => { const g = graph(new Map(files.filter((f) => !f.plot).map((f) => [f.path, f]))); return [...g].flatMap(([a, s]) => [...s].map((b): [string, string] => [a, b])) }
export async function boot(): Promise<Plan> {
  const tape = await tapeIn(document), early: LiveMessage[] = []; let town = tape?.town, on: ((m: LiveMessage) => void) | null = null, lost: (gone: boolean) => void = () => {}
  if (!town) town = await new Promise<TownMessage>((ok) => { let had = false, broke = false; live({ message: (m) => { if (m.type !== 'town') return on ? on(m) : early.push(m); if (!had) { had = true; ok(m) } else if (broke) location.reload() }, lost: () => { broke = had; lost(true) }, found: () => lost(false) }) })
  let list: RepoFile[] = town.files; const left = Math.max(0, list.length - MOST); if (left) list = [...list].sort((a, b) => b.lines.length - a.lines.length).slice(0, MOST)
  const at = folders(list.map((f) => f.path)), files: Planned[] = list.map((f) => ({ path: f.path, name: f.path.split('/').at(-1)!, folder: at.get(f.path)!, n: f.lines.length, lines: f.lines })), count = new Map<string, number>()
  if (!files.length) files.push({ path: 'README', name: 'nothing here yet', folder: '', n: 1, lines: [''] })
  for (const f of files) count.set(f.folder, (count.get(f.folder) ?? 0) + 1)
  // where most folders hold a file or two, an empty plot in each would be half the city: then only every fourth of those gets one
  const tiny = [...count.values()].filter((n) => n < 3).length, thin = count.size > 8 && tiny > count.size * 0.6; let k = 0, nth = 0
  for (const [folder, n] of count) { const none = thin && n < 3 && nth++ % 4, most = none ? 0 : Math.min(5, 1 + Math.round(n * 0.07)); for (let i = 0; i < most; i++) files.push({ path: `\0plot${k++}`, name: '', folder, n: 130, lines: [], plot: true }) }
  return { name: town.name, root: town.root ?? null, start: typeof town.start === 'string' ? town.start : null, files, links: uses(files), agents: town.agents ?? [], events: tape?.events ?? null, left, listen: (f, l) => { on = f; lost = l; early.splice(0).forEach(f) } }
}
const inline = (k: string) => (window as { MATS?: Record<string, string> }).MATS?.[k] // in a recording the pictures are inside the page
export const matUrl = (k: string) => inline(k) ?? '/city/' + k
export const matBytes = async (k: string) => (inline(k) ? Uint8Array.from(atob(inline(k)!.split(',')[1]!), (c) => c.charCodeAt(0)) : new Uint8Array(await (await fetch('/city/' + k)).arrayBuffer()))
