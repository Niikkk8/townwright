// The stage (/blueprint): what its parts are made of. Sizes in metres, x to the right, y up, z towards you.
import type * as THREE from 'three'
import type { Bot } from './bots.ts'
import type { Camera } from './camera.ts'
import type { Dividers } from './dividers.ts'
import type * as factsOf from './facts.ts'
import type { Fill } from './fill.ts'
import type { Fx } from './fx.ts'
import type { Hud } from './hud.ts'
import type { Ink } from './ink.ts'
import type { Letters } from './letters.ts'
import type { Links } from './links.ts'
import type { Paper } from './paper.ts'
import type { Sounds } from './sound.ts'
import type { Works } from './works.ts'
import type { Drawing, Typing, World } from './world.ts'
import type { AgentState } from '../types/protocol.ts'

/** Right, up, towards you. */
export type Spot = number[]

// ---- a file as a building

export type BlockKind = 'imports' | 'function' | 'class' | 'value' | 'test' | 'heading'
/** One thing in a file: lines `from` up to `to`. */
export interface Block {
  name: string
  kind: BlockKind
  from: number
  to: number
  more?: number // how many small neighbours were put in with it
}
/** A block as one storey. */
export interface Floor extends Block {
  show: number // lines of code on its front
  w: number
  d: number
  h: number
  y: number
  open: boolean // taken out to be read
  hidden?: boolean // not typed yet
  hot?: boolean // an agent changed it
  tested?: boolean // a test names it
  todo?: boolean
}
export interface Tower { floors: Floor[]; top: number; wide: number }

/** A mesh whose shape is swapped and whose picture is painted here. */
export type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>

/** One file: its text, its building, and what is happening to it. */
export interface Building {
  path: string
  name: string
  lines: string[]
  folder: string
  accent: string
  soon: boolean // an agent is about to create it
  born?: number // seconds, from git
  // what is done to it
  typing: Typing | null
  marks: Map<number, number> // line -> when it changed
  gone: { line: number } | null // where lines were cut out
  by?: Actor | null
  touched?: Set<string> // the floors of the last edit
  touchedAt?: number
  heat?: Set<string> // every floor an agent changed
  covered?: Map<string, number> // floors named by tests
  states?: boolean[] | null // whether each line starts inside a comment
  // where it stands
  pos: THREE.Vector3
  cell?: { d: District; row: number; last: boolean }
  node: THREE.Group
  grow: number
  rise?: number
  leaving?: number
  // its floors
  tower: Tower
  built: boolean
  hiding?: number
  keep?: number
  // the floor that is out
  shown: number | null
  top: number // first line in its window
  rows?: number
  out: number // how far it has slid, 0 to 1
  until?: number // stays out until
  held?: boolean // somebody is reading it
  dirty: boolean
  drawn?: boolean
  faded?: number
  at_?: number | null // the line painted last
  open: THREE.Group
  sheet?: HTMLCanvasElement
  screen: Flat
  back: THREE.Mesh
  // the code on its front, when you are near
  page?: Page | null
  far?: THREE.Texture
  face: Flat
  faceDirty?: boolean
  // the other looks: meshes of its own
  solid: THREE.Mesh
  trim: THREE.Mesh
  lights: THREE.Points
  edges: THREE.LineSegments
  sign: Flat
  edge: THREE.Mesh
  // the drawing: rows in the ink, fill and letters, and a slot that places them
  slot: number
  draw: number | null // how much of it is on the paper, when somebody else decides
  plot: number
  fresh?: boolean // made in this session
  dated?: boolean
  late: number // its place in the history, 0 to 1
  jit: number
  close?: boolean // near enough for the fine lines
  keys?: Set<string>
  label?: { size: number; wide: number; rows: number; top: number }
  named?: boolean
  lines_?: string | null
  roll: number // how far the sheet is unrolled
  rolling?: boolean
  kept?: boolean
  rolled: { roll: { value: number }; tall: { value: number } }
  tube: THREE.Mesh
  shade: THREE.Mesh
  wreck?: Ruin | null
}
/** How far gone a building is that is being knocked down, see wreck.ts and PLACE in ink.ts. */
export interface Ruin { sink?: number; lean: number; way: number; buckle: number; red: number }
/** The meshes that are built again when its floors change. */
export type Mould = 'solid' | 'trim' | 'face' | 'lights' | 'edges'
/** A painted front. Only the nearest buildings have one. */
export interface Page { file: Building | null; map?: THREE.Texture | null }

/** The files of one folder, on the floor. */
export interface District {
  folder: string
  files: Building[]
  across: number
  w: number
  d: number
  x: number
  z: number
  shelf: number
  gate: number
  pattern?: number // its hatching on the sheet
  node: THREE.Group
  accent: string
}
/** A folder before it has a floor to stand on. */
export type Plot = Omit<District, 'node' | 'accent'>
/** A row of folders along one street, and the gaps between them. */
export interface Shelf { street: number; gaps: number[] }

// ---- imports

/** In plan: x and z. */
export type Point = number[]
/** An import as an arc, in the looks that are not drawn. */
export interface Arc { curve: THREE.QuadraticBezierCurve3; long: number; colour: THREE.Color }
/** An import as a road, from the file that is used to the file that uses it. */
export interface Road {
  from: Building
  to: Building
  long: number
  same: boolean // both in one folder
  at(u: number, target?: THREE.Vector3): THREE.Vector3
  heading(u: number): number
}
/** A road between two folders, and how many imports it carries. */
export interface Trunk { a: string; b: string; from: District; to: District; count: number; points: Point[] }

// ---- who works on it

/** An agent and its figure on the floor. */
export interface Actor {
  id: string
  kind: string
  name: string
  colour: string
  bot: ActorBody
  state?: AgentState
  path?: string | null
  since?: number
  gone?: boolean
  seen?: boolean // its label is on the screen
  size?: [number, number] | null // of its label
}
export type ActorBody = Bot | Dividers

// ---- the drawing

/** One line of ink. from and to: when it is drawn, 0 to 1. far: not drawn from further away than this. */
export interface Pen {
  px?: number
  style?: number
  colour?: string | number[] // '#rrggbb', or r, g, b from 0 to 1
  from?: number
  to?: number
  far?: number
}
export interface Seg extends Pen { a: Spot; b: Spot }
/** For things made of several lines: how far corners cross, the size of a tick or an arrow head, other pens for some of them. */
export interface Strokes extends Pen {
  over?: number
  tick?: number
  size?: number
  up?: Pen // the uprights of a box
  flat?: Pen // and its level lines
}
/** What THREE.Vector3 wants to be made from. */
export type Triple = [number, number, number]
/** One washed box. x and z are its middle, y its foot. */
export interface Wash {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  tone?: string
  hatch?: number
  order?: number
  far?: number
  dye?: boolean
}
/** How a text is lettered, see Letters.put. */
export interface Lettering {
  at: Spot
  size?: number
  colour?: string
  colours?: string[] | null
  mode?: string
  align?: string
  order?: number[]
  minPx?: number
  vanish?: number
  weight?: number
  dye?: boolean
  leading?: number
  middle?: boolean
  shift?: number[]
  drop?: number
}
/** A text on a building, shortened until it fits into `room`. */
export interface Name extends Lettering { text: string; size: number; room?: number }
/** What owns rows in a batch. */
export type Key = string | object

// ---- what happens

/** A place that names something which was just edited. */
export interface Reach { u: Building; q: Floor; name?: string }
/** What the page tells everything that works, walks or idles on the drawing. */
export interface News {
  town: { world: World }
  layout: { world: World }
  agent: { agent: Actor }
  split: { agent: Actor; boss: Actor }
  command: { agent: Actor }
  done: { agent: Actor; files: { f: Building; plus: number; minus: number }[] }
  leave: { agent: Actor; boss: Actor | null }
  edit: { f: Building; agent: Actor | null; added: number[]; lost: string[]; fresh: boolean; bulk: boolean; n: number }
  landed: { f: Building; agent?: Actor | null; reached: Reach[]; users: number; total: number; by: string[]; bare: Floor | null }
  gone: { f: Building; by: Actor | null }
  open: { f: Building; floor: Floor }
  close: { f: Building; floor: Floor }
}
export type Listeners = { [K in keyof News]?: (data: News[K]) => void }
export type Tell = <K extends keyof News>(name: K, data: News[K]) => void
/** One of the crews on the drawing. */
export interface Crew { on?: Listeners; update(dt: number, clock: number): void }

/** Everything a crew may use. */
export interface Ctx {
  scene: THREE.Scene
  eye: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  ink: Ink
  fill: Fill
  letters: Letters
  paper: Paper
  links: Links
  agents: Map<string, Actor>
  cam: Camera
  ui: Hud
  fx: Fx
  sound: Sounds
  facts: typeof factsOf
  world(): Drawing
  busy(): boolean
  works?: Works
}

/** What the page leaves on window, for the scripts and for what has no ctx. */
export type OnStage = typeof globalThis & { town?: { crew: [Works, ...Crew[]] } }
