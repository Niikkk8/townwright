import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { readSafe } from '../server/deny.ts'
const out = process.argv[2], root = 'demo/stray'; mkdirSync(out, { recursive: true })
const P = ['packages/relay/src/server/limits.ts', 'packages/relay/src/server/chat.ts', 'packages/relay/src/server/visits.ts', 'packages/relay/src/server/store.ts', 'packages/relay/src/server/config.ts', 'packages/relay/src/server/relay.ts', 'packages/app/src/behaviour/cat.ts', 'packages/app/src/behaviour/notes.ts', 'packages/app/src/behaviour/visitor.ts', 'packages/app/src/behaviour/world.ts', 'packages/art/src/cat/poses.mjs', 'packages/art/src/cat/palette.mjs', 'packages/art/src/cat/build.mjs', 'packages/relay/src/server/main.ts']
const files = P.map((p) => ({ name: p.split('/').pop(), lines: readSafe(root, p, { listed: true })!.lines.slice(0, 92) }))
// the real edit from the recorded session
const ed = readFileSync('recordings/stray.jsonl', 'utf8').split('\n').filter((l) => l.includes('"edit"')).map((l) => JSON.parse(l)).find((e) => e.path.endsWith('server.ts')), h = ed.hunks[0]
const before = execFileSync('git', ['-C', root, 'show', 'HEAD:' + ed.path], { encoding: 'utf8' }).split('\n')
const mk = (from: number, to: number) => ({ name: 'server.ts', lines: before.slice(from, to), at: h.at - from, add: h.add })
const js = (await build({ entryPoints: ['proto/proto.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false })).outputFiles[0]!.text
const font = (n: string, w: number, p: string) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${p}/files/${p}-latin-${w}-normal.woff2`).toString('base64')})}`
const css = [font('JetBrains Mono', 600, 'jetbrains-mono'), font('JetBrains Mono', 800, 'jetbrains-mono'), font('Familjen Grotesk', 600, 'familjen-grotesk'), font('Familjen Grotesk', 700, 'familjen-grotesk')].join('')
for (const [f, kind, title, edit] of [['a', 'model', 'A. White model', mk(20, 63)], ['b', 'night', 'B. Night hall', mk(20, 63)], ['c', 'land', 'C. The file is the ground', mk(22, 100)]])
  writeFileSync(`${out}/${f}.html`, `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>${title}</title><style>${css}
body{margin:0;overflow:hidden;background:#889;font:600 15px "Familjen Grotesk"}canvas{display:block;touch-action:none}p{position:fixed;left:20px;bottom:14px;margin:0;color:var(--fg)}i{position:absolute;opacity:0;font:800 9px "JetBrains Mono"}b{position:absolute;opacity:0;font:700 9px "Familjen Grotesk"}</style>
<p>Drag to look, WASD to walk, R to restart</p><i>x</i><i style="font-weight:600">x</i><b>x</b><script>window.KIND='${kind}';window.DATA=${JSON.stringify({ files, edit }).replaceAll('<', '\\u003c')}</script><script type=module>${js.replaceAll('</script', '<\\/script')}</script>`)
