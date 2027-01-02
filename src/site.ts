/** What a static web server needs beside the bundled game: rules for caching, and the license of the font. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Assets have a hash in their name, so browsers keep them for a year; the page itself is asked for anew each time. The server compresses by itself: LiteSpeed sent copies compressed in advance without their type, and browsers saved the page as a file (T129). */
const HTACCESS = `# written by src/site.ts
AddType text/javascript .js
AddType font/woff2 .woff2
AddDefaultCharset utf-8

<IfModule mod_headers.c>
  Header set Cache-Control "no-cache"
  Header set X-Content-Type-Options "nosniff"
  <FilesMatch "-[A-Za-z0-9_-]{8}\\.(js|css|woff2)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>

# for Apache; LiteSpeed does this without being told
<IfModule mod_filter.c>
  <IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/css text/javascript
  </IfModule>
  <IfModule mod_brotli.c>
    AddOutputFilterByType BROTLI_COMPRESS text/html text/css text/javascript
  </IfModule>
</IfModule>
`

export const site = (): Plugin => {
  let out = ''
  return {
    name: 'site', apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir) },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'font-license.txt', source: readFileSync(new URL('./fonts/OFL.txt', import.meta.url)) }) },
    closeBundle() { writeFileSync(join(out, '.htaccess'), HTACCESS) },
  }
}
