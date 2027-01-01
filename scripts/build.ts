// Bundles the pages into dist-model/ and the program into dist/. Each page is one script and one file with its fonts inside.
import { build } from 'esbuild'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { NAME } from '../brand.ts'
import { kit } from './bake.ts'
import type { Plugin } from 'esbuild'
const at = (p: string) => new URL('../' + p, import.meta.url)
const SRC = process.argv[2] === 'paint' ? 'web/' : 'model/', DIST = process.argv[2] === 'paint' ? 'dist-paint/' : 'dist-model/' // the first, painted look is kept until this one is approved
mkdirSync(at(DIST), { recursive: true })
// the models, baked into the script (see bake.ts)
const models: Plugin = { name: 'kit', setup: (b) => { b.onResolve({ filter: /^virtual:kit$/ }, () => ({ path: 'kit', namespace: 'kit' })); b.onLoad({ filter: /./, namespace: 'kit' }, () => ({ contents: JSON.stringify(kit()), loader: 'json' })) } }
const r = await build({ plugins: [models], entryPoints: [fileURLToPath(at(SRC + 'main.ts'))], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' })
// top level await needs a module, a plain script tag needs a function
writeFileSync(at(DIST + 'app.js'), `/*! three.js, MIT, (c) three.js authors */\n(async()=>{${r.outputFiles[0]!.text}})()`)
type Face = [family: string, weight: number, pkg: string]
const FONTS: Face[] = [...(process.argv[2] === 'paint' ? [['Bowlby One', 400, 'bowlby-one'] as Face] : []), ['JetBrains Mono', 600, 'jetbrains-mono'], ['Familjen Grotesk', 400, 'familjen-grotesk'], ['Familjen Grotesk', 600, 'familjen-grotesk'], ['Familjen Grotesk', 700, 'familjen-grotesk']]
const faces = (l: Face[]) => l.map(([n, w, p]) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(at(`node_modules/@fontsource/${p}/files/${p}-latin-${w}-normal.woff2`)).toString('base64')}) format("woff2")}`).join('\n'), css = faces(FONTS), SIGNS: Face[] = [['Overpass', 400, 'overpass'], ['Overpass', 500, 'overpass'], ['Overpass', 600, 'overpass'], ['Overpass', 700, 'overpass'], ['Overpass Mono', 400, 'overpass-mono']] // drawn from road sign lettering
writeFileSync(at(DIST + 'index.html'), readFileSync(at(SRC + 'index.html'), 'utf8').replaceAll('%NAME%', NAME).replace('%FONTS%', () => css))
// the licences of what ends up inside the page
const LIC = [['three.js', 'three/LICENSE'], ['routed-gothic', '../assets/fonts/RoutedGothic-LICENSE.md'], ...[...new Set([...FONTS, ...SIGNS].map((f) => f[2]))].map((p) => [p, `@fontsource/${p}/LICENSE`])]
writeFileSync(at(DIST + 'licenses.txt'), LIC.map(([n, p]) => `==== ${n}\n\n${readFileSync(at('node_modules/' + p), 'utf8').trim()}\n`).join('\n') + `\n==== 3D models\n\n${readFileSync(at('assets/CREDITS.md'), 'utf8').trim()}\n`)
// lettering of the drawing (?look=blueprint): traced from a draughtsman's template. Its plain dress comes first, so that the page can override it.
const DRAWN = `\n@font-face{font-family:"Routed Gothic";font-weight:400;src:url(data:font/ttf;base64,${readFileSync(at('assets/fonts/RoutedGothic-Regular.ttf')).toString('base64')}) format("truetype")}
.draft .sign,.draft #vignette{display:none}.draft,.draft body{background:#12171c}
.draft .card,.draft #tip,.draft .tag,.draft #say{background:#d8d1bf;color:#243648;border:1.5px solid #243648;border-radius:0;box-shadow:0 0 0 3px #d8d1bf,0 5px 18px #0007;font-family:"Routed Gothic",system-ui}.draft h1,.draft b{font-weight:400!important}.draft #count,.draft #keys p,.draft #agents span,.draft .tag span{color:#4a5c78}.draft #where{color:#243648}.draft #keys [aria-pressed=true]{background:#243648;color:#d8d1bf;border-radius:0}.draft #mapbox{background:#243e57}`
// the stage: the same feed, shown as code you can read while the agents write it
if (DIST === 'dist-model/') {
  const s = await build({ entryPoints: [fileURLToPath(at('stage/main.ts'))], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none', loader: { '.glb': 'base64' } })
  writeFileSync(at(DIST + 'stage.js'), `/*! three.js, MIT, (c) three.js authors */\n(async()=>{${s.outputFiles[0]!.text}})()`)
  writeFileSync(at(DIST + 'stage.html'), readFileSync(at('stage/index.html'), 'utf8').replaceAll('%NAME%', NAME).replace('%FONTS%', () => css + DRAWN))
}
// the city: the main page. Its photographs are separate files, so that a visit loads them once.
if (DIST === 'dist-model/') {
  const c = await build({ entryPoints: [fileURLToPath(at('city/main.ts'))], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' })
  writeFileSync(at(DIST + 'city.js'), `/*! three.js, MIT, (c) three.js authors */\n(async()=>{${c.outputFiles[0]!.text}})()`)
  writeFileSync(at(DIST + 'city.html'), readFileSync(at('city/index.html'), 'utf8').replaceAll('%NAME%', NAME).replace('%FONTS%', () => faces(SIGNS)))
  cpSync(at('assets/city/'), at(DIST + 'city/'), { recursive: true })
}
// the program: one file for Node, and the hook beside it. Both are as far from the package's root as their source is, so that
// '../dist-model/' and '../assets/' mean the same place in the source and in the package.
if (DIST === 'dist-model/') {
  const node = { bundle: true, format: 'esm', platform: 'node', target: 'node20' } as const
  await build({ ...node, entryPoints: [fileURLToPath(at('bin/town.ts'))], outfile: fileURLToPath(at('dist/town.js')) })
  await build({ ...node, entryPoints: [fileURLToPath(at('hooks/send.ts'))], outfile: fileURLToPath(at('dist/send.mjs')) })
}
console.log('built ' + DIST, (r.outputFiles[0]!.contents.length / 1e3).toFixed(0) + ' kB of script')
