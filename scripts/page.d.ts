// What the pages leave on window. The functions that scripts hand to evaluate() run there, not in Node.
import type { OnPage } from '../city/main.ts'
import type { AgentState } from '../types/protocol.ts'
import type { Film } from './film-shots.ts'

declare global {
  // The model page and the blueprint page both call theirs `town`, with different things on it, and the scripts reach into
  // private parts of it by design. There is no one type for that.
  var town: any
  var ready: boolean | undefined
  var film: Film
  var steer: OnPage['steer']
  var $: OnPage['$']
  var agents: OnPage['agents']
  var sites: OnPage['sites']
  var tape: OnPage['tape']
  var put: OnPage['put']
  var knock: OnPage['knock']
  var mend: OnPage['mend']
  var seekTo: OnPage['seekTo']
  var setFollow: OnPage['setFollow']
  var wallView: OnPage['wallView']
  var world: OnPage['world']
  var go: OnPage['go']
  var shut: OnPage['shut']
  var fly: OnPage['fly']
  var place: OnPage['place']
  var me: OnPage['me']
  var star: OnPage['star']
  var byPath: OnPage['byPath']
  var frame: OnPage['frame']
  var files: OnPage['files']
  var show: OnPage['show']
  var spans: OnPage['spans']
  var lots: OnPage['lots']
  var folders: OnPage['folders']
  var W: OnPage['W']
  var tour: OnPage['tour']
  var info: OnPage['info']
  var gl: OnPage['gl']
  var D_root: OnPage['D_root']
  var resNow: OnPage['resNow']
  var tookNow: OnPage['tookNow']
  var forceRes: OnPage['forceRes']
  var stopTune: OnPage['stopTune']

  // Left there by the check scripts themselves, for their own later steps.
  var run: (s: number) => void
  var glide: (t: number) => void
  var find: (file: string) => any // one of the model page's crew, see `town`
  var had: Set<string>
  var rec: [ms: number, moved: number, up: number, yaw: number][]
  var slowAt: string[]
  var gl_: Record<string, number>
  var P_: { at: string; src: string[] }[]
  var mark_: string
  var N: number
  var go_: (frames: number) => void
  var worst: Record<string, number>
  var old: Look | null
  var log: unknown[]
  var PATH: string
  var say: (state: AgentState, path?: string, id?: string) => void
  var edit: (lines: number, at?: number, path?: string, id?: string) => void

  // The three early pages in proto/.
  var DATA: { files: Source[]; edit: Source & { at: number; add: string[] } }
  var KIND: 'model' | 'night' | 'land'
  var LOOP: number
  var shots: Record<string, [from: Spot, to: Spot]>
  var at: (t: number, shot?: string | null) => void
}
type Spot = [x: number, y: number, z: number]
interface Source {
  name: string
  lines: string[]
}
/** What site-check.ts measures of a building site in every frame. */
export interface Look {
  cut: number | null
  net: number
  scaffold: number
  crane: number | null
  jib: number | null
  load: number | null
  crew: (number[] | null)[]
  tall: number
}
