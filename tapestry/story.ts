// Which scene each stretch of history deserves. Pure: facts in, scenes out. Nothing here is made up: every
// caption is chosen by what the commits really did, and the placard under each scene quotes them.
export const MAX_SCENES = 16
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0)
const DOC = /\.(md|mdx|txt|rst)$|(^|\/)(docs?|LICENSE|NOTICE)(\/|$)/i, TEST = /(^|\/)(tests?|e2e|__tests__|spec)\/|\.(test|spec)\.[a-z]+$/i
const CI = /(^|\/)\.github\/|(^|\/)\.gitlab|Dockerfile|(^|\/)\.circleci\//i, ART = /(^|\/)(art|assets|sprites|icons|images|design|styles)\/|\.(css|scss|png|jpe?g)$/i
const WRAP = new Set(['src', 'packages', 'apps', 'lib', 'libs', 'services', 'modules'])

export function words(n) {
  const w = ['NO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE']
  return w[n] ?? String(n)
}
// the part of the repo a set of files mostly belongs to
export function place(files, fallback) {
  const by = new Map()
  for (const f of files) {
    const p = f.path.split('/'); if (p.length < 2) continue
    let i = 0; while (i < p.length - 2 && WRAP.has(p[i])) i++
    const k = p[i].replace(/^\./, ''); if (WRAP.has(k)) continue
    by.set(k, (by.get(k) ?? 0) + f.add + f.del + 1)
  }
  const [best] = [...by].sort((a, b) => b[1] - a[1])
  const name = best && best[1] > sum(files, (f) => f.add + f.del + 1) * 0.34 ? best[0] : null
  return name ? name.replace(/[-_]+/g, ' ').toUpperCase() : fallback
}
const PLACES = { TEST: 'THE PROVING GROUND', TESTS: 'THE PROVING GROUND', DOCS: 'THE LIBRARY', GITHUB: 'THE GATE', SCRIPTS: 'THE WORKSHOP', WEB: 'THE WEB', MAIN: 'THE HEART', 'THE ART': 'THE ART' }

export function facts(c) {
  const add = sum(c.files, (f) => f.add), del = sum(c.files, (f) => f.del), born = c.files.filter((f) => f.status === 'A').length
  const died = c.files.filter((f) => f.status === 'D').map((f) => f.path)
  const share = (re) => sum(c.files.filter((f) => re.test(f.path)), (f) => f.add + f.del + 1) / Math.max(1, add + del + c.files.length)
  return { add, del, born, died, docs: share(DOC), test: share(TEST), ci: share(CI), art: share(ART) }
}
export function kind(c, f = facts(c)) {
  const s = c.subject.toLowerCase()
  if (/^revert\b/.test(s)) return 'retreat'
  if (/\bv?\d+\.\d+\.\d+\b/.test(s) && !/^(fix|chore\(deps|build\(deps)|bump /.test(s) || /^release\b|\bpublish(ed)?\b|\blaunch(ed)?\b|\bship(ped)?\b/.test(s)) return 'sail'
  if (/^(fix|bug|hotfix)\b|\bfix(es|ed)?\b|\bbug\b/.test(s)) return 'beast'
  if (c.deps > f.add && c.deps > 300) return 'host'
  if (/^ci\b/.test(s) || f.ci > 0.6) return 'watch'
  if (/^docs?\b/.test(s) || f.docs > 0.7) return 'scribe'
  if (/^test/.test(s) || f.test > 0.7) return 'shields'
  if (f.del > f.add * 1.4 && f.del > 20 || /^(remove|delete|drop)\b/.test(s)) return 'fall'
  if (/^(style|design)\b/.test(s) || f.art > 0.55) return 'dye'
  if (/^refactor\b|\brewrite\b|\bredesign\b/.test(s)) return 'reforge'
  return f.born >= 3 || f.add > 400 ? 'raise' : 'toil'
}
const WEIGHT = { sail: 6, beast: 2, retreat: 5, fall: 4, raise: 3, host: 2, watch: 2, shields: 1, scribe: 1, dye: 2, reforge: 3, toil: 1 }

// many commits become at most `n` stretches: cut at the longest silences and before releases
function stretches(commits, n) {
  if (commits.length <= n) return commits.map((c) => [c])
  const size = (c) => sum(c.files, (f) => f.add + f.del) + 40
  const cuts = commits.map((c, i) => ({ i, score: i ? Math.log(1 + c.at - commits[i - 1].at) + Math.log(size(c)) * 1.6 + (kind(c) === 'sail' ? 12 : 0) : -1 })).slice(1)
  const at = cuts.sort((a, b) => b.score - a.score).slice(0, n - 1).map((c) => c.i).sort((a, b) => a - b)
  return [0, ...at].map((from, k) => commits.slice(from, at[k] ?? commits.length))
}

export function story({ name, commits }) {
  const title = name.replace(/[-_](release|main|master)$/i, '').replace(/[-_]+/g, ' ').toUpperCase()
  if (!commits.length) return { title, scenes: [{ kind: 'empty', caption: 'HERE NOTHING HAS YET BEEN DONE', commits: [], files: [], fallen: [], seed: 1 }] }
  const groups = stretches(commits, MAX_SCENES)
  const scenes = groups.map((g) => {
    const lead = [...g].sort((a, b) => { const fa = facts(a), fb = facts(b); return WEIGHT[kind(b, fb)] * Math.log(20 + fb.add + fb.del) - WEIGHT[kind(a, fa)] * Math.log(20 + fa.add + fa.del) })[0]
    const all = g.flatMap((c) => c.files), f = { add: sum(all, (x) => x.add), del: sum(all, (x) => x.del), born: all.filter((x) => x.status === 'A').length }
    const seen = new Map(); for (const x of all) { const o = seen.get(x.path) ?? { path: x.path, add: 0, del: 0 }; o.add += x.add; o.del += x.del; seen.set(x.path, o) }
    const files = [...seen.values()].sort((a, b) => b.add + b.del - a.add - a.del)
    return { kind: kind(lead), lead, commits: g, files, add: f.add, del: f.del, born: f.born, deps: sum(g, (c) => c.deps), fallen: all.filter((x) => x.status === 'D').map((x) => x.path.split('/').pop()), night: lead.hour >= 22 || lead.hour < 5, author: lead.author.toUpperCase(), seed: parseInt(lead.hash.slice(0, 7), 16) || 1 }
  })
  // the greatest single deed gets the comet
  const great = scenes.reduce((a, b) => (b.add + b.del > a.add + a.del ? b : a))
  if (scenes.length > 3) great.comet = true
  const told = new Map()
  let builds = 0
  scenes.forEach((s, i) => {
    const g = s.commits, solid = s.lead.files.filter((x) => !TEST.test(x.path) && !DOC.test(x.path)), p = place(s.kind === 'shields' || !solid.length ? s.lead.files : solid, title), P = PLACES[p] ?? (p === title ? p : 'THE ' + p), who = s.author
    const nth = told.get(s.kind + P) ?? 0; told.set(s.kind + P, nth + 1)
    const pick = (...a) => a[nth % a.length]
    const ver = s.lead.subject.match(/\bv?(\d+\.\d+(\.\d+)?)\b/)?.[1]
    const line = {
      sail: () => (ver ? `HERE ${title} ${ver} SETS SAIL` : pick(`HERE ${P} SETS SAIL`, `HERE ANOTHER FLEET PUTS OUT`)),
      beast: () => (s.add + s.del < 40 ? pick(`HERE ${who} SLAYS A SMALL BUT WICKED BEAST`, `HERE ANOTHER SMALL BEAST MEETS ITS END`) : pick(`HERE ${who} GIVES BATTLE TO A FAULT IN ${P}`, `HERE THE BEAST RETURNS TO ${P}`)),
      retreat: () => `HERE ${who} THINKS BETTER OF IT AND RIDES BACK`,
      fall: () => pick(`HERE ${P} IS LAID LOW`, `HERE MUCH IS TORN DOWN`),
      raise: () => pick(`HERE ${P} IS RAISED`, `HERE ${P} GROWS MIGHTY`, `HERE THEY BUILD AGAIN AT ${P}`),
      host: () => `HERE A GREAT HOST OF STRANGERS COMES ASHORE`,
      watch: () => pick(`HERE WATCHMEN ARE POSTED AT THE GATE`, `HERE THE WATCH IS CHANGED`),
      shields: () => pick(`HERE ${P} IS PUT TO THE TEST`, `HERE THE SHIELD WALL HOLDS`),
      scribe: () => pick(`HERE ALL IS WRITTEN DOWN`, `HERE THE SCRIBE TAKES UP HIS PEN AGAIN`),
      dye: () => pick(`HERE ${P} IS GIVEN ITS COLOURS`, `HERE ${P} IS MADE FAIR`),
      reforge: () => `HERE ${P} IS BROKEN AND FORGED ANEW`,
      toil: () => pick(`HERE ${who} LABOURS AT ${P}`, `HERE THE WORK GOES ON`, `HERE ${who} RIDES TO ${P}`),
    }[s.kind]()
    const days = i ? Math.floor((g[0].at - groups[i - 1].at(-1).at) / 86400) : 0
    if (s.kind === 'raise') s.turn = builds++
    s.caption = i === 0 ? `HERE ${who} BREAKS THE GROUND OF ${title}` : days >= 2 ? `AFTER ${words(days)} DAYS ${line.replace(/^HERE /, '')}` : s.night ? `BY NIGHT ${line.replace(/^HERE /, '')}` : line
  })
  return { title, scenes }
}

export function placard(s) {
  if (!s.lead) return null
  const d = new Date(s.lead.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const n = s.commits.length
  return { subject: s.lead.subject, detail: `${d}, ${String(s.lead.hour).padStart(2, '0')}h  ·  ${s.lead.hash}${n > 1 ? ` and ${n - 1} more` : ''}  ·  +${s.add.toLocaleString('en')}  -${s.del.toLocaleString('en')} lines` }
}
