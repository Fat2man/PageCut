import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

export function resources(root: string) {
  const notices = [
    'pdf-lib',
    'pako',
    'tslib',
    '@pdf-lib/upng',
    '@pdf-lib/standard-fonts',
    'pdfjs-dist',
    'fflate',
    'vue',
    '@vue/runtime-dom',
    '@vue/runtime-core',
    '@vue/reactivity',
    '@vue/shared',
    'pinia'
  ]
    .map((name) => {
      const dir = path.join(root, 'node_modules', name)
      const file = fs.readdirSync(dir).find((f) => /^license/i.test(f))!
      return name + '\n' + fs.readFileSync(path.join(dir, file), 'utf8')
    })
    .join('\n')
  // Pack each resource separately so the browser only inflates fonts and maps it needs.
  const pdfjs = path.join(root, 'node_modules/pdfjs-dist')
  const assets: Record<string, string> = {}
  const licenses = ['PageCut adapts the PDF.js worker to a classic worker for offline file:// use.']
  for (const folder of ['build', 'cmaps', 'standard_fonts', 'wasm']) {
    for (const name of fs.readdirSync(path.join(pdfjs, folder)).sort()) {
      const file = path.join(pdfjs, folder, name)
      if (/^LICENSE(?!.*(?:QUICKJS|QCMS))/.test(name)) {
        licenses.push(
          'pdfjs-dist/' + folder + '/' + name + '\n' + fs.readFileSync(file, 'utf8').replace(/[ \t]+$/gm, '')
        )
      } else if (
        /^(?:pdf(?:\.worker)?\.min\.mjs|(?:jbig2|openjpeg)\.wasm|.+\.(?:ttf|pfb|bcmap))$/.test(name)
      ) {
        let data: Buffer | string = fs.readFileSync(file)
        if (name === 'pdf.worker.min.mjs') {
          // Chrome blocks module workers on file://. Keep PDF.js's automatic worker
          // initialization and remove only the ES module export and URL references.
          const code = data.toString()
          const tail = /export\{WorkerMessageHandler\};\s*$/
          if (!tail.test(code)) throw Error('Check PDF.js worker format before updating')
          data =
            '"use strict";\n' + code.replace(tail, '').replaceAll('import.meta.url', 'self.location.href')
        }
        assets[name] = gzipSync(data).toString('base64')
      }
    }
  }
  const terms = [fs.readFileSync(path.join(root, 'LICENSE'), 'utf8'), notices, ...licenses].join('\n')
  return (
    '<script type="application/json" id="assets">' +
    JSON.stringify(assets) +
    '</script><template id="notices">' +
    terms.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template>'
  )
}
