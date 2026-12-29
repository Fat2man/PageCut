import { buildSync } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

export function resources(root: string) {
  const termsByVersion = new Map<string, string>()
  // Resolve each dependency from its parent. The PDF libraries use different
  // versions of pako, and nested packages may also bring their own tslib.
  function include(name: string, parent = root, recursive = false) {
    let dir = path.join(parent, 'node_modules', name)
    while (!fs.existsSync(path.join(dir, 'package.json'))) {
      if (parent === root || parent === path.dirname(parent)) throw Error('Missing package: ' + name)
      parent = path.dirname(parent)
      dir = path.join(parent, 'node_modules', name)
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    const id = name + '@' + pkg.version
    if (termsByVersion.has(id)) return
    const files = fs.readdirSync(dir).filter((f) => /^(license|copyrightnotice|notice)\b/i.test(f))
    if (!files.length) throw Error('Missing license: ' + id)
    const texts = files.map((file) => fs.readFileSync(path.join(dir, file), 'utf8'))
    if (name === 'pako') {
      // pako's LICENSE covers MIT. Its bundled zlib carries an additional notice.
      const source = fs.readFileSync(path.join(dir, 'lib/zlib/inflate.js'), 'utf8')
      const notice = source.match(/^(?:\/\/[^\n]*\n)+/m)
      if (!notice) throw Error('Missing zlib notice: ' + id)
      texts.push(notice[0])
    }
    termsByVersion.set(id, texts.join('\n').replace(/[ \t]+$/gm, ''))
    if (recursive) {
      for (const dep of Object.keys(pkg.dependencies ?? {})) include(dep, dir, true)
    }
  }
  for (const name of [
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
  ])
    include(name)
  include('@libpdf/core', root, true)
  const notices = Array.from(termsByVersion, ([id, text]) => id + '\n' + text).join('\n')
  // Pack each resource separately so the browser only inflates fonts and maps it needs.
  const pdfjs = path.join(root, 'node_modules/pdfjs-dist')
  const assets: Record<string, string> = {}
  const worker = buildSync({
    entryPoints: [path.join(root, 'src/core/pdf/password.worker.ts')],
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    bundle: true,
    minify: true,
    write: false
  })
  assets['password.js'] = gzipSync(worker.outputFiles[0].contents).toString('base64')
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
