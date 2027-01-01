// Hook settings. By default they go in a file of ours that you pass with `claude --settings`, so the repo is not touched.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SLUG } from '../brand.ts'
import type { HookCommand, HookEvent, HookGroup, HookTable } from '../types/hooks.ts'

// The sender is copied to a folder in your home, because npx may delete the package it came in while Claude still calls it.
// Home, not the shared temp folder: another user of the machine could swap a file there, and Claude would run it.
export const HOME = process.env[`${SLUG.toUpperCase().replace(/\W/g, '_')}_HOME`] ?? path.join(homedir(), `.${SLUG}`)
const SEND = path.join(HOME, 'send.mjs').replaceAll('\\', '/')
export function placeSender() { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(SEND, readFileSync(fileURLToPath(new URL('../dist/send.mjs', import.meta.url)))) }
export function hookFile(port: number) { placeSender(); const f = path.join(HOME, `claude-hooks-${port}.json`); writeFileSync(f, JSON.stringify(hookSettings(port), null, 2)); return f }
const PLAIN: HookEvent[] = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'Stop', 'SubagentStart', 'SubagentStop']
const TOOLS: Partial<Record<HookEvent, string>> = { PreToolUse: 'Edit|Write|MultiEdit|NotebookEdit|Read|Grep|Glob|Bash|PowerShell', PostToolUse: 'Edit|Write|MultiEdit|NotebookEdit|Bash|PowerShell', PostToolUseFailure: 'Bash|PowerShell', PermissionRequest: '*', Notification: 'permission_prompt|elicitation_dialog|agent_needs_input' }
export function hookSettings(port: number) {
  // async: Claude never waits for us. The script is silent and exits 0 when the town is closed.
  const hook: HookCommand = { type: 'command', command: `node "${SEND}" ${port} ${SLUG}`, async: true, timeout: 5 }
  const hooks: HookTable = {}
  for (const e of PLAIN) hooks[e] = [{ hooks: [hook] }]
  for (const [e, matcher] of Object.entries(TOOLS) as [HookEvent, string][]) hooks[e] = [{ matcher, hooks: [hook] }]
  return { hooks }
}
// the settings file is someone else's: these are the parts we look at, the rest goes back as it was
type Groups = Record<string, (Partial<HookGroup> & { hooks?: Partial<HookCommand>[] })[]>
interface Settings { hooks?: Groups; [other: string]: unknown }
const ours = (h: Partial<HookCommand> | null) => typeof h?.command === 'string' && h.command.endsWith(` ${SLUG}`) && /send\.mjs" \d+ \S+$/.test(h.command)
export function installHooks(root: string, port: number, remove = false) {
  const file = path.join(root, '.claude', 'settings.local.json')
  let now: Settings = {}
  if (existsSync(file)) {
    try { now = JSON.parse(readFileSync(file, 'utf8')) } catch { throw new Error(`${file} is not valid JSON. Nothing was changed.`) }
  } else if (remove) return file
  now.hooks ??= {}
  for (const [e, groups] of Object.entries(now.hooks)) {
    if (!Array.isArray(groups)) continue
    now.hooks[e] = groups.map((g) => (Array.isArray(g.hooks) && g.hooks.some(ours) ? { ...g, hooks: g.hooks.filter((h) => !ours(h)) } : g)).filter((g) => !Array.isArray(g.hooks) || g.hooks.length)
    if (!now.hooks[e].length) delete now.hooks[e]
  }
  if (!remove) for (const [e, g] of Object.entries(hookSettings(port).hooks)) (now.hooks[e] ??= []).push(...g)
  if (!Object.keys(now.hooks).length) delete now.hooks
  if (!remove) placeSender()
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(now, null, 2) + '\n')
  return file
}
