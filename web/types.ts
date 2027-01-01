// The painted town, the first look: `npm run build -- paint`. Sizes in metres.
import type * as THREE from 'three'
import type { Crew, Painter } from './crew.ts'
import type { Eye } from './eye.ts'
import type { Tape } from './feed.ts'
import type { Sound } from './sound.ts'
import type { House, World } from './world.ts'

/** A side street: the files of one folder. */
export interface Street {
  dir: string
  list: string[]
  len: number
  i: number
  side: number // 1 to the right of the boulevard, -1 to the left
  z: number
  tint: number
  ends: [number, number] // how far each row of houses reaches
  // its paving, once it is laid
  road?: Part
  walk?: Part
  top?: Part
}
/** Where a house stands. */
export interface StreetLot {
  street: Street
  cols: number // pages side by side
  w: number
  x: number
  z: number
  dir: number // 1 faces south, -1 north
}

/** One painted line. */
export interface PageRow {
  s: string
  st?: number // the paint stroke under it
  shown?: number // letters that are there already
  wipe?: number // cells the cloth has taken off, and the stroke it wipes with
  wipeSt?: number
  f?: number // letters painted, with the fraction of the next one
  // colours, kept until the line or the comment it may stand in changes
  col?: Uint8Array
  inb?: boolean
  outb?: boolean
}

/** One part of the town in its instanced mesh: pass it back to move it. */
export type Part = [shape: string, id: number]
export type Vec2 = { x: number; y: number }
/** Somewhere a painter flies to. */
export interface Trip { a: THREE.Vector3; b: THREE.Vector3; top: number; t: number; T: number; n: number }
/** A file somebody is reading. quiet: about to write it, so no lamp. */
export interface Look { house: House; t: number; quiet?: boolean; last?: boolean; row?: number }
/** Where a ray meets a house: d metres away, x and y on its wall. */
export interface Hit { house: House; d: number; front: boolean; x: number; y: number; row?: number }
/** A camera move from one way of looking to another. */
export interface Move { p: THREE.Vector3; q: THREE.Quaternion; fov: number; t: number; T: number }
export type Mode = 'map' | 'walk' | 'follow'
/** One kind of shape and its copies. */
export interface Shapes { m: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>; n: number; used: number; free: number[] }
/** One letter in the lettering texture. */
export interface Glyph { w: number; uv: [number, number, number, number]; full?: number }
export interface Plant { x: number; z: number; parts: Part[] }
/** What the buttons can ask for. */
export interface Act { walk(): void; follow(p?: Painter | null): void; map(): void; visit(path: string, row?: number): void; seek(t: number): void; toggle(): void }
/** What the page hands to the signs over it. */
export interface Page { world: World; crew: Crew; eye: Eye; act: Act; sound: Sound; name: string; tape(): Tape | null; isReplay: boolean }
/** Whose paint a stroke is. stale: its lines took the long-dry colour since. */
export interface Stroke { house: House; tint: number; stale?: boolean }
