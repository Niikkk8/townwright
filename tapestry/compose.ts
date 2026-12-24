// Lays each scene out on its length of linen. Height is 900 units: border, words, deed, border.
import { Cloth, WOOL as W, rng } from './stitch.ts'
import { width, wrap, write } from './letters.ts'
import * as F from './figures.ts'

export const H = 900
const TOP = 128, BOTTOM = 772, GROUND = 738
const WIDTHS = { raise: 1420, sail: 1560, beast: 1340, retreat: 1100, fall: 1320, host: 1360, watch: 1120, shields: 1200, scribe: 1100, dye: 1220, reforge: 1120, toil: 1180, empty: 1400, title: 1560, end: 1400 }

function borders(c, w, scene, seed) {
  c.span(0, 0.5, () => {
    for (const [y, col] of [[TOP - 12, W.teal], [TOP, W.red], [BOTTOM, W.red], [BOTTOM + 12, W.teal]]) c.line([[0, y], [w / 2, y + 1], [w, y]], col, 5)
  })
  const fallen = scene?.fallen ?? [], r = rng(seed)
  c.span(0.05, 0.9, () => {
    let k = seed % 5
    for (let x = 70; x < w - 120; x += 236, k++) {
      const col = [W.teal, W.red, W.ochre, W.blue, W.sage][k % 5], col2 = [W.ochre, W.green, W.red, W.teal][k % 4]
      const star = scene?.comet && x > w * 0.42 && x < w * 0.98
      if (!star) F.bars(c, x, 30, 100, [col, col2])
      if (!fallen.length) F.bars(c, x, 798, 866, [col2, col])
      const face = k % 2 ? -1 : 1
      if (x + 190 < w - 40) {
        if (!star && !(scene?.comet && x > w * 0.3 && x < w * 0.98)) (k % 3 ? F.bird : F.lion)(c, x + 140 + r() * 14, 86, face, col)
        if (!fallen.length) (k % 3 ? F.lion : F.bird)(c, x + 140 + r() * 14, 850, -face, col2)
      }
    }
  })
  // the lower border holds what was deleted
  if (fallen.length) c.span(0.45, 0.95, () => {
    const room = Math.max(1, Math.floor((w - 80) / 340)), show = fallen.slice(0, room)
    show.forEach((name, i) => F.fallen(c, 120 + i * 340, 864, name, i))
    if (fallen.length > show.length) write(c, `AND ${fallen.length - show.length} MORE`, w - 130, 840, 18, W.ink)
  })
}

function words(c, text, w) {
  let size = 46, lines = wrap(text, size, w - 260)
  if (lines.length > 2) { size = 38; lines = wrap(text, size, w - 180) }
  c.span(0.02, 0.62, () => lines.forEach((l, i) => write(c, l, w / 2, 166 + i * (size + 24), size, i ? W.red : W.blue, { w: size * 0.14 })))
  return 166 + lines.length * (size + 24)
}

// the names of the files that mattered, sewn over the deed like the names over men's heads
function names(c, files, w, y) {
  const list = files.slice(0, 3).map((f) => f.path.split('/').pop().toUpperCase().slice(0, 22))
  if (!list.length) return
  const size = 19, gap = 70, total = list.reduce((s, t) => s + width(t, size), 0) + gap * (list.length - 1)
  c.span(0.55, 0.92, () => { let x = w / 2 - total / 2; list.forEach((t, i) => { write(c, t, x, y, size, W.ink, { centre: false, w: 2.8 }); x += width(t, size) + gap; if (i < list.length - 1) write(c, '·', x - gap / 2, y, size, W.red, { w: 4 }) }) })
}

function ground(c, w, seed) {
  const r = rng(seed + 9)
  c.span(0, 0.35, () => {
    const pts = []
    for (let x = 30; x <= w - 30; x += 90) pts.push([x, GROUND + 6 + r() * 10])
    c.line(F.curve(pts, 6), W.green, 6)
    for (let x = 80; x < w - 80; x += 130 + r() * 120) c.line([[x, GROUND + 26], [x + 26, GROUND + 20], [x + 58, GROUND + 27]], W.ochre, 4.5)
  })
}

const DEEDS = {
  raise(c, s, w) {
    if (s.turn % 2) return DEEDS.hall(c, s, w)
    const towers = Math.max(1, Math.min(5, Math.ceil((s.born || 1) / 8)))
    const half = 90 + towers * 34 + 60, cx = w * 0.55
    c.span(0.06, 0.72, () => F.castle(c, cx, GROUND, { towers, seed: s.seed % 97 }), true)
    c.span(0.73, 0.82, () => F.flag(c, cx - 30, 410 - Math.min(3, towers) * 8, { col: W.red }), true)
    c.span(0.3, 0.98, () => {
      F.man(c, cx - half - 130, GROUND, { pose: 'carry', prop: 'stone', tunic: W.ochre, hose: W.blue }); F.man(c, cx - half - 10, GROUND, { pose: 'carry', prop: 'stone', tunic: W.teal, hose: W.red, hat: 'cap' })
      F.man(c, Math.min(w - 150, cx + half + 80), GROUND, { pose: 'strike', prop: 'hammer', face: -1, tunic: W.red, hose: W.sage })
      if (s.add > 1500) F.stones(c, 70, GROUND, 6, s.seed)
    })
  },
  hall(c, s, w) {
    const cx = w * 0.48, bays = Math.max(3, Math.min(6, Math.ceil((s.born || 1) / 7)))
    c.span(0.06, 0.7, () => F.hall(c, cx, GROUND, { bays, seed: s.seed % 89 }), true)
    c.span(0.45, 0.98, () => {
      const edge = cx + bays * 46 + 24
      F.ladder(c, edge + 62, GROUND, edge - 6, GROUND - 238); F.man(c, edge + 50, GROUND - 62, { s: 0.9, pose: 'strike', prop: 'hammer', face: -1, tunic: W.red, hose: W.sage })
      F.man(c, cx - bays * 46 - 110, GROUND, { pose: 'carry', prop: 'stone', tunic: W.teal, hose: W.ochre, hat: 'cap' }); F.man(c, Math.min(w - 140, edge + 190), GROUND, { pose: 'point', face: -1, tunic: W.ochre, hose: W.blue })
    })
  },
  sail(c, s, w) {
    c.span(0.04, 0.55, () => F.ship(c, w * 0.6, GROUND - 6, { s: 1.22, sail: W.red, crew: 5, seed: s.seed % 11 }), true)
    c.span(0.35, 0.8, () => F.ship(c, w * 0.22, GROUND - 40, { s: 0.82, sail: W.teal, band: W.red, crew: 3, seed: s.seed % 7 }))
    c.span(0.55, 0.92, () => F.ship(c, w * 0.9, GROUND - 92, { s: 0.55, sail: W.ochre, crew: 3, seed: s.seed % 5 }))
    c.span(0.2, 0.99, () => { for (let row = 0; row < 3; row++) { const pts = []; for (let x = 40 + row * 30; x <= w - 40; x += 34) pts.push([x, GROUND - 2 + row * 11 + ((x / 34) % 2 ? 7 : -3)]); c.line(F.curve(pts, 4), [W.blue, W.teal, W.blue][row], 6) } })
  },
  beast(c, s, w) {
    const small = s.add + s.del < 40, size = small ? 0.95 : 1.5
    c.span(0.06, 0.6, () => F.beast(c, w * 0.66, GROUND, { s: size, face: -1 }), true)
    c.span(0.35, 0.8, () => {
      F.horse(c, w * 0.25, GROUND - 6, { coat: W.ochre, mane: W.brown, s: 0.98, rider: { pose: 'thrust', prop: 'lance', tunic: W.teal, hose: W.red, hat: 'helm' } })
    }, true)
    c.span(0.62, 0.95, () => { F.man(c, w * 0.095, GROUND, { pose: 'strike', prop: 'sword', tunic: W.red, hose: W.blue, hat: 'helm' }); F.shield(c, w * 0.095 + 40, GROUND - 90, { main: W.sage, device: s.seed }) })
  },
  retreat(c, s, w) {
    c.span(0.06, 0.8, () => F.horse(c, w * 0.5, GROUND - 4, { face: -1, coat: W.sage, mane: W.blue, s: 1.15, rider: { pose: 'point', tunic: W.red, hose: W.teal, hat: 'cap' } }), true)
    c.span(0.4, 0.95, () => { F.man(c, w * 0.82, GROUND, { pose: 'cheer', face: -1, tunic: W.ochre, hose: W.blue }) })
  },
  fall(c, s, w) {
    c.span(0.05, 0.6, () => {
      // a tower going over
      const a = 0.42, px = w * 0.52, py = GROUND - 14, R = (p) => p.map(([x, y]) => [px + x * Math.cos(a) - y * Math.sin(a), py + x * Math.sin(a) + y * Math.cos(a)])
      c.shape(R([[-60, 0], [-60, -250], [60, -250], [60, 0]]), W.rose, a, W.ink, { couch: 22 })
      c.shape(R([[-74, -250], [0, -336], [74, -250]]), W.blue, 1, W.ink)
      for (const yy of [-190, -110]) c.shape(R([[-12, yy + 36], [-12, yy + 8], [0, yy], [12, yy + 8], [12, yy + 36]]), W.ink, 1.57, W.ink, { couch: 0 })
      c.line(R([[-58, -150], [-10, -128], [-34, -96], [20, -70]]), W.ink, 5)
    }, true)
    c.span(0.45, 0.9, () => { F.stones(c, w * 0.64, GROUND, 7, s.seed); F.stones(c, w * 0.79, GROUND, 2, s.seed + 1); F.man(c, w * 0.2, GROUND, { pose: 'cheer', tunic: W.teal, hose: W.red }); F.man(c, w * 0.9, GROUND, { pose: 'walk', tunic: W.ochre, hose: W.blue }) })
  },
  host(c, s, w) {
    c.span(0.05, 0.6, () => F.ship(c, w * 0.28, GROUND - 6, { s: 1.05, sail: W.sage, crew: 6, seed: s.seed % 9 }), true)
    c.span(0.35, 0.95, () => {
      for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) {
        const x = w * 0.53 + i * 98 + row * 46, y = GROUND - 150 + row * 76
        if (x > w - 90) continue
        c.line([[x + 26, y + 30], [x + 34, y - 112]], W.brown, 5); c.shape([[x + 35, y - 130], [x + 41, y - 110], [x + 28, y - 112]], W.teal, 1.5, W.ink, { couch: 0 })
        F.head(c, x, y, { face: -1, tunic: [W.red, W.ochre, W.teal, W.sage][(i + row) % 4], helm: (i + row * 2) % 4 > 0 })
      }
      for (let i = 0; i < 5; i++) F.shield(c, w * 0.53 + i * 98 + 92, GROUND - 36, { s: 0.75, main: [W.ochre, W.red, W.teal][i % 3], device: i + s.seed })
    })
    if (s.deps) c.span(0.6, 0.98, () => write(c, `${s.deps.toLocaleString('en').replace(/,/g, '.')} LINES OF THEM`, w * 0.73, 392, 22, W.ink, { w: 3.2 }))
  },
  watch(c, s, w) {
    c.span(0.05, 0.62, () => F.gate(c, w * 0.5, GROUND), true)
    c.span(0.4, 0.97, () => { F.man(c, w * 0.29, GROUND, { pose: 'stand', prop: 'spear', tunic: W.teal, hose: W.red, hat: 'helm' }); F.man(c, w * 0.71, GROUND, { pose: 'stand', prop: 'spear', face: -1, tunic: W.red, hose: W.blue, hat: 'helm' }); F.shield(c, w * 0.29 - 34, GROUND - 92, { main: W.ochre, device: 0 }); F.shield(c, w * 0.71 + 34, GROUND - 92, { main: W.ochre, device: 0 }); F.man(c, w * 0.11, GROUND, { pose: 'point', tunic: W.sage, hose: W.ochre }) })
  },
  shields(c, s, w) {
    const n = 5
    c.span(0.06, 0.7, () => { for (let i = 0; i < n; i++) F.man(c, w * 0.2 + i * 108, GROUND, { pose: 'stand', prop: 'spear', tunic: [W.teal, W.red, W.ochre, W.sage, W.blue][i], hose: [W.red, W.blue, W.teal][i % 3], hat: 'helm' }) }, true)
    c.span(0.45, 0.98, () => { for (let i = 0; i < n; i++) F.shield(c, w * 0.2 + i * 108 + 40, GROUND - 92, { s: 1.35, main: [W.red, W.ochre, W.teal, W.buff, W.rose][i], device: i + s.seed }) })
    c.span(0.7, 0.99, () => { for (let i = 0; i < 4; i++) { const x = w * 0.82 + i * 14, y = 420 + i * 56; c.line([[x + 90, y - 22], [x, y]], W.brown, 4.5); c.shape([[x - 16, y + 4], [x + 3, y - 9], [x + 6, y + 6]], W.blue, 0.3, W.ink, { couch: 0 }) } })
  },
  scribe(c, s, w) {
    c.span(0.06, 0.75, () => { c.shape([[w * 0.27 - 46, GROUND], [w * 0.27 - 46, GROUND - 150], [w * 0.27 - 30, GROUND - 160], [w * 0.27 - 26, GROUND - 62], [w * 0.27 + 34, GROUND - 62], [w * 0.27 + 34, GROUND]], W.brown, 1.57); F.man(c, w * 0.27, GROUND, { s: 1.12, pose: 'sit', prop: 'quill', tunic: W.blue, hose: W.red }) }, true)
    c.span(0.2, 0.85, () => F.scroll(c, w * 0.52, GROUND, { s: 1.35 }), true)
    c.span(0.65, 0.98, () => F.man(c, w * 0.8, GROUND, { pose: 'point', face: -1, tunic: W.ochre, hose: W.teal, hat: 'cap' }))
  },
  dye(c, s, w) {
    c.span(0.05, 0.6, () => F.washing(c, w * 0.42, GROUND, w * 0.48, s.seed), true)
    c.span(0.35, 0.95, () => { F.vat(c, w * 0.29, GROUND, W.red); F.vat(c, w * 0.11, GROUND, W.blue); F.man(c, w * 0.205, GROUND, { pose: 'thrust', tunic: W.sage, hose: W.ochre, hat: 'cap' }); c.line([[w * 0.205 + 42, GROUND - 150], [w * 0.29 + 6, GROUND - 58]], W.brown, 7) })
  },
  reforge(c, s, w) {
    c.span(0.05, 0.6, () => F.anvil(c, w * 0.52, GROUND), true)
    c.span(0.3, 0.95, () => { F.man(c, w * 0.34, GROUND, { pose: 'strike', prop: 'hammer', tunic: W.red, hose: W.blue }); F.man(c, w * 0.79, GROUND, { pose: 'thrust', face: -1, tunic: W.teal, hose: W.ochre, hat: 'cap' }); c.line([[w * 0.79 - 66, GROUND - 130], [w * 0.52 + 30, GROUND - 90]], W.ink, 6) })
  },
  toil(c, s, w) {
    c.span(0.06, 0.65, () => F.horse(c, w * 0.62, GROUND - 4, { coat: [W.blue, W.ochre, W.sage, W.rose][s.seed % 4], mane: W.red, rider: { pose: 'point', tunic: W.teal, hose: W.ochre, hat: s.seed % 2 ? 'cap' : null } }), true)
    c.span(0.35, 0.96, () => { F.man(c, w * 0.17, GROUND, { pose: 'carry', prop: 'stone', tunic: W.red, hose: W.blue }); F.man(c, w * 0.32, GROUND, { pose: 'walk', tunic: W.ochre, hose: W.teal, hat: 'cap' }) })
  },
  empty(c, s, w) { c.span(0.2, 0.9, () => { F.tree(c, w * 0.3, GROUND, 1); F.man(c, w * 0.6, GROUND, { pose: 'sit', tunic: W.teal }) }, true) },
}

export function scene(s, i) {
  const c = new Cloth(s.seed + i), w = WIDTHS[s.kind]
  borders(c, w, s, s.seed)
  ground(c, w, s.seed)
  const under = words(c, s.caption, w)
  DEEDS[s.kind](c, s, w)
  if (s.night) c.span(0.5, 0.9, () => F.moon(c, 76, under + 44, 3))
  if (s.comet) { c.span(0.62, 0.95, () => F.comet(c, w * 0.62, 66, 1.05), true); c.span(0.8, 0.99, () => { F.man(c, w * 0.415, GROUND - 4, { s: 0.85, pose: 'point', tunic: W.sage, hose: W.red }); write(c, 'THEY MARVEL AT THE STAR', w * 0.62 + 56, 56, 22, W.ink, { w: 3, centre: false }) }) }
  if (s.files?.length && !['sail', 'host'].includes(s.kind)) names(c, s.files, w, under + 18)
  c.span(0.1, 0.55, () => F.tree(c, w - 68, GROUND + 4, i, 1.06))
  c.s.sort((a, b) => a.t - b.t)
  return { w, stitches: c.s, night: !!s.night }
}

export function titleScene(title, count) {
  const c = new Cloth(7), w = WIDTHS.title
  borders(c, w, null, 3); ground(c, w, 3)
  for (const st of c.s) st.t = -1 // the cloth is already hung and ruled, so the very first frame says what this is
  c.span(-1, -0.5, () => write(c, 'HERE BEGINS THE TAPESTRY OF', w / 2, 208, 40, W.red, { w: 5.5 }), true)
  const big = Math.min(120, 1030 / width(title, 1))
  c.span(0.03, 0.62, () => write(c, title, w / 2, 378 - big / 2, big, W.blue, { w: big / 8 }), true)
  c.span(0.6, 0.85, () => write(c, `AS TOLD BY ITS ${count} COMMIT${count === 1 ? '' : 'S'}`, w / 2, 486, 30, W.ink, { w: 4 }))
  c.span(0.45, 0.95, () => { F.tree(c, 150, GROUND, 0, 1.2); F.tree(c, w - 160, GROUND, 1, 1.2); F.lion(c, w / 2 - 90, GROUND - 56, 1, W.red); F.lion(c, w / 2 + 90, GROUND - 56, -1, W.teal); F.man(c, 340, GROUND, { pose: 'point', tunic: W.ochre, hose: W.blue, hat: 'cap' }); F.man(c, w - 340, GROUND, { pose: 'point', face: -1, tunic: W.teal, hose: W.red }) })
  c.s.sort((a, b) => a.t - b.t)
  return { w, stitches: c.s }
}

// the old cloth has lost its ending. This one has not reached it.
export function endScene(name) {
  const c = new Cloth(11), w = WIDTHS.end
  c.span(0, 0.3, () => { for (const [y, col] of [[TOP - 12, W.teal], [TOP, W.red]]) c.line([[0, y], [w * 0.64, y]], col, 5); for (const [y, col] of [[BOTTOM, W.red], [BOTTOM + 12, W.teal]]) c.line([[0, y], [w * 0.55, y]], col, 5); c.line([[30, GROUND + 8], [w * 0.3, GROUND + 14], [w * 0.52, GROUND + 6]], W.green, 6) })
  c.span(0.05, 0.6, () => { write(c, 'HERE THE THREAD RUNS OUT', w * 0.45, 190, 48, W.blue, { w: 6.6 }); write(c, 'THE TALE GOES ON', w * 0.45, 272, 40, W.red, { w: 5.6 }) }, true)
  c.span(0.5, 0.9, () => { F.man(c, w * 0.2, GROUND, { pose: 'sit', tunic: W.teal, hose: W.red }); c.shape([[w * 0.2 - 44, GROUND - 52], [w * 0.2 + 16, GROUND - 52], [w * 0.2 + 16, GROUND], [w * 0.2 - 44, GROUND]], W.brown, 1.57) }, true)
  // a horse only half sewn, and the man who will ride it still only drawn
  const later = new Cloth(5)
  later.span(0, 1, () => { F.horse(later, w * 0.61, GROUND - 4, { coat: W.ochre, mane: W.brown, s: 1.1 }); F.man(later, w * 0.83, GROUND, { pose: 'walk', face: -1 }); F.tree(later, w * 0.94, GROUND + 4, 2) })
  const sewn = (st) => st.x1 < w * 0.6 && st.x2 < w * 0.605
  c.span(0.65, 0.93, () => { for (const st of later.s) if (sewn(st)) c.group.push(st) }, true)
  c.s.sort((a, b) => a.t - b.t)
  // the drawing the needle has not yet reached
  const under = [...later.s.filter((st) => !sewn(st) && st.w > 2.5 && st.w < 5).map((st) => [[st.x1, st.y1], [st.x2, st.y2]]), [[w * 0.64, TOP - 12], [w - 40, TOP - 12]], [[w * 0.64, TOP], [w - 70, TOP]], [[w * 0.55, BOTTOM], [w - 180, BOTTOM]], [[w * 0.55, BOTTOM + 12], [w - 140, BOTTOM + 12]]]
  return { w, stitches: c.s, under }
}
