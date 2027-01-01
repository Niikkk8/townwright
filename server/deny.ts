// What may be shown on a wall. Fails closed: anything unclear returns null or is dropped.
// Rule for the server: file text reaches the browser ONLY through readSafe(). Hook payloads give
// a path and line numbers, never text (they carry whole files, command output and prompts).
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { devNull } from 'node:os';
import path from 'node:path';
import type { CleanEvent, HookEvent, HookPayload, PatchHunk } from '../types/hooks.ts';

// macOS keeps an accent as typed (one character or two) but treats both as one name; git there always says one character.
export const nfc = process.platform === 'darwin' ? (s: string) => s.normalize('NFC') : (s: string) => s;

const DENY = [
  /^\.env/, /\.env(\.|$)/, /^\.dev\.vars/, /^env\.(local|production|development)$/,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk|asc|gpg|p8|ovpn|tfstate|tfvars|dump|sqlite3?|db)(\.|$)/,
  /^id_(rsa|dsa|ecdsa|ed25519)/, /credential/, /secret/, /service[-_]?account.*\.json$/, /^\.?htpasswd$/, /firebase-adminsdk/, /^(google-services\.json|googleservice-info\.plist|local\.settings\.json|wp-config\.php|\.mcp\.json|\.s3cfg|\.boto|\.my\.cnf|rclone\.conf|wallet\.dat|\.terraformrc|\.vault_pass)$/, /^cookies?\.(txt|json|sqlite)$/, /_history$/, /\.(har|pkcs12|agekey)$/,
  /^(\.npmrc|\.yarnrc(\.yml)?|\.netrc|_netrc|\.pypirc|\.pgpass|\.git-credentials|auth\.json|\.dockercfg|kubeconfig|known_hosts|authorized_keys)$/,
];
const DENY_DIRS = new Set(['.git', 'node_modules', '.ssh', '.aws', '.gnupg', '.azure', '.gcloud', '.kube', '.docker', '.profiles', '.vercel', '.claude', '.terraform', '.netlify', '.wrangler']);
// "token" is a normal word in code (tokenizer.ts, tokens.css), so only non-code files are denied for it.
const CODE = /\.(m?[jt]sx?|cjs|cts|py|rs|go|java|kt|swift|rb|php|c|h|cc|cpp|hpp|cs|css|scss|less|vue|svelte|md|mdx|html)$/;

export function isDenied(rel: string) {
  // Windows ignores trailing dots and spaces, and "a:b" opens a stream of a.
  const parts = rel.split(/[\\/]+/).filter((p) => p && p !== '.').map((p) => p.toLowerCase().replace(/[. ]+$/, ''));
  if (!parts.length || parts.some((p) => p === '' || p.includes(':'))) return true;
  if (parts.some((p) => DENY_DIRS.has(p) || DENY.some((r) => r.test(p)))) return true;
  const name = parts.at(-1)!;
  return /token/.test(name) && !CODE.test(name);
}

// Real path inside root, "/" separated, or null. Follows symlinks, junctions and 8.3 short names.
export function safeRel(root: string, input: unknown): string | null {
  if (typeof input !== 'string' || !input || input.includes('\0')) return null;
  if (/^[\\/]{2}/.test(input)) return null; // network and device paths: never touch them, even to check
  try {
    const base = realpathSync.native(root), asked = path.resolve(base, input);
    let real: string;
    try { real = realpathSync.native(asked); }
    catch { real = path.join(realpathSync.native(path.dirname(asked)), path.basename(asked)); } // deleted, or not written yet
    const rel = path.relative(base, real);
    if (!rel || path.isAbsolute(rel) || rel.split(path.sep)[0] === '..') return null;
    // The name it was asked for must be clean too: a link called .env to notes.txt stays hidden.
    if (isDenied(rel) || isDenied(path.basename(asked))) return null;
    return nfc(rel.split(path.sep).join('/'));
  } catch { return null; }
}

// A repo's own config can name a program for git to run (core.fsmonitor). Never let it: opening a town must not run code from the repo.
export const GIT = (root: string) => ['-c', 'core.fsmonitor=false', '-c', `core.hooksPath=${devNull}`, '-C', root]
const git = (root: string, args: string[]) => execFileSync('git', [...GIT(root), ...args], { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
// Tracked files plus untracked ones that are not ignored. Throws outside a git repo: show nothing rather than guess.
export function listFiles(root: string) {
  return [...new Set(git(root, ['ls-files', '-co', '--exclude-standard', '-z']).split('\0'))].filter((f) => f && safeRel(root, f));
}
export function isIgnored(root: string, rel: string) {
  try { git(root, ['check-ignore', '-q', '--', rel]); return true; } catch (e) { return (e as { status?: number | null }).status !== 1; } // 1 = not ignored; an error counts as ignored
}

const SECRET = [
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/, /\bgh[pousr]_\w{20,}/, /\bgithub_pat_\w{20,}/, /\bsk-[\w-]{20,}/, /\b[srp]k_(live|test)_\w{16,}/, /\bxox[abeprs]-[\w-]{10,}/,
  /\bAIza[\w-]{30,}/, /\bapify_api_\w{20,}/, /\bre_\w{20,}/, /\bwhsec_\w{16,}/, /\bsb_secret_\w{16,}/, /\bnpm_\w{30,}/, /\bhf_\w{30,}/, /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}/,
  /[a-z][a-z0-9+]{0,20}:\/\/[^\s:/@]{0,100}:[^\s@/$]{3,200}@/i, // user:password@host
  /\b(glpat|xapp|shpat|shpss|dop_v1|lin_api|sntrys|gsk|pat|figd|dckr_pat|sbp|tfp|r8|key)[-_][\w-]{24,}/, /\bya29\.[\w-]{20,}/, /\bSG\.[\w-]{16,}\.[\w-]{16,}/, /AGE-SECRET-KEY-/, /AccountKey=[\w+/=]{20,}/i, /hooks\.slack\.com\/services\/\w+/, /discord(app)?\.com\/api\/webhooks\/\d+/,
  /passw(or)?d["'\]]?\s*[:=]\s*["'`][^"'`\s]{6,}["'`]/i,
  /(secret|passw(or)?d|api[-_]?key|access[-_]?key|private[-_]?key|auth[-_]?token|\btoken)["'\]]?\s*[:=]\s*["'`][^"'`\s]{12,}["'`]/i,
];
// Config files write secrets without quotes: KEY=value, key: value. Too noisy for code, where that is a type or a variable.
const CONFIG = /(\.(ya?ml|toml|ini|cfg|conf|properties|sh|bash|zsh|ps1|bat|cmd|tf|hcl|txt|md|mdx|json5?|xml|sql|http|rest)|(^|\/)(dockerfile|containerfile|makefile|procfile|jenkinsfile)[^/]*|(^|\/)[^./]+|(^|\/)\.[^./]+)$/i
const BARE = /(secret|passw(or)?d|passphrase|[-_]key|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|token)[\w-]*["']?\s*[:=]\s*["']?(?![$<{%*]|true\b|false\b|null\b|none\b|required\b|optional\b|string\b|process\.|secrets\.|vars\.|env\.)[^\s"',;#]{8,}/i
SECRET.push(/\bbearer\s+(?![$<{%])[\w.~+/=-]{16,}/i)
export const MASK = '[line hidden: looks like a secret]';
// One long quoted word that mixes cases and digits, or a long run of hex: nobody types those by hand.
const odd = (l: string) => { for (const [, w] of (l.matchAll(/["'`]([\w+/=.-]{32,400})["'`]/g) as Iterable<[string, string]>)) if (/^[0-9a-f]{40,}$/i.test(w) || (/\d/.test(w) && /[a-z]/.test(w) && /[A-Z]/.test(w) && !/[/.-].*[/.-]/.test(w))) return true; return false }
// Only the first LOOK characters are searched and only the first CUT are ever sent, so a secret across the cut is still seen whole
// and one enormous line cannot stall the search.
const LOOK = 2000, CUT = 240
export function maskLines(lines: string[], file = '') {
  const config = CONFIG.test(file)
  let pem = false;
  return lines.map((full) => {
    const l = full.length > LOOK ? full.slice(0, LOOK) : full, bare = l.trim().replace(/^["'+\s]{1,8}/, '').replace(/["',;+]{1,4}$/, '')
    if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(l)) pem = true;
    const hide = pem || SECRET.some((r) => r.test(l)) || (config && BARE.test(l)) || /^[A-Za-z0-9+/=]{60,}$/.test(bare) || odd(l);
    if (/-----END [A-Z ]*PRIVATE KEY/.test(l)) pem = false;
    return hide ? MASK : l.slice(0, CUT);
  });
}

export interface ReadRules {
  maxLines?: number
  maxBytes?: number
  listed?: boolean
  bytes?: Buffer | null // already read from disk
}
// The only way text gets on a wall. Null means: do not show the file at all.
// listed: true only for paths that just came from listFiles(); it skips one git process per file (about 60 ms on Windows).
export function readSafe(root: string, input: string, { maxLines = 5000, maxBytes = 1_000_000, listed = false, bytes = null }: ReadRules = {}) {
  const rel = safeRel(root, input);
  if (!rel || ((!listed || rel !== input) && isIgnored(root, rel))) return null; // a link resolves to a path git never listed: ask again
  try {
    const f = path.join(root, rel), st = statSync(f);
    if (!st.isFile() || st.size > maxBytes) return null;
    const b = bytes ?? readFileSync(f);
    if (b.includes(0)) return null;
    const lines = b.toString('utf8').split(/\r?\n/);
    if (lines.at(-1) === '') lines.pop();
    return lines.length > maxLines ? null : { path: rel, lines: maskLines(lines, rel) };
  } catch { return null; }
}

const EVENTS = new Set<unknown>(['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart', 'SubagentStop', 'Stop', 'PermissionRequest', 'Notification'] satisfies HookEvent[]);
const word = (v: unknown) => (typeof v === 'string' && /^[\w:.-]{1,100}$/.test(v) ? v : null);
// Builds a new object from named fields. Never spread or forward the payload.
export function cleanEvent(root: string, p: HookPayload | null | undefined): CleanEvent | null {
  if (!p || typeof p !== 'object' || !EVENTS.has(p.hook_event_name)) return null;
  const e: CleanEvent = { event: p.hook_event_name as HookEvent, session: word(p.session_id), agent: word(p.agent_id), agentType: word(p.agent_type), tool: word(p.tool_name), call: word(p.tool_use_id), path: null, added: [], created: false };
  const asked = p.tool_input?.file_path ?? p.tool_input?.notebook_path;
  if (asked === undefined) return e;
  const rel = safeRel(root, asked);
  if (!rel || isIgnored(root, rel)) return e; // the agent is somewhere we do not show
  e.path = rel;
  if (e.event !== 'PostToolUse') return e;
  const r = p.tool_response;
  if (e.tool === 'Write' && r?.type === 'create') { e.created = true; return e; } // every line is new
  for (const h of (Array.isArray(r?.structuredPatch) ? r.structuredPatch : []) as (PatchHunk | null)[]) {
    let n = h?.newStart as number;
    if (!Number.isInteger(n) || !Array.isArray(h!.lines)) continue;
    for (const l of h!.lines as string[]) { if (l[0] === '+') e.added.push(n++); else if (l[0] === ' ') n++; }
  }
  return e;
}
