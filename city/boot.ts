// Turns what the server (or a recording) says into the plan of a city: files, folders, who uses whom, and empty plots for files to come.
import { live, tapeIn } from '../web/feed.ts'
import { folders } from '../stage/folders.ts'
import { graph } from '../stage/links.ts'
const MOST = 2500 // more buildings than this and a laptop cannot draw it
export const uses = (files) => { const g = graph(new Map(files.filter((f) => !f.plot).map((f) => [f.path, f]))); return [...g].flatMap(([a, s]) => [...s].map((b) => [a, b])) }
export async function boot() {
  const tape = await tapeIn(document), early = []; let town = tape?.town, on = null, lost = () => {}
  if (!town) town = await new Promise((ok) => { let had = false, broke = false; live({ message: (m) => { if (m.type !== 'town') return on ? on(m) : early.push(m); if (!had) { had = true; ok(m) } else if (broke) location.reload() }, lost: () => { broke = had; lost(true) }, found: () => lost(false) }) })
  let list = town.files; const left = Math.max(0, list.length - MOST); if (left) list = [...list].sort((a, b) => b.lines.length - a.lines.length).slice(0, MOST)
  const at = folders(list.map((f) => f.path)), files = list.map((f) => ({ path: f.path, name: f.path.split('/').at(-1), folder: at.get(f.path), n: f.lines.length, lines: f.lines })), count = new Map()
  if (!files.length) files.push({ path: 'README', name: 'nothing here yet', folder: '', n: 1, lines: [''] })
  for (const f of files) count.set(f.folder, (count.get(f.folder) ?? 0) + 1)
  let k = 0; for (const [folder, n] of count) for (let i = 0; i < Math.min(5, 1 + Math.round(n * 0.07)); i++) files.push({ path: `\0plot${k++}`, name: '', folder, n: 130, lines: [], plot: true })
  return { name: town.name, root: town.root ?? null, start: typeof town.start === 'string' ? town.start : null, files, links: uses(files), agents: town.agents ?? [], events: tape?.events ?? null, left, listen: (f, l) => { on = f; lost = l; early.splice(0).forEach(f) } }
}
const inline = (k) => window.MATS?.[k]
export const matUrl = (k) => inline(k) ?? '/city/' + k
export const matBytes = async (k) => (inline(k) ? Uint8Array.from(atob(inline(k).split(',')[1]), (c) => c.charCodeAt(0)) : new Uint8Array(await (await fetch('/city/' + k)).arrayBuffer()))
