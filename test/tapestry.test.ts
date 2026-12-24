import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chronicle } from '../server/chronicle.ts'
import { story, placard, MAX_SCENES } from '../tapestry/story.ts'
import { timeline, focus } from '../tapestry/timeline.ts'
import { tapestryPage } from '../server/tapestry.ts'

function repo() {
  const dir = mkdtempSync(path.join(tmpdir(), 'tap-'))
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=Ada Lovelace', '-c', 'user.email=a@b.c', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { env: { ...process.env, GIT_AUTHOR_DATE: '2026-03-04T23:30:00+0200', GIT_COMMITTER_DATE: '2026-03-04T23:30:00+0200' } })
  const put = (f, s) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), s) }
  const commit = (m) => { git('add', '-A', '-f'); git('commit', '-qm', m) }
  git('init', '-q')
  return { dir, git, put, commit, done: () => rmSync(dir, { recursive: true, force: true }) }
}

test('history: who, when, what fell, and nothing private', () => {
  const r = repo()
  r.put('src/a.js', 'one\ntwo\n'); r.put('.env', 'PRIVATE_VALUE=1\n'); r.put('old.js', 'x\n'); r.commit('feat: start </script><script>alert(1)</script>')
  unlinkSync(path.join(r.dir, 'old.js')); r.put('src/a.js', 'one\nthree\n'); r.commit('fix: use ghp_' + 'a1B2'.repeat(10))
  const { commits } = chronicle(r.dir)
  assert.equal(commits.length, 2)
  assert.equal(commits[0].author, 'Ada')
  assert.equal(commits[0].hour, 23, 'the hour is the one on the author\'s own clock')
  assert.deepEqual(commits[0].files.map((f) => f.path).sort(), ['old.js', 'src/a.js'], 'no .env')
  assert.equal(commits[1].subject, 'fix: a secret matter')
  const s = story({ name: 'thing', commits })
  assert.equal(s.scenes[1].kind, 'beast')
  assert.deepEqual(s.scenes[1].fallen, ['old.js'])
  assert.match(s.scenes[1].caption, /^BY NIGHT /)
  assert.doesNotMatch(JSON.stringify(s), /PRIVATE_VALUE|ghp_|\.env/)
  assert.match(placard(s.scenes[0]).detail, /4 March 2026, 23h/)
  if (existsSync(new URL('../dist-model/tapestry.html', import.meta.url))) {
    const { html } = tapestryPage(r.dir)
    assert.ok(!html.includes('</script><script>alert(1)'), 'a commit subject cannot close the script')
    assert.ok(!html.includes('PRIVATE_VALUE'))
  }
  r.done()
})

test('a long history is told in few scenes, and every commit is in one', () => {
  const commits = Array.from({ length: 200 }, (_, i) => ({ hash: (i + 1).toString(16).padStart(7, '0'), at: 1e9 + i * 5000 + (i % 31 === 0 ? 4e5 : 0) * i, hour: i % 24, day: '2026-01-02', author: 'Ada', subject: i % 9 === 0 ? 'fix: thing' : 'feat: thing', deps: 0, files: [{ path: `src/f${i}.js`, add: 10 + i, del: i % 4, status: 'A' }] }))
  const { scenes } = story({ name: 'big', commits })
  assert.equal(scenes.length, MAX_SCENES)
  assert.equal(scenes.reduce((n, s) => n + s.commits.length, 0), 200)
  assert.ok(scenes.every((s) => s.caption && !s.caption.includes('undefined')))
})

test('an empty repo still has something to say, and the camera only moves forward', () => {
  const r = repo()
  assert.equal(story(chronicle(r.dir)).scenes[0].kind, 'empty')
  r.done()
  const tl = timeline([{ w: 1500, stitches: [] }, { w: 1100, stitches: [] }, { w: 1400, stitches: [] }])
  let last = -Infinity
  for (let t = 0; t < tl.duration; t += 0.1) { const x = focus(tl, t); assert.ok(x >= last - 1e-9, `back at ${t}`); last = x }
})
