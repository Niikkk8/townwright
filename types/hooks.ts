// What Claude Code sends to a hook, and the settings that ask it to. Payloads come from outside, so every field is unknown until checked.

export type HookEvent =
  | 'SessionStart' | 'SessionEnd' | 'UserPromptSubmit' | 'PreToolUse' | 'PostToolUse' | 'PostToolUseFailure'
  | 'SubagentStart' | 'SubagentStop' | 'Stop' | 'PermissionRequest' | 'Notification'

/** The fields we look at. There are more, and we do not want them. */
export interface HookPayload {
  hook_event_name?: unknown
  session_id?: unknown
  agent_id?: unknown
  agent_type?: unknown
  tool_name?: unknown
  tool_use_id?: unknown
  cwd?: unknown
  tool_input?: { file_path?: unknown; notebook_path?: unknown } | null
  tool_response?: { type?: unknown; structuredPatch?: unknown } | null
}

/** One entry of the patch an Edit reports. */
export interface PatchHunk {
  newStart?: unknown
  lines?: unknown
}

/** What is left of a payload after cleanEvent(): names, one path inside the repo, line numbers. Never text. */
export interface CleanEvent {
  event: HookEvent
  session: string | null
  agent: string | null
  agentType: string | null
  tool: string | null
  call: string | null
  path: string | null
  added: number[]
  created: boolean
}

export interface HookCommand {
  type: 'command'
  command: string
  async?: boolean
  timeout?: number
}
export interface HookGroup {
  matcher?: string
  hooks: HookCommand[]
}
export type HookTable = Partial<Record<HookEvent, HookGroup[]>>
