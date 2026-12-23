import { open } from './browser.ts'
const { b, p } = await open(process.argv[2] + '?manual', { w: 1920, h: 1080 })
console.log(await p.evaluate(() => { const T = town, gl = T.renderer.getContext(), px = new Uint8Array(4), out = {}
  for (let i = 0; i < 30; i++) T.frame(1 / 30, false)
  const ms = (f, n = 14) => { f(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = performance.now(); for (let i = 0; i < n; i++) { f(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) } return +((performance.now() - a) / n).toFixed(1) }
  const R = () => T.renderer.render(T.scene, T.cam), all = (o) => { const w = {}; w.full = ms(R); w.shadow = +(ms(() => { T.renderer.shadowMap.needsUpdate = true; R() }) - w.full).toFixed(1); w.heights = ms(() => T.light.heights()); w.cpu = ms(() => T.frame(1 / 60, false))
    for (const [k, m] of [['boards', [...T.town.lines.values()].map((x) => x.m)], ['boxes', [T.town.box.m]], ['trees', [T.town.kit.ball.m, T.town.kit.stem.m]], ['life', [T.life.set]], ['sea', [T.scene.children.find((c) => c.geometry?.type === 'CircleGeometry')]]]) { m.forEach((x) => (x.visible = false)); w['no ' + k] = ms(R); m.forEach((x) => (x.visible = true)) } out[o] = w }
  all('map'); T.act.follow(); for (let i = 0; i < 480; i++) T.frame(1 / 30, false); all('wall'); return JSON.stringify(out, null, 1) })); await b.close()
