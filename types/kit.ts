// The 3D models, baked into the page by scripts/bake.ts. Every string is base64 of a typed array.

/** One model. A swatch is one colour of the pack's palette, or the name of a material. */
export interface ModelData {
  sw: string[]
  p: string // positions, Int16, 2000 to the metre
  n: string // normals, Int8
  c: string // colours, Uint8
  s: string // swatch of each point, Uint8
  i: string // index, Uint16
  // only when it has a skeleton: the one bone each point hangs on, and each clip as one matrix a bone a frame
  b?: string
  bones?: number
  clips?: Record<string, { frames: number; length: number; m: string }>
}

/** A person. Each point follows up to four bones, and every frame of every clip is a row of a texture. */
export interface PersonData {
  sw: string[]
  rgb: [r: number, g: number, b: number][]
  p: string // positions, Float32
  n: string
  s: string
  j: string // the four bones
  w: string // and how much each one counts
  i: string
  m: string // matrices, half floats
  bones: number
  rows: number
  clips: Record<string, [from: number, frames: number]>
}

export type KitData = Record<string, ModelData | PersonData>
