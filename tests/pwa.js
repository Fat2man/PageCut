// npm run test:pwa. Optional PAGECUT_TEST_INSTALL=1 uses a throwaway Chrome profile
// to test OS installation and removes only the app installed by this test.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')
const { PDFDocument } = require('pdf-lib')

const files = {
  'manifest.webmanifest': 'application/manifest+json',
  'index.html': 'text/html; charset=utf-8',
  'pagecut-192.png': 'image/png',
  'pagecut-512.png': 'image/png',
  'sw.js': 'text/javascript'
}
const channel = process.env.PAGECUT_BROWSER || 'chrome'
const site = join(__dirname, '../dist/site')

async function serve(t) {
  const state = { online: true, version: 1 }
  const server = createServer((req, res) => {
    if (!state.online) {
      req.socket.destroy()
      return
    }
    const path = new URL(req.url, 'http://localhost').pathname
    const file = path.slice('/PageCut/'.length) || 'index.html'
    if (!path.startsWith('/PageCut/') || !Object.hasOwn(files, file)) {
      res.writeHead(404).end()
      return
    }
    let data = readFileSync(join(site, file))
    if (file === 'sw.js') data = data.toString().replace("prefix + '", "prefix + 'v" + state.version + '-')
    if (file === 'index.html')
      data = data.toString().replace('<html ', '<html data-revision="' + state.version + '" ')
    res.writeHead(200, { 'Content-Type': files[file], 'Cache-Control': 'no-store' })
    res.end(data)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  state.url = 'http://127.0.0.1:' + server.address().port + '/PageCut/'
  return state
}
async function ready(p, url) {
  p.setDefaultTimeout(15000)
  await p.goto(url)
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await p.waitForSelector('#demo')
}
async function checkCache(p) {
  const resources = await p.evaluate(async () => {
    const keys = (await caches.keys()).filter((key) => key.startsWith('pagecut:'))
    const paths = []
    for (const key of keys)
      for (const req of await (await caches.open(key)).keys()) paths.push(new URL(req.url).pathname)
    return paths.sort()
  })
  assert.deepEqual(
    resources,
    Object.keys(files)
      .filter((n) => n !== 'sw.js')
      .map((n) => '/PageCut/' + n)
      .sort()
  )
}
test('PWA 子路径安装条件、离线重开、下载与非强制升级', async (t) => {
  const state = await serve(t)
  const browser = await chromium.launch({ channel, headless: true })
  t.after(() => browser.close())
  const context = await browser.newContext({ locale: 'en-US' })
  const first = await context.newPage()
  await ready(first, state.url)
  const session = await context.newCDPSession(first)
  const manifest = await session.send('Page.getAppManifest')
  assert.equal(JSON.parse(manifest.data).display, 'standalone')
  assert.ok(await first.isVisible('#installApp'))
  await checkCache(first)
  await first.close()

  state.online = false
  const p = await context.newPage()
  await ready(p, state.url)
  await p.click('#demo')
  await p.waitForSelector('#grid canvas')
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('#save')])
  assert.equal((await PDFDocument.load(readFileSync(await file.path()))).getPageCount(), 31)
  await checkCache(p)
  state.online = true
  state.version = 2
  await p.evaluate(async () => (await navigator.serviceWorker.ready).update())
  await p.waitForSelector('#applyUpdate')
  assert.ok(await p.isDisabled('#applyUpdate'))
  assert.equal(await p.inputValue('#range'), '50-80')
  assert.equal(await p.getAttribute('html', 'data-revision'), '1')
  const other = await context.newPage()
  await ready(other, state.url)
  await other.click('#demo')
  await other.waitForSelector('#grid canvas')
  await other.fill('#range', '17,21')
  await p.click('#change')
  await p.click('#applyUpdate')
  await p.waitForSelector('html[data-revision="2"]')
  await checkCache(p)
  await other.waitForSelector('#applyUpdate:disabled')
  assert.equal(await other.inputValue('#range'), '17,21')
  assert.equal(await other.getAttribute('html', 'data-revision'), '1')
  await other.close()
  state.online = false
  await p.reload()
  await p.waitForSelector('html[data-revision="2"]')
  await p.goto(pathToFileURL(join(__dirname, '../dist/PageCut.html')).href)
  assert.equal(await p.locator('link[rel=manifest],#pwaPanel').count(), 0)
  await p.click('#demo')
  await p.waitForSelector('#grid canvas')
})

if (process.env.PAGECUT_TEST_INSTALL === '1') {
  test('隔离配置安装、离线独立窗口启动与卸载', async (t) => {
    const state = await serve(t)
    const context = await chromium.launchPersistentContext('', { channel, headless: true })
    t.after(() => context.close())
    const p = context.pages()[0]
    await ready(p, state.url)
    const session = await context.newCDPSession(p)
    assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors, [])
    const { appId } = await session.send('Page.getAppId')
    const manifestId = appId || state.url
    assert.equal(manifestId, state.url)
    const cdp = await context.browser().newBrowserCDPSession()
    await assert.rejects(cdp.send('PWA.getOsAppState', { manifestId }), /Unknown web-app/)
    await cdp.send('PWA.install', { manifestId, installUrlOrBundleUrl: state.url })
    try {
      await cdp.send('PWA.getOsAppState', { manifestId })
      await cdp.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' })
      state.online = false
      const [standalone, launched] = await Promise.all([
        context.waitForEvent('page', { timeout: 15000 }),
        cdp.send('PWA.launch', { manifestId })
      ])
      await standalone.waitForSelector('#demo', { timeout: 15000 })
      const sourceWindow = await session.send('Browser.getWindowForTarget')
      const appWindow = await cdp.send('Browser.getWindowForTarget', { targetId: launched.targetId })
      assert.equal(standalone.url(), state.url)
      assert.notEqual(sourceWindow.windowId, appWindow.windowId)
      await standalone.waitForFunction(() => matchMedia('(display-mode: standalone)').matches, null, {
        timeout: 2000
      })
      await standalone.click('#demo')
      await standalone.waitForSelector('#grid canvas')
      await standalone.close()
    } finally {
      await cdp.send('PWA.uninstall', { manifestId })
    }
    await assert.rejects(cdp.send('PWA.getOsAppState', { manifestId }), /Unknown web-app/)
  })
}
