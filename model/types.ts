// The small town (/town): what its parts are made of. Sizes in metres, x to the right, y up, z towards you.
import type * as THREE from 'three'
import type { Lang } from '../web/syntax.ts'
import type { Pool } from './town.ts'

export type Spot = [x: number, y: number, z: number]

/** One line of code, drawn as a board. */
export interface Row {
  s: string
  k: number // how tall it is, 0 to 1: lines grow in and shrink away
  w: number // how wide, 0 to 1
  pop: number // how far it stands out of the wall
  born: number // when it was written in this session, or -1
  slot: number // its place in the cell texture, or -1
  c?: Uint8Array | null // colour of each character, see web/syntax.ts
  in?: number // first and last character that is not blank
  end?: number
  ink?: number // how dark the line is on average, seen from far away
  hue?: number
  wall?: number
  x?: number
  y?: number
  z?: number
  age?: number // seconds since it went in, while it is still moving
}
/** A row once write() has put it into the cell texture. */
export type WrittenRow = Row & { in: number; end: number; ink: number }

/** 40 to 80 lines that stand side by side with others. */
export interface Wing {
  rows: Row[]
  x?: number
  z?: number
}

/** The colours of one building, as numbers. */
export interface Coat {
  wall: number
  shade: number
  light: number
  paper: number[]
  trim: number
  base: number
  roof: number
  accent: number
}

export type FileKind = 'test' | 'style' | 'ui' | 'doc' | 'config' | 'code' | 'other'

export interface Tree {
  x: number
  y: number
  z: number
  s: number
  p: Pool
  i: number
  k: number // how much of it is left: trees shrink away where a file is built
}

/** Ground to build on. */
export interface Lot {
  x: number
  y: number
  z: number
  w: number
  d: number
  dir: string
  pool: string // the folder whose boards it is drawn with
  slim?: boolean
  trees?: Tree[] | null
}
export interface Park extends Lot {
  props?: PropAt[] // what stands on it until somebody builds
}
/** Which thing in the street, and which copy of it: see model/props.ts. */
export type PropAt = [kind: string, at: number]
/** A rectangle of ground. */
export type Ground = [x0: number, x1: number, z0: number, z1: number]

/** What plan() needs to know about a building, and what frame() works out. */
export interface Frame {
  wings: Wing[]
  slim?: boolean
  tiers: Wing[][]
  cw: number[] // width of each column
  w: number
  d: number
  tall: number
}

/** A file. */
export interface House extends Frame {
  path: string
  name: string
  kind: FileKind
  rows: Row[]
  seed: number
  lang: Lang
  small: boolean
  changed: boolean // in this session
  grown: number // 0 to 1 while it goes up for the first time
  rise?: number // how far it is out of the ground, in the film of the town growing
  parts: Record<string, never>
  // from seat() or add(), before it is drawn
  lot: Lot
  pool: Pool // the boards of its folder
  hue: number
  coat: Coat
  start: number // its run of boards in the pool
  size: number
  sign: WrittenRow
  ext: WrittenRow
  high: number // top of the wall
  // what is drawn of it now
  boxes: number[]
  bi: number // how many of them this drawing has used
  pieces: [pool: string, at: number][]
  pi: number
  // while something happens to it
  work?: boolean
  scan?: number // the line an agent is reading, or -1 to stop
  settle?: number
  trees?: Tree[] | null
  gone?: number // 1 sinking, 2 gone
}

/** A folder: an island, or a raised plot on one. */
export interface Folder {
  dir: string
  head: string // where a chain of folders that hold only one folder begins
  name: string
  depth: number
  up: Folder | null
  kids: Folder[]
  files: string[]
  sum: number // files in it and below it
  own?: number // a hue of its own
  x: number
  y: number
  z: number
  w: number
  d: number
  pool: string
  hue: number
  sign?: { x: number; y: number; h: number }
}

export interface Road { x0: number; x1: number; y: number; z: number; l: number; dir: string }
export interface Stair { x: number; y: number; z: number; h: number }
export interface Bridge { x: number; z: number; w: number; d: number }
export interface Terrace { x: number; w: number; y: number; z1: number; z0: number; bottom: number; dir: string; depth: number; n: Folder }
export interface Sign { n: Folder; text: string; x: number; y: number; z: number; w: number; pool: string }

export interface TownPlan {
  w: number
  d: number
  lots: Map<string, Lot>
  parks: Lot[]
  roads: Road[]
  stairs: Stair[]
  bridges: Bridge[]
  nodes: Folder[]
  all: Map<string, Folder> // also the folders inside a chain, by their own name
  root: Folder
  terraces: Terrace[]
  signs: Sign[]
  top: number
}

/** `to` imports `from`. */
export interface Link { from: string; to: string }
/** A footbridge between two folders that import each other. */
export interface Span { p: Folder; q: Folder; n: number }
export interface Route { p: Spot[]; at: number[]; len: number }

/** What a building's own colours are laid on, by swatch or by name: a colour, or WALL, TRIM and so on. */
export type Paint = Record<string, number | string>

export type Uniform<T = unknown> = { value: T }

/** Puts the next piece of a building: a model stretched to a size. */
export type PutPiece = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw?: number) => void
/** Puts a plain box on the ground. */
export type PutBox = (x: number, y: number, z: number, w: number, h: number, d: number, tone: number, holes?: number) => void

/** Where the camera stands when it is not following anyone. */
export type Visit = { b: House; y: number; n?: undefined } | { n: Folder; b?: undefined; y?: undefined }
export type View = 'follow' | 'map' | 'free'

/** Copies of one person. play() sets the frame of one copy. */
export type Person = THREE.InstancedMesh & { play(i: number, clip: string, t: number): void }

// ---- while the plan is being made

/** Something that takes up ground in a row: a file, or a spare plot. */
export interface Plot { file?: string; park?: boolean; w: number; d: number }
export interface Shelf { items: Plot[]; w: number; d: number }
/** Folders standing one behind the other, and the shape chosen for each. */
export interface Stack { kids: [Node, Shape][]; w: number; d: number }
/** The same once every folder in it has taken its shape. */
export interface Settled { kids: Node[]; w: number; d: number }
export interface StackRow { items: Stack[]; w: number; d: number; slack?: number }
/** One way to lay out a folder. */
export interface Shape { w: number; d: number; a: Shelf[]; k: StackRow[] }
/** A folder while its ground is being laid out. */
export interface Node extends Folder {
  kids: Node[]
  lots: Plot[]
  shapes: Shape[]
  a: Shelf[]
  k: StackRow[]
}

// ---- things that move

export interface Flight { a: THREE.Vector3; t: number; T: number; hi: number }

/** Someone in the street: a courier on a route, or a stroller on a road. */
export interface Walker {
  q: number
  s: number // size
  v: number // speed
  t: number
  p: THREE.Vector3
  yaw: number
  who: number // which kind of person, and which copy of it
  nth: number
  link?: Link
  r?: Route
  road?: Road
  z?: number
  // where the timetable has it now
  face?: number
  still?: boolean
  load?: boolean // carrying a parcel
  go?: { b: House; to: THREE.Vector3; cheer?: number } | null // called to watch a building go up
}
export interface Dust { t: number; x?: number; y?: number; z?: number; vx?: number }

/** The film of the town growing, oldest file first. */
export interface Growth {
  list: House[]
  t: number
  long: number // seconds for the whole town
  i: number
  up: Set<House>
  lines: number
  date: number | null
}
