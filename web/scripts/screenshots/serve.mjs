// Static server with SPA fallback, so the built demo bundle can be screenshotted.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname } from 'node:path'

const root = process.argv[2] || 'dist'
const port = Number(process.argv[3] || 4173)
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.mp4': 'video/mp4', '.json': 'application/json',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.map': 'application/json',
}

createServer(async (req, res) => {
  try {
    const url = decodeURIComponent((req.url || '/').split('?')[0])
    let file = join(root, url)
    try {
      const s = await stat(file)
      if (s.isDirectory()) file = join(file, 'index.html')
    } catch {
      file = join(root, 'index.html')
    }
    const body = await readFile(file)
    res.setHeader('content-type', types[extname(file)] || 'application/octet-stream')
    res.setHeader('cache-control', 'no-store')
    res.end(body)
  } catch (e) {
    res.statusCode = 500
    res.end(String(e))
  }
}).listen(port, '127.0.0.1', () => console.log('serving ' + root + ' on ' + port))
