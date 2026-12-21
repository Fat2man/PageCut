const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const notices = ['pdf-lib','pako','tslib','@pdf-lib/upng','@pdf-lib/standard-fonts']
  .map(name => {
    const dir = path.join(root, 'node_modules', name)
    const file = fs.readdirSync(dir).find(f => /^license/i.test(f))
    return name + '\n' + fs.readFileSync(path.join(dir, file), 'utf8')
  }).join('\n')
const scripts = ['node_modules/pdf-lib/dist/pdf-lib.min.js','src/core.js','src/ui.js']
  .map(file => '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n')
fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
fs.writeFileSync(path.join(root, 'dist/PageCut.html'), read('src/index.template.html')
  .replace('<!--logo-->', () => read('src/logo.svg').trim())
  .replace('<!--scripts-->', () => scripts)
  .replace('<!--licenses-->', () => (read('LICENSE') + '\n' + notices).replaceAll('&','&amp;').replaceAll('<','&lt;')))
