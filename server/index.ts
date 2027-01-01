// Loopback only. Host is checked so a web page cannot reach this through DNS tricks,
// and POST needs a JSON content type and no Origin so a web page cannot fake agents.
import http from 'node:http'
import type { ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFile } from 'node:fs/promises'
import { createWriteStream, mkdirSync } from 'node:fs'
import type { WriteStream } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Town } from './town.ts'
import type { HowToWatch } from './town.ts'

const DIST = fileURLToPath(new URL('../dist-model/', import.meta.url))
const PAGES: Record<string, [file: string, type: string]> = { '/': ['city.html', 'text/html; charset=utf-8'], '/city.js': ['city.js', 'text/javascript; charset=utf-8'], '/blueprint': ['stage.html', 'text/html; charset=utf-8'], '/town': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/stage': ['stage.html', 'text/html; charset=utf-8'], '/stage.js': ['stage.js', 'text/javascript; charset=utf-8'] }
const PHOTO = /^\/city\/[a-z0-9]+\.(jpg|bin)$/ // the photographs of brick, stone and sky
const HEAD = {
  'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-resource-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'",
}
const MAX_BODY = 24e6 // Edit payloads carry the whole original file

export interface ServeOptions {
  root: string
  port: number // 0: any free one
  record?: string | null
  watch?: HowToWatch
  log?: (line: string) => void
}

export async function serve({ root, port, record = null, watch, log = () => {} }: ServeOptions) {
  const file = record && path.resolve(record), town = await new Town(root, { hide: file }).load()
  const clients = new Set<ServerResponse>()
  const started = Date.now()
  let tape: WriteStream | null = null
  town.on('trouble', log)
  town.on('message', (m) => {
    if (tape) tape.write(JSON.stringify({ t: Date.now() - started, ...m }) + '\n')
    const s = `data: ${JSON.stringify(m)}\n\n`
    for (const c of clients) c.write(s)
  })
  const srv = http.createServer(async (req, res) => {
    const end = (code: number, body: string | Buffer = '', type = 'text/plain') => { res.writeHead(code, { ...HEAD, 'content-type': type }); res.end(body) }
    const at = (srv.address() as AddressInfo).port, host = req.headers.host
    if (host !== `127.0.0.1:${at}` && host !== `localhost:${at}`) return end(403, 'wrong host')
    const site = req.headers['sec-fetch-site']
    if (site && site !== 'same-origin' && site !== 'none') return end(403, 'cross-site')
    const url = new URL(req.url!, 'http://x').pathname
    if (req.method === 'POST' && url === '/events') {
      if (req.headers.origin || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return end(403, 'hooks only')
      let size = 0; const parts: Buffer[] = []
      try {
        for await (const c of req as AsyncIterable<Buffer>) { if ((size += c.length) > MAX_BODY) { end(413); return req.destroy() } parts.push(c) }
        town.hook(JSON.parse(Buffer.concat(parts).toString('utf8')))
        return end(204)
      } catch { return end(400, 'bad json') }
    }
    if (req.method !== 'GET') return end(405)
    if (url === '/stream') {
      res.writeHead(200, { ...HEAD, 'content-type': 'text/event-stream' })
      res.write(`data: ${JSON.stringify({ ...town.snapshot(), root: town.root.split(path.sep).join('/'), start: town.start ?? null })}\n\n`) // the folder is for "open in your editor"; a recording never holds it
      clients.add(res)
      const beat = setInterval(() => res.write(': hi\n\n'), 20000)
      return req.on('close', () => { clearInterval(beat); clients.delete(res) })
    }
    const page: [file: string, type: string] | undefined = PHOTO.test(url) ? [url.slice(1), url.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream'] : PAGES[url]
    if (!page) return end(404)
    try { end(200, await readFile(path.join(DIST, page[0])), page[1]) } catch { end(PHOTO.test(url) ? 404 : 500, 'Not built yet. Run: npm run build') }
  })
  await new Promise<void>((ok, no) => { srv.once('error', no); srv.listen(port, '127.0.0.1', ok) })
  if (file) { // only now: a second start on a busy port must not wipe the first one's recording
    try {
      mkdirSync(path.dirname(file), { recursive: true })
      const t = createWriteStream(file)
      await new Promise((ok, no) => { t.once('open', ok); t.once('error', no) })
      t.on('error', (e) => { tape = null; log(`Recording stopped: ${e.message}. The town keeps running.`) })
      t.write(JSON.stringify({ ...town.snapshot(), at: new Date().toISOString() }) + '\n'); tape = t
    } catch (e) { srv.close(); throw new Error(`Cannot record to ${file}: ${(e as Error).message}`) }
  }
  await town.watch(watch)
  return {
    town, url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}/`,
    async close() { town.close(); for (const c of clients) c.end(); srv.closeAllConnections(); srv.close(); if (tape) await new Promise<void>((r) => tape!.end(r)) },
  }
}
