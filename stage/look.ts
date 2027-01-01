// The art direction. ?look=day | model | neon picks one; the rest of the code only reads from here.
import type { BlockKind } from './types.ts'

/** Colours of code: text, comment, string, keyword, number, call, type. */
type Ink = string[]
/** An opened floor: what it is made of and written with. */
export interface Sheet {
  paper: string
  title: string
  dim: string
  number: string
  ink: Ink
  fresh?: string // r, g, b behind a new line
  freshNumber?: string
}
export interface Look extends Sheet {
  face: string
  draft: number // 1: drawn, not built
  sheet: Sheet | null
  accents: string[] // one for each folder
  sky: string[] // low, high, glow
  aurora: number
  stars: number
  sun: number
  fog: string
  ground: string[] // base, grid, sweep
  slab: [colour: string, strength: number]
  mirror: number
  wall: string
  tint: number
  muted: string
  rough: number
  metal: number
  windows: number
  edges: string | null
  toon: number
  studs: number
  plate: [tall: number, colour: string | number] | null // a number darkens the folder's own colour
  floor: number // which pattern, see GROUND in life.ts
  floorY: number
  planet: number
  hemi: [sky: string, ground: string, strength: number]
  key: [colour: string, strength: number, from: [number, number, number]]
  env: number
  shadows: number
  bloom: number
  exposure: number
  weather?: number
}
/** What only the drawing has. */
export interface Blueprint {
  blue: string
  blueDeep: string
  roof: string
  line: string
  line2: string
  line3: string
  cotton: string
  navy: string
  red: string
  redInk: string
  gold: string
  mint: string
  desk: string
  wash: Record<BlockKind, string>
}

const NIGHT_INK = ['#dbe3f2', '#6f809c', '#b9e48b', '#c99cff', '#ffa977', '#86b4ff', '#62dccb']
const night: Look = {
  face: 'Familjen Grotesk', draft: 0, sheet: null,
  accents: ['#2dd4a7', '#a78bfa', '#60a5fa', '#f472b6', '#fbbf24', '#a3e635', '#fb7185', '#38bdf8'],
  paper: '#0c1220', title: '#f2f5fb', dim: '#7f8da8', number: '#4d5b76', ink: NIGHT_INK,
  sky: ['#1a1738', '#05070f', '#331a57'], aurora: 1, stars: 1, sun: 0, fog: '#110f26',
  ground: ['#070b15', '#0d162b', '#14284f'], slab: ['#0a0f1c', 0.965], mirror: 0.06,
  wall: '#141c2e', tint: 0.3, muted: '#3a4560', rough: 0.5, metal: 0.3, windows: 1,
  edges: null, toon: 0, studs: 0, plate: null, floor: 0, floorY: 0, planet: 0,
  hemi: ['#000000', '#000000', 0], key: ['#dbe6ff', 1.6, [-4, 9, 7]], env: 0.55, shadows: 0, bloom: 0, exposure: 1,
}
const looks: Record<string, Look & Partial<Blueprint>> = {
  night,
  // bright toy bricks on baseplates, studs on every roof
  toy: { ...night,
    accents: ['#e3242b', '#0a69c7', '#f6c500', '#1f9d4c', '#f57c00', '#7b3fbf', '#e84a8a', '#00a3a3'],
    sky: ['#d8f0ff', '#54a9ee', '#ffffff'], aurora: 0, stars: 0, sun: 0.6, fog: '#cfe8fb',
    ground: ['#b9dcf5', '#a6cdea', '#d8ecfa'], slab: ['#ffffff', 0.28], mirror: 0, studs: 1, plate: [0.45, 0.62],
    wall: '#ffffff', tint: 0.92, muted: '#c9ced8', rough: 0.22, metal: 0, windows: 0,
    hemi: ['#ffffff', '#8fa8c8', 1.3], key: ['#fff2d8', 2.2, [-7, 10, 6]], env: 0.45, shadows: 0.24,
  },
  // the drawing the city was built from. draft: 1 switches on the whole drawing engine (ink.ts, fill.ts, letters.ts, paper.ts)
  blueprint: { ...night, draft: 1, face: 'Routed Gothic',
    accents: Array(8).fill('#cfd6d8'), // folders are told apart by hatching, not colour
    blue: '#243e57', blueDeep: '#172b3f', wall: '#2a465f', roof: '#33516c', line: '#cfd6d8', line2: '#93a6b6', line3: '#687f94',
    cotton: '#d8d1bf', navy: '#243648', red: '#cf7a64', redInk: '#c22d16', gold: '#cda85a', mint: '#8db8a0', desk: '#1b2228',
    // what each kind of floor is washed with
    wash: { function: '#243a56', class: '#2d4667', test: '#213a4f', heading: '#243a56', value: '#1b2c43', imports: '#162337' },
    paper: '#2a465f', title: '#cfd6d8', dim: '#93a6b6', number: '#687f94', ink: ['#d5dcdd', '#8ba0b2', '#b4cdb9', '#e0e4e4', '#d8c09c', '#a9c2d2', '#aacdc6'],
    // the opened floor: cream paper, dark ink
    sheet: { paper: '#d8d1bf', title: '#243648', dim: '#5b6472', number: '#8b8570', fresh: '255, 201, 60', freshNumber: '#243648', ink: ['#243648', '#6f6a5c', '#1f6b3a', '#7a2a86', '#a8400f', '#1550a8', '#0a6a66'] },
    fog: '#1b2228', aurora: 0, stars: 0, mirror: 0, windows: 0, env: 0.8, hemi: ['#ffffff', '#ffffff', 0.6], key: ['#ffffff', 1.6, [-6, 10, 6]],
  },
  // a comic: flat colour, black line, halftone underfoot
  comic: { ...night,
    accents: ['#ff5a36', '#2d7dff', '#ffc400', '#17b26a', '#ff4fa3', '#8a5cf6', '#00b8c4', '#ff8a00'],
    paper: '#fffaf0', title: '#14110f', dim: '#7c746a', number: '#b9b0a2', ink: ['#171412', '#8d857a', '#13783f', '#7a22c9', '#c2410c', '#1455c9', '#007a72'],
    sky: ['#ffe9a8', '#ffd35c', '#fff3cc'], aurora: 0, stars: 0, fog: '#ffe7ad',
    ground: ['#fff0c4', '#f3b74a', '#fff0c4'], slab: ['#fffaf0', 0.55], mirror: 0, edges: '#14110f', toon: 1, floor: 2,
    wall: '#fffaf0', tint: 0.72, muted: '#e8dfcc', windows: 0, env: 0, hemi: ['#ffffff', '#ffe2a8', 1.5], key: ['#ffffff', 2, [-9, 8, 5]], shadows: 0.3,
  },
  // each folder is an island in a moving sea
  islands: { ...night,
    accents: ['#ff6f59', '#1976d2', '#f4a100', '#2e9e5b', '#d6559a', '#7e57c2', '#e53950', '#00897b'],
    sky: ['#cdeeff', '#3f8fdd', '#fff3d6'], aurora: 0, stars: 0, sun: 1, fog: '#b8e2f5',
    ground: ['#0f7f9e', '#35c3c9', '#e8ffff'], slab: ['#8fca5c', 0.8], mirror: 0, plate: [1.5, '#e7cf9a'], floor: 1, floorY: -1.3,
    wall: '#fbf3e4', tint: 0.4, muted: '#d8cdb8', rough: 0.8, metal: 0, windows: 0,
    hemi: ['#cfeaff', '#7fae6a', 1.2], key: ['#fff0c8', 2.6, [-8, 9, 6]], env: 0.25, shadows: 0.28,
  },
  // platforms in orbit
  orbit: { ...night,
    accents: ['#5ee6c5', '#8ab4ff', '#ffb454', '#ff7a9c', '#c4a2ff', '#b6f36a', '#ff8f6b', '#6fd6ff'],
    sky: ['#05060d', '#010208', '#0b1030'], aurora: 0, stars: 1.6, fog: '#04050c',
    slab: ['#2a3040', 0.82], mirror: 0, plate: [0.9, '#39404f'], floor: 3, planet: 1,
    wall: '#c3c9d6', tint: 0.14, muted: '#59627a', rough: 0.34, metal: 0.65, env: 0.7,
    hemi: ['#6f8cff', '#1a1020', 0.5], key: ['#fff1dc', 3, [-10, 5, 4]], shadows: 0.45,
  },
  // late afternoon: a pale plaster city, dark glass where the code is, long shadows
  day: { ...night,
    accents: ['#e4572e', '#2e86ab', '#3a9d5d', '#c9508f', '#e0a100', '#7a5cc7', '#d1495b', '#00897b'],
    sky: ['#ffd9ad', '#5d93cf', '#ffb37a'], aurora: 0, stars: 0, sun: 1, fog: '#f1cfae',
    ground: ['#d9c3a3', '#c3ab88', '#fff0d8'], slab: ['#efe0c6', 0.72], mirror: 0,
    wall: '#f4ead9', tint: 0.22, muted: '#cbbfae', rough: 0.85, metal: 0, windows: 0,
    hemi: ['#bcd6ff', '#c59a6b', 1.15], key: ['#ffc987', 3.1, [-9, 6, 5]], env: 0.25, shadows: 0.3,
  },
  // an architect's model on a table: white card, one orange, code printed on paper
  model: { ...night,
    accents: ['#8d8a83', '#77808a', '#8a8577', '#7d8784', '#908279', '#80808c', '#888f7f', '#7b8690'],
    paper: '#fbf9f4', title: '#1c1f26', dim: '#8d8a83', number: '#b5b0a5', ink: ['#232833', '#96948c', '#3d7a4a', '#7a3fb0', '#b85416', '#2159b5', '#0d776f'],
    sky: ['#e6e2d9', '#c9c5bb', '#e9e5dc'], aurora: 0, stars: 0, sun: 0, fog: '#d9d5cc',
    ground: ['#d6d2c8', '#cbc7bc', '#d6d2c8'], slab: ['#e9e6de', 0.86], mirror: 0,
    wall: '#f3f0e9', tint: 0.04, muted: '#d9d5cb', rough: 0.95, metal: 0, windows: 0,
    hemi: ['#ffffff', '#b9b2a3', 1.6], key: ['#fff4e2', 1.9, [-6, 10, 6]], env: 0.2, shadows: 0.22,
  },
  // wet street at night: black glass underfoot and light that bleeds
  neon: { ...night,
    accents: ['#00ffc8', '#b14cff', '#2f9bff', '#ff2e97', '#ffc21a', '#9dff00', '#ff4d5e', '#00d5ff'],
    paper: '#07060f', sky: ['#2a0840', '#03010a', '#7a1268'], aurora: 0.7, fog: '#1b0830',
    ground: ['#05030c', '#1c0f38', '#3b1a6e'], slab: ['#06040f', 0.93], mirror: 0.42,
    wall: '#0d0a1c', tint: 0.16, muted: '#3b2d66', rough: 0.25, metal: 0.8, bloom: 0.85, env: 0.35,
  },
}
export const LOOK = (looks[new URLSearchParams(globalThis.location?.search).get('look')!] ?? looks.blueprint) as Look & Blueprint // what only the drawing has is only read there
