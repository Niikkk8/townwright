// What the files of the city page share. One unit is one metre, x and z lie on the ground.
import type * as THREE from 'three'
import type { Agent, AgentState, LiveMessage, Taped } from '../types/protocol.ts'
import type { Diff } from './changes.ts'
import type { Code, Wall } from './wall.ts'

export interface Rect {
  x: number
  z: number
  w: number
  d: number
}
export interface Lot extends Rect {
  cx: number // its middle
  cz: number
}
/** A file as it comes out of boot(). An empty plot has no name and no lines. */
export interface Planned {
  path: string
  name: string
  folder: string
  n: number
  lines: string[]
  plot?: boolean
}
/** A file with its place in the city. */
export interface CityFile extends Planned {
  i: number
  d: Folder
  uses: CityFile[]
  usedBy: CityFile[]
  lot: Lot
  H: number // the walls
  top: number // the roof
  sy: number // the sign on the roof
  cell?: number // where its door is on the ground grid
  down?: boolean // knocked over
  built?: boolean // stands on its own, outside the big pile
  fresh_?: boolean // made since the page was opened
  mark?: ArrayLike<number> & Iterable<number> | null // 1 for each line that was changed
  diff?: Diff & { at: string[] }
  when?: number
}
export interface Folder {
  name: string
  files: CityFile[]
  c: string
  i: number
  rect: Rect
}
export type Lots = CityFile[] & { W: number; D: number; bridges: number[] }
export interface Block extends Rect {
  d0: Folder
}
/** A street or an alley. v runs along z. */
export interface Road {
  x: number
  z: number
  len: number
  w: number
  v: boolean
  ring?: boolean
}
/** A street lamp, r is the way it faces. */
export type Post = [x: number, z: number, r: number, alley?: number]
/** A building in the part of the city that is nobody's code. */
export interface Filler {
  cx: number
  cz: number
  w: number
  d: number
  far: number
  id: number
  h?: number
}
/** Two folders whose files use each other. */
export interface Lane {
  a: Folder
  b: Folder
  n: number
}
export interface Track {
  l: Lane
  L: number
  pts: THREE.Vector3[]
}
export interface Span {
  a: CityFile
  b: CityFile
  v: boolean
  c: number
  g0: number
  g1: number
  W: number
}
/** A line drawn from one file to another. */
export interface Tie {
  a: CityFile
  b: CityFile
  c: string
  rest?: boolean
}
/** Where a camera stands, and what it looks at or which way it faces. */
export type View = { p: THREE.Vector3; look: THREE.Vector3; yaw?: undefined; pitch?: undefined } | { p: THREE.Vector3; look?: undefined; yaw: number; pitch: number }
export interface Hit {
  p: THREE.Vector3
  f: CityFile | null
  d: number
}

export type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]
/** Changes a shader before it is compiled. k names it in the cache. */
export type Hook = ((q: Shader) => void) & { k?: string }
export type Lam = (o: THREE.MeshStandardMaterialParameters & { hook?: Hook; dimLamp?: string }) => THREE.MeshStandardMaterial
export type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void
export type Cv = (w: number, h: number, f: Draw) => HTMLCanvasElement
export type Tex = (c: HTMLCanvasElement, rep?: [number, number]) => THREE.CanvasTexture

/** One building on its own, so that it can rise, sink or be swapped. */
export interface Solo {
  g: THREE.Group
  m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  names: THREE.Group
  cut: { value: number }
}
/** What a truck needs to be drawn. */
export interface Truck {
  no: number
  c: string
  p: THREE.Vector3
  yaw: number
  state: AgentState
  f: CityFile | null
  trip: Trip | null
  show: number
}
/** An agent on the ground. */
export interface Builder extends Truck {
  id: string
  kind?: string
  at: CityFile
  busy: number
  el: HTMLElement
  gone?: boolean
  soon?: string
}
export interface Trip {
  pt: THREE.Vector3[]
  cum: number[]
  L: number
  d: number
  v: number
}
/** A free side of a building: the way it faces, and how far it is to the next one. */
export interface Side {
  n: [x: number, z: number]
  room: number
}
export interface Crane {
  g: THREE.Group
  top: THREE.Group
  arm: THREE.Group
  rope: THREE.Mesh
  load: THREE.Mesh
  A: { a: number; r: number }
  B: { a: number; r: number }
  H: number
  n?: [x: number, z: number]
  free: boolean
}
/** What stands on a site. */
export interface Parts {
  g: THREE.Group
  w: number
  d: number
  net: { value: THREE.Vector2 }
  sc: { value: THREE.Vector2 }
  open: Side[]
  wall: Wall | null
  crew: THREE.InstancedMesh
  o?: Solo
  deck?: THREE.Group
  posts?: THREE.Mesh
  fence?: THREE.Mesh
  c?: Crane
}
/** One building site. It has no parts until the truck is there. */
export interface Site {
  f: CityFile
  kind: 'new' | 'edit'
  c: string
  by?: Builder | null
  t: number
  T: number
  H0: number // from this height to that one
  H1: number
  y0: number // the lines that change
  y1: number
  done: boolean
  out: number
  quiet: boolean
  code?: Code
  v?: Parts
  in?: number
  clock?: number
  grow?: boolean
  peak?: number
  y?: number
  lo?: number
  hi?: number
  board?: number
  mast?: number
  turn?: number
  crane?: boolean
  up?: boolean
}
/** A building on its way down. */
export interface Fall {
  f: CityFile
  o: Solo
  h: THREE.InstancedMesh
  t: number
  H: number
  tx: number
  tz: number
  done?: () => void
}
export interface Puffs {
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, T: number, r: number, gg: number, b: number, al: number): void
  al: Float32Array
  step(dt: number): void
}

/** The whole repo as boot() hands it over. */
export interface Plan {
  name: string
  root: string | null
  start: string | null
  files: Planned[]
  links: [uses: string, file: string][]
  agents: Agent[]
  events: Taped[] | null
  left: number
  listen(f: (m: LiveMessage) => void, lost: (gone: boolean) => void): void
}
/** Anything in a scene, asked what it is before its parts are used. */
export interface Thing extends THREE.Object3D {
  isMesh?: boolean
  isInstancedMesh?: boolean
  isSprite?: boolean
  geometry?: THREE.BufferGeometry
  material?: THREE.Material & { map?: THREE.Texture | null }
  instanceMatrix?: THREE.InstancedBufferAttribute
  getMatrixAt?: (i: number, m: THREE.Matrix4) => void
}
