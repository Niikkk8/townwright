// What the server and the page say to each other, one JSON message at a time over /stream, and what a recording holds.

/** One change to a file: at line `at`, take out `del` lines and put in `add`. Hunks of one edit are applied in order. */
export interface Hunk {
  at: number
  del: number
  add: string[]
}

/** think: nothing visible. run: a shell is open. wait: Claude has stopped until you answer it in the terminal. */
export type AgentState = 'think' | 'read' | 'write' | 'run' | 'wait' | 'done'

/** One Claude Code session, or a helper it sent out. */
export interface Agent {
  id: string // the session, or session/helper
  kind: string // 'main' or the type of the helper
  state: AgentState
  path: string | null
  soon?: string // a file that does not exist yet, so it is not in the town
}

export interface RepoFile {
  path: string
  lines: string[] // masked and cut, see server/deny.ts
  born?: number // seconds, from git's history
}

/** Always the first message: the whole repo. */
export interface TownMessage {
  type: 'town'
  v: number
  name: string
  files: RepoFile[]
  agents: Agent[]
  root?: string // the folder on this machine, for "open in your editor". Never in a recording.
  start?: string | null // the line that starts Claude Code with our hooks. Never in a recording.
  at?: string // when a recording began
}

export interface EditMessage {
  type: 'edit'
  path: string
  by: string | null
  created: boolean
  bulk: boolean // a branch switch or a formatter, not an agent
  total: number // lines in the file now
  hunks: Hunk[]
}
export interface GoneMessage {
  type: 'gone'
  path: string
  by: string | null
}
export interface AgentMessage extends Agent {
  type: 'agent'
}
export interface LeaveMessage {
  type: 'leave'
  id: string
}

/** Everything that can follow the first message. */
export type LiveMessage = EditMessage | GoneMessage | AgentMessage | LeaveMessage
export type Message = TownMessage | LiveMessage

/** A message in a recording: `t` is milliseconds since it began. */
export type Taped = LiveMessage & { t: number }

/** What an exported page carries inside it. */
export interface Tape {
  town: TownMessage
  events: Taped[]
}
