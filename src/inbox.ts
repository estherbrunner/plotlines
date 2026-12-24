/** Lets the page save reports to inbox/ while Vite serves it. */
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const LIMIT = 40e6
const git = (root: string, ...a: string[]) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim() } catch { return '' } }

/** writes picture, state and a line in notes.md; returns the name they share */
const file = (root: string, body: string) => {
  const { text, picture, state } = JSON.parse(body) as { text: string; picture: string; state: { month: number; options: { seed: number } } }
  const png = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(picture)
  if (typeof text !== 'string' || !png || typeof state?.month !== 'number') throw new Error('Incomplete report')
  const dir = join(root, 'inbox'), line = text.replace(/\s+/g, ' ').trim()
  const slug = line.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'report'
  const d = new Date(), two = (x: number) => String(x).padStart(2, '0')
  const name = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}-${slug}`
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${name}.png`), Buffer.from(png[1], 'base64'), { flag: 'wx' })
  // the version matters: a changed economy turns the same decisions into another city
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ text, commit: git(root, 'rev-parse', '--short', 'HEAD'), changed: git(root, 'status', '--porcelain', '--', 'src') !== '', ...state }, null, 1) + '\n', { flag: 'wx' })
  appendFileSync(join(dir, 'notes.md'), `- ${line} (city ${state.options.seed}, year ${1 + Math.floor(state.month / 12)}, ${name})\n`)
  return name
}

export const inbox = (): Plugin => ({
  name: 'inbox', apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/report', (req, res) => {
      const end = (code: number, text: string) => { res.statusCode = code; res.setHeader('content-type', 'text/plain'); res.end(text) }
      // only the page itself may write here, not another site open in the same browser
      let origin = ''
      try { origin = new URL(req.headers.origin ?? '').host } catch { /* none */ }
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' || origin !== req.headers.host) return end(403, 'Not allowed')
      const parts: Buffer[] = []
      let size = 0
      req.on('data', (b: Buffer) => { size += b.length; if (size <= LIMIT) parts.push(b) })
      req.on('end', () => {
        if (size > LIMIT) return end(413, 'The report is too large')
        try { end(200, file(server.config.root, Buffer.concat(parts).toString('utf8'))) } catch (e) { end(400, e instanceof Error ? e.message : String(e)) }
      })
    })
  },
})
