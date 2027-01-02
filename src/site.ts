/** What a static web server needs beside the bundled game: compressed copies, rules for Apache, and licenses. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

/** Assets have a hash in their name, so browsers keep them for a year; the page itself is asked for anew each time. Without one of the modules the game still runs, only slower. */
const HTACCESS = `# written by src/site.ts
AddType text/javascript .js
AddType font/woff2 .woff2
AddDefaultCharset utf-8

<IfModule mod_headers.c>
  Header set Cache-Control "no-cache"
  Header set X-Content-Type-Options "nosniff"
  <FilesMatch "-[A-Za-z0-9_-]{8}\\.(js|css|woff2)(\\.br|\\.gz)?$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "\\.(html|js|css)(\\.br|\\.gz)?$">
    Header merge Vary "Accept-Encoding"
  </FilesMatch>
</IfModule>

# the copies compressed in advance, for browsers that understand them
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule ^$ index.html
  RewriteCond %{HTTP:Accept-Encoding} \\bbr\\b
  RewriteCond %{REQUEST_FILENAME}.br -f
  RewriteRule ^(.+)\\.(html|js|css)$ $1.$2.br [E=no-gzip:1,E=no-brotli:1,L]
  RewriteCond %{HTTP:Accept-Encoding} \\bgzip\\b
  RewriteCond %{REQUEST_FILENAME}.gz -f
  RewriteRule ^(.+)\\.(html|js|css)$ $1.$2.gz [E=no-gzip:1,E=no-brotli:1,L]
</IfModule>
<FilesMatch "\\.(html|js|css)\\.br$">
  RemoveLanguage .br
  AddEncoding br .br
</FilesMatch>
<FilesMatch "\\.(html|js|css)\\.gz$">
  RemoveType .gz
  AddEncoding gzip .gz
</FilesMatch>
`

export const site = (): Plugin => {
  let out = ''
  return {
    name: 'site', apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir) },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'font-license.txt', source: readFileSync(new URL('./fonts/OFL.txt', import.meta.url)) }) },
    // all files are there by now, those of the workers too
    closeBundle() {
      for (const f of readdirSync(out, { recursive: true, encoding: 'utf8' })) {
        if (!/\.(html|js|css)$/.test(f)) continue
        const path = join(out, f), data = readFileSync(path)
        writeFileSync(`${path}.br`, brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } }))
        writeFileSync(`${path}.gz`, gzipSync(data, { level: 9 }))
      }
      writeFileSync(join(out, '.htaccess'), HTACCESS)
    },
  }
}
