// The tapestry as one html file: the script, the fonts and the history inside. No file contents, no network.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chronicle } from './chronicle.ts'
const DIST = fileURLToPath(new URL('../dist-model/', import.meta.url))
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src blob:; base-uri 'none'; form-action 'none'">`

export function tapestryPage(root) {
  const data = chronicle(root)
  // "<" is written as \u003c so no file name or commit subject can close the script it sits in
  const json = JSON.stringify(data).replaceAll('<', '\\u003c')
  const title = `The tapestry of ${data.name}`.replace(/[<>&]/g, '')
  const js = readFileSync(DIST + 'tapestry.js', 'utf8').replaceAll('</script', '<\\/script')
  const html = readFileSync(DIST + 'tapestry.html', 'utf8')
    .replace(/<meta charset[^>]*>/i, (m) => m + CSP)
    .replace('%TITLE%', () => title).replace('%DATA%', () => json).replace('%SCRIPT%', () => js)
  return { html, commits: data.commits.length, name: data.name }
}
