// node --require tsx/cjs tests/benchmark.js [path to standalone HTML]
const { chromium } = require('playwright-core')
const { PDFDocument } = require('pdf-lib')
const { example } = require('../src/services/sample.ts')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')

async function fixture(kind, count) {
  const doc = kind === 'demo' ? await example() : await PDFDocument.create()
  if (kind === 'demo') return Buffer.from(await doc.save())
  for (let i = 0; i < count; i++) {
    const page = doc.addPage(kind === 'mixed' && i % 2 ? [842, 595] : [595, 842])
    if (kind === 'scan') {
      // Deterministic raster pages with grey noise and rows of simulated text.
      const width = 1200,
        height = 1700
      let seed = i + 1
      const pixels = Buffer.alloc(width * height)
      for (let j = 0; j < pixels.length; j++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        const x = j % width,
          y = Math.floor(j / width)
        pixels[j] = (y % 42 < 15 && x > 90 && x < 1100 && x % 16 > 3 ? 40 : 230) + (seed >>> 28)
      }
      const image = doc.context.flateStream(pixels, {
        Type: 'XObject',
        Subtype: 'Image',
        ColorSpace: 'DeviceGray',
        Width: width,
        Height: height,
        BitsPerComponent: 8
      })
      const name = page.node.newXObject('Scan', doc.context.register(image))
      const { pushGraphicsState, popGraphicsState, scale, drawObject } = require('pdf-lib')
      page.pushOperators(pushGraphicsState(), scale(595, 842), drawObject(name), popGraphicsState())
    } else page.drawText(String(i + 1))
  }
  return Buffer.from(await doc.save())
}
async function measure(browser, kind, pages, count) {
  const buffer = await fixture(kind, pages)
  const files = Array.from({ length: count }, () => ({
    name: kind + '.pdf',
    mimeType: 'application/pdf',
    buffer
  }))
  const page = await browser.newPage({ locale: 'zh-CN', offline: true })
  const cdp = await page.context().newCDPSession(page)
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/PageCut.html')).href)
  let peak = 0,
    sampling = false
  const timer = setInterval(async () => {
    if (sampling) return
    sampling = true
    try {
      const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
      peak = Math.max(peak, usedSize + backingStorageSize)
    } catch {
      clearInterval(timer)
    } finally {
      sampling = false
    }
  }, 25)
  try {
    const start = performance.now()
    await page.setInputFiles('#file', files)
    await page.waitForSelector('.thumb canvas')
    const ready = performance.now()
    await page.click('#batchButton')
    const run = performance.now()
    await page.click('#runBatch')
    await page.waitForSelector('#batchSave:enabled')
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#batchSave')])
    await download.path()
    console.log({
      kind,
      pages,
      count,
      bytes: buffer.length * count,
      firstMs: Math.round(ready - start),
      zipMs: Math.round(performance.now() - run),
      peakMiB: +(peak / 1048576).toFixed(1)
    })
  } finally {
    clearInterval(timer)
    await page.close()
  }
}
async function main() {
  const browser = await chromium.launch({ channel: process.env.PAGECUT_BROWSER || 'chrome' })
  try {
    console.log(browser.version())
    for (const args of [
      ['demo', 200, 1],
      ['scan', 8, 1],
      ['mixed', 40, 1],
      ['duplicate', 10, 10]
    ])
      await measure(browser, ...args)
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
