// Generate the web-only PWA from the tested standalone HTML. Runs in Pages CI without npm install.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const dir = join(root, 'dist/site')
const read = (path) => readFileSync(join(root, path))
const standalone = read('dist/PageCut.html').toString()
const workerDirective = 'worker-src blob:;'
if (!standalone.includes(workerDirective) || !standalone.includes('</head>'))
  throw Error('Unexpected standalone template')
const online = standalone
  .replace(workerDirective, "worker-src 'self' blob:; manifest-src 'self';")
  .replace('img-src data: blob:', "img-src 'self' data: blob:")
  .replace(
    '</head>',
    '<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#116b59"></head>'
  )
const files = { 'index.html': online }
for (const name of ['manifest.webmanifest', 'pagecut-192.png', 'pagecut-512.png'])
  files[name] = read('pwa/' + name)
const worker = read('pwa/sw.js').toString()
const hash = createHash('sha256').update(worker)
for (const data of Object.values(files)) hash.update(data)
files['sw.js'] = worker.replace('__PAGECUT_VERSION__', hash.digest('hex').slice(0, 20))
mkdirSync(dir, { recursive: true })
for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, name), data)
