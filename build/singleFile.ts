import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { resources } from './pdfAssets'

const entry = '<script type="module" src="/src/app/main.ts"></script>'
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob: 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:">`

// Vite serves modules during development. The release has no external module,
// CSS or Worker request, including when opened directly from the filesystem.
export function singleFile(): Plugin {
  let root: string
  let packed: string
  function shell(html: string, offline: boolean) {
    const logo = readFileSync(join(root, 'src/assets/logo.svg')).toString('base64')
    return html
      .replace('<!--policy-->', offline ? policy : '')
      .replace('<!--favicon-->', 'data:image/svg+xml;base64,' + logo)
      .replace('<!--resources-->', () => (packed ??= resources(root)))
  }
  return {
    name: 'pagecut-offline',
    enforce: 'post',
    configResolved(config) {
      root = config.root
    },
    transformIndexHtml(html) {
      return shell(html, false)
    },
    generateBundle(_, bundle) {
      const output = Object.values(bundle)
      const js = output.find((file) => file.type === 'chunk' && file.isEntry)
      const css = output.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'))
      if (output.length !== 2 || js?.type !== 'chunk' || css?.type !== 'asset')
        this.error('Expected one JS entry and one CSS asset. Check the offline build.')
      const html = shell(readFileSync(join(root, 'index.html'), 'utf8'), true)
      if (!html.includes(entry)) this.error('Missing PageCut entry')
      const code = js.code.replace(new RegExp('</script', 'gi'), '<\\/script')
      const source = html
        .replace('</head>', () => '<style>' + css.source + '</style></head>')
        .replace(entry, () => '<script>' + code + '</script>')
      delete bundle[js.fileName]
      delete bundle[css.fileName]
      this.emitFile({ type: 'asset', fileName: 'PageCut.html', source })
    }
  }
}
