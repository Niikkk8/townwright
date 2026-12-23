// Hook command: forwards the payload to the local world server. Silent, always exits 0.
// The server cleans it with cleanEvent() before anything reaches a browser.
let s = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (s += d));
process.stdin.on('end', async () => {
  try { await fetch(`http://127.0.0.1:${Number(process.argv[2]) || 4823}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: s, signal: AbortSignal.timeout(1000) }); } catch {}
  process.exit(0);
});
