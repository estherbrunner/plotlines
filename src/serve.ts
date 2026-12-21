/** node src/serve.ts: serves dist/ at http://localhost:8080 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript' }
createServer(async (req, res) => {
  const path = normalize(new URL(req.url ?? '/', 'http://x').pathname)
  try {
    const body = await readFile(join('dist', path.endsWith('/') ? 'index.html' : path))
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(body)
  } catch { res.writeHead(404).end() }
}).listen(8080, '127.0.0.1', () => console.log('http://localhost:8080'))
