// node --require tsx/cjs tests/benchmark.js [--stress] [path to standalone HTML]
const { chromium } = require('playwright-core')
const { PDFDocument } = require('pdf-lib')
const { example } = require('../src/services/sample.ts')
const { strict: assert } = require('node:assert')
const { openSync, closeSync, writeFileSync, mkdtempSync, statSync, unlinkSync, rmdirSync } = require('node:fs')
const { tmpdir, freemem } = require('node:os')
const { pathToFileURL } = require('node:url')
const { resolve, join } = require('node:path')

const args = process.argv.slice(2)
const stress = args.includes('--stress')
const url = pathToFileURL(resolve(args.find(arg => arg !== '--stress') || 'dist/PageCut.html')).href

async function fixture(kind, count) {
  const doc = kind === 'demo' ? await example() : await PDFDocument.create()
  if (kind === 'demo') return Buffer.from(await doc.save())
  for (let i = 0; i < count; i++) {
    const width = kind === 'long' && i === count - 1 ? 596 : 595
    const page = doc.addPage(kind === 'mixed' && i % 2 ? [842, 595] : [width, 842])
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
  await page.goto(url)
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

// Stream real, distinct, uncompressed grey image objects to disk. Only one raster
// is retained here, and the browser receives a file path, not a 100+ MiB IPC payload.
function writeScan(file, pages) {
  const fd = openSync(file, 'wx')
  const offsets = [0]
  let position = 0
  function write(data) {
    const bytes = typeof data === 'string' ? Buffer.from(data, 'ascii') : data
    writeFileSync(fd, bytes)
    position += bytes.length
  }
  function object(body) {
    offsets.push(position)
    write(offsets.length - 1 + ' 0 obj\n' + body)
  }
  try {
    const width = 1200, height = 1700
    const pixels = Buffer.alloc(width * height)
    const kids = Array.from({ length: pages }, (_, i) => (3 + i * 3) + ' 0 R')
    write('%PDF-1.4\n')
    object('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
    object(`<< /Type /Pages /Count ${pages} /Kids [${kids.join(' ')}] >>\nendobj\n`)
    for (let i = 0; i < pages; i++) {
      const w = i === pages - 1 ? 596 : 595
      const id = 3 + i * 3
      const content = `q ${w} 0 0 842 0 0 cm /Scan Do Q\n`
      object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} 842] /Resources << /XObject << /Scan ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>\nendobj\n`)
      object(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`)
      object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /BitsPerComponent 8 /ColorSpace /DeviceGray /Length ${pixels.length} >>\nstream\n`)
      let seed = i + 1
      for (let j = 0; j < pixels.length; j++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        const x = j % width, y = Math.floor(j / width)
        pixels[j] = (y % 42 < 15 && x > 90 && x < 1100 && x % 16 > 3 ? 40 : 230) + (seed >>> 28)
      }
      write(pixels)
      write('\nendstream\nendobj\n')
    }
    const xref = position
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
    for (const offset of offsets.slice(1)) write(String(offset).padStart(10, '0') + ' 00000 n \n')
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  } finally {
    closeSync(fd)
  }
}

async function measureStress(browser, kind, pages) {
  const page = await browser.newPage({ locale: 'zh-CN', offline: true, viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(90000)
  const dir = mkdtempSync(join(tmpdir(), 'pagecut-stress-'))
  const file = join(dir, 'sample.pdf')
  const cdp = await page.context().newCDPSession(page)
  let timer, peak = 0, sampling = false, maxWorkers = 0
  const mib = n => +(n / 1048576).toFixed(1)
  // Same CDP sampling scope as the regular benchmark. Worker heaps and GPU
  // memory are outside this metric; report live Worker counts separately.
  async function memory() {
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
    return usedSize + backingStorageSize
  }
  try {
    if (kind === 'scan') writeScan(file, pages)
    else writeFileSync(file, await fixture(kind, pages), { flag: 'wx' })
    const bytes = statSync(file).size
    if (kind === 'scan') assert.ok(bytes > 100 * 1048576)
    page.on('worker', () => { maxWorkers = Math.max(maxWorkers, page.workers().length) })
    await page.goto(url)
    const beforeMiB = mib(await memory())
    // System snapshots include unrelated applications and cannot be attributed to the tab.
    const freeBefore = freemem()
    let freeMin = freeBefore
    await page.evaluate(() => {
      window.maxTiles = 0
      const observer = new MutationObserver(records => {
        if (records.some(r => r.target.id === 'grid' || r.target.querySelector?.('#grid'))) {
          window.maxTiles = Math.max(window.maxTiles, document.querySelectorAll('#grid .tile').length)
        }
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    timer = setInterval(async () => {
      if (sampling) return
      sampling = true
      freeMin = Math.min(freeMin, freemem())
      try { peak = Math.max(peak, await memory()) }
      catch { clearInterval(timer) }
      finally { sampling = false }
    }, 25)
    const start = performance.now()
    await page.setInputFiles('#file', file)
    await page.waitForSelector('#grid [data-index="0"] canvas')
    const first = performance.now()
    const last = '#grid [data-index="' + (pages - 1) + '"]'
    // Measure traversing the whole document, including the final visible frame.
    await page.locator('#grid').evaluate(async grid => {
      for (let frame = 1; frame <= 90; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        grid.scrollTop = (grid.scrollHeight - grid.clientHeight) * frame / 90
      }
    })
    await page.waitForSelector(last + ' canvas')
    const scrolled = performance.now()
    await page.click(last + ' .pageGrip')
    await page.fill('#movePosition', '1')
    await page.click('#moveForm .main')
    await page.waitForSelector('#grid [data-index="0"] .originalPage')
    await page.waitForSelector('#grid [data-index="0"] canvas')
    const moved = performance.now()
    await page.fill('#range', '1-2')
    const exportStart = performance.now()
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
    const result = await download.path()
    const exportMs = Math.round(performance.now() - exportStart)
    // Last page has a distinct width. Verify the actual download rather than
    // trusting the move indicator, without re-reading the large source file.
    const output = await PDFDocument.load(require('node:fs').readFileSync(result))
    assert.deepEqual(output.getPages().map(p => p.getWidth()), [596, 595])
    const maxTiles = await page.evaluate(() => window.maxTiles)
    assert.ok(maxTiles > 0)
    const workers = page.workers()
    const closed = Promise.all(workers.map(worker => worker.waitForEvent('close', { timeout: 15000 })))
    await page.click('#change')
    await closed
    await page.waitForSelector('#start')
    clearInterval(timer)
    const closedMiB = mib(await memory())
    await cdp.send('HeapProfiler.collectGarbage')
    const afterGCMiB = mib(await memory())
    console.log({
      kind, pages, bytes,
      firstMs: Math.round(first - start), scrollMs: Math.round(scrolled - first),
      moveMs: Math.round(moved - scrolled), exportMs, maxTiles, maxWorkers,
      systemFreeMiB: {before: mib(freeBefore), minimum:mib(freeMin), afterGC:mib(freemem())},
      workersAfterClose: page.workers().length, beforeMiB, peakMiB: mib(peak), closedMiB, afterGCMiB
    })
  } finally {
    clearInterval(timer)
    await page.close()
    if (require('node:fs').existsSync(file)) unlinkSync(file)
    rmdirSync(dir)
  }
}
async function main() {
  const browser = await chromium.launch({ channel: process.env.PAGECUT_BROWSER || 'chrome' })
  try {
    console.log(browser.version())
    if (stress) {
      for (const pages of [500, 1000]) await measureStress(browser, 'long', pages)
      await measureStress(browser, 'scan', 54)
      return
    }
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
