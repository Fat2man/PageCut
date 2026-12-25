const fs = require('node:fs')
const path = require('node:path')
const { gzipSync } = require('node:zlib')
const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const notices = ['pdf-lib','pako','tslib','@pdf-lib/upng','@pdf-lib/standard-fonts','pdfjs-dist','fflate']
  .map(name => {
    const dir = path.join(root, 'node_modules', name)
    const file = fs.readdirSync(dir).find(f => /^license/i.test(f))
    return name + '\n' + fs.readFileSync(path.join(dir, file), 'utf8')
  }).join('\n')
// Pack each resource separately so the browser only inflates fonts and maps it needs.
const pdfjs = path.join(root, 'node_modules/pdfjs-dist')
const assets = {}
const licenses = ['PageCut adapts the PDF.js worker to a classic worker for offline file:// use.']
for (const folder of ['build','cmaps','standard_fonts','wasm']) {
  for (const name of fs.readdirSync(path.join(pdfjs, folder)).sort()) {
    const file = path.join(pdfjs, folder, name)
    if (/^LICENSE(?!.*(?:QUICKJS|QCMS))/.test(name)) {
      licenses.push('pdfjs-dist/' + folder + '/' + name + '\n' + fs.readFileSync(file, 'utf8').replace(/[ \t]+$/gm, ''))
    } else if (/^(?:pdf(?:\.worker)?\.min\.mjs|(?:jbig2|openjpeg)\.wasm|.+\.(?:ttf|pfb|bcmap))$/.test(name)) {
      let data = fs.readFileSync(file)
      if (name === 'pdf.worker.min.mjs') {
        // Chrome blocks module workers on file://. Keep PDF.js's automatic worker
        // initialization and remove only the ES module export and URL references.
        const code = data.toString()
        const tail = /export\{WorkerMessageHandler\};\s*$/
        if (!tail.test(code)) throw Error('Check PDF.js worker format before updating')
        data = '"use strict";\n' + code.replace(tail, '').replaceAll('import.meta.url', 'self.location.href')
      }
      assets[name] = gzipSync(data).toString('base64')
    }
  }
}
const scripts = ['node_modules/pdf-lib/dist/pdf-lib.min.js','node_modules/fflate/umd/index.js',
  'src/core.js','src/split.js','src/preview.js','src/workspace.js','src/ui.js','src/split-ui.js','src/pictures.js','src/raster.js',
  'src/watermark.js','src/batch.js','src/page-order.js']
  .map(file => '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n')
fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
fs.writeFileSync(path.join(root, 'dist/PageCut.html'), read('src/index.template.html')
  .replace('<!--logo-->', () => read('src/logo.svg').trim())
  .replace('<!--favicon-->', () => 'data:image/svg+xml;base64,' + Buffer.from(read('src/logo.svg')).toString('base64'))
  .replace('<!--folder-->', () => read('src/folder.svg'))
  .replace('<!--workspaceStyles-->', () => read('src/workspace.css'))
  .replace('<!--scripts-->', () => '<script type="application/json" id="assets">' + JSON.stringify(assets) + '</script>\n' + scripts)
  .replace('<!--licenses-->', () => [read('LICENSE'), notices, ...licenses].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')))
