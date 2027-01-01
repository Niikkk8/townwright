// Live check with a real clock, real keys and real edits on disk in the throwaway copy.
import { appendFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { open } from './browser.ts'
const D = 'demo/stray/', { b, p } = await open('http://127.0.0.1:4823/'), wait = (s: number) => p.waitForTimeout(s * 1000), at = () => p.evaluate(() => ({ mode: town.eye.mode, x: +town.eye.p.x.toFixed(1), z: +town.eye.p.z.toFixed(1), yaw: +town.eye.yaw.toFixed(2), lift: +town.eye.lift.toFixed(1), locked: !!document.pointerLockElement }))
const req: string[] = []; p.on('request', (r) => req.push(r.url()))
await p.click('#walk'); await wait(2.6); const a = await at(); await p.keyboard.down('w'); await wait(2); await p.keyboard.up('w'); await p.mouse.move(700, 300); await p.mouse.move(900, 320); await wait(.3); console.log('walk', JSON.stringify([a, await at()]))
await p.keyboard.press('/'); await p.keyboard.type('chat.ts'); await p.keyboard.press('Enter'); await wait(2.4); await p.mouse.wheel(0, -900); await wait(1); console.log('find + climb', JSON.stringify(await at()), await p.textContent('#file'), await p.textContent('#line'))
await p.screenshot({ path: 'shots/l1.png' })
await p.keyboard.press('/'); await p.keyboard.type('LICENSE'); await p.keyboard.press('Enter'); await wait(2.2)
const was = readFileSync(D + 'LICENSE', 'utf8'), t0 = Date.now(); writeFileSync(D + 'LICENSE', was.replace('Permission is hereby', 'Hello from the disk.\nA second line typed by a person, not an agent.\nPermission is hereby'))
await p.waitForFunction(() => [...town.world.town.values()].some((h) => h.path === 'LICENSE' && h.jobs.length)); console.log('disk edit on the wall after', Date.now() - t0, 'ms'); await wait(1.2); await p.screenshot({ path: 'shots/l2.png' }); writeFileSync(D + 'LICENSE', was); await wait(2)
writeFileSync(D + 'packages/app/src/tmp-new.ts', 'export const a = 1\n'); await wait(1.5); const has = () => p.evaluate(() => town.world.town.has('packages/app/src/tmp-new.ts')); const up = await has(); rmSync(D + 'packages/app/src/tmp-new.ts'); await wait(2); console.log('new file', up, 'deleted', !(await has()))
appendFileSync(D + '.env.local', 'CANARY=1\n'); await wait(1); console.log('env shown', await p.evaluate(() => [...town.world.town.keys()].some((k) => k.includes('.env')))); rmSync(D + '.env.local')
await p.keyboard.press('Escape'); await p.keyboard.press('m'); await wait(2); await p.mouse.click(700, 330); await wait(2.2); console.log('click on map', JSON.stringify(await at()), await p.textContent('#file'))
console.log('requests off this machine:', req.filter((u) => !u.startsWith('http://127.0.0.1:4823') && !/^(data|blob):/.test(u)).length)
await b.close()
