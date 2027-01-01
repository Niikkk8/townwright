import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, title } from '../stage/blocks.ts'

const names = (path: string, src: string) => blocks(path, src.split('\n')).map(title)

test('a file is cut at its top level declarations, imports together', () => {
  const src = "import a from 'a'\nimport b from 'b'\n\n// what it does\nexport function run(x) {\n  const inner = 1\n  return x\n}\n\nconst big = () => {\n  return 2\n}\n\nexport class Town {\n  hook() {}\n}"
  assert.deepEqual(names('a.mjs', src), ['imports', 'run()', 'big()', 'Town'])
  assert.equal(blocks('a.mjs', src.split('\n'))[1].from, 3, 'the comment above a function belongs to it')
})
test('every line belongs to exactly one block', () => {
  for (const [path, src] of [['a.js', "const a = `\nnot a declaration\n`\nfunction f() {}"], ['a.py', 'import os\n\ndef f():\n    pass\n\nclass C:\n    pass'], ['a.md', '# one\ntext\n## two\nmore'], ['a.json', '{\n"a": 1\n}'], ['empty.js', '']] as [string, string][]) {
    const lines = src.split('\n'), list = blocks(path, lines)
    assert.equal(list[0].from, 0, path); assert.equal(list.at(-1)!.to, Math.max(1, lines.length), path)
    for (let i = 1; i < list.length; i++) assert.equal(list[i].from, list[i - 1].to, path)
  }
  assert.ok(!names('a.js', "const a = `\nnot a declaration\n`\nfunction f() {}").includes('not a declaration'))
})
test('no file becomes a tower of hundreds', () => {
  assert.ok(blocks('a.js', Array.from({ length: 200 }, (_, i) => `function f${i}() {}`)).length <= 22)
})

test('imports are followed by relative path and by the source root alias', async () => {
  const { graph } = await import('../stage/links.ts')
  const files = new Map([['apps/web/src/app/page.tsx', ["import { db } from '@/lib/db'", "import x from './x'"]], ['apps/web/src/lib/db.ts', ['']], ['apps/web/src/app/x.ts', ['']]].map(([path, lines]) => [path, { path, lines }] as [string, { path: string; lines: string[] }]))
  const users = graph(files)
  assert.deepEqual([...users.get('apps/web/src/lib/db.ts')!], ['apps/web/src/app/page.tsx'])
  assert.deepEqual([...users.get('apps/web/src/app/x.ts')!], ['apps/web/src/app/page.tsx'])
})
