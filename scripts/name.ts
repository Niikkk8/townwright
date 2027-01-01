// Rename the whole thing. npm run name -- "New Name" new-name
import { readFileSync, writeFileSync } from 'node:fs'
import { NAME, SLUG } from '../brand.ts'
const [name, slug] = process.argv.slice(2)
if (!name || !/^[a-z0-9][a-z0-9._-]*$/.test(slug ?? '')) { console.error('npm run name -- "New Name" new-name'); process.exit(1) }
const at = (f: string) => new URL('../' + f, import.meta.url), put = (f: string, fn: (s: string) => string) => writeFileSync(at(f), fn(readFileSync(at(f), 'utf8')))
put('brand.ts', (s) => s.replace(`NAME = '${NAME}'`, () => `NAME = ${JSON.stringify(name)}`).replace(`NAME = ${JSON.stringify(NAME)}`, () => `NAME = ${JSON.stringify(name)}`).replace(`SLUG = '${SLUG}'`, `SLUG = '${slug}'`))
put('package.json', (s) => { const j = JSON.parse(s); j.name = slug; j.bin = { [slug!]: 'dist/town.js' }; return JSON.stringify(j, null, 2) + '\n' })
put('package-lock.json', (s) => { const j = JSON.parse(s); j.name = slug; j.packages[''].name = slug; j.packages[''].bin = { [slug!]: 'dist/town.js' }; return JSON.stringify(j, null, 2) + '\n' })
put('README.md', (s) => s.replaceAll(NAME, name).replaceAll(SLUG, slug!))
console.log(`${name} (${slug}). Now: npm run build, and record the picture in docs/ again if the old name shows in it.`)
