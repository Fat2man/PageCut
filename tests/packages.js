// Run against a freshly built, standalone dist/PageCut.html.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')
const { PDFDocument, PDFName, drawObject } = require('pdf-lib')
const { unzipSync } = require('fflate')

async function open(t) {
  const browser = await chromium.launch({ channel: process.env.PAGECUT_BROWSER || 'chrome' })
  const errors = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
  })
  const page = await browser.newPage({ offline: true, locale: 'zh-CN' })
  page.setDefaultTimeout(30000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) errors.push(request.url())
  })
  await page.goto(pathToFileURL(resolve(__dirname, '../dist/PageCut.html')).href)
  return page
}

async function sample(id, pages = 2, large = false) {
  const doc = await PDFDocument.create()
  // Same name, unique last-page width. Input pages have no watermark objects.
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([i === pages ? 160 + id : 120 + i, 180])
    page.drawText('Contract ' + id + ' / ' + i, { x: 10, y: 120, size: 9 })
    if (large) {
      const image = doc.context.stream(Buffer.alloc(1200 * 1024, 127), {
        Type: 'XObject',
        Subtype: 'Image',
        ColorSpace: 'DeviceGray',
        Width: 1200,
        Height: 1024,
        BitsPerComponent: 8
      })
      page.pushOperators(drawObject(page.node.newXObject('Scan', doc.context.register(image))))
    }
  }
  return { name: '合同.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}

async function batch(page, files, action, mode, limit) {
  await page.setInputFiles('#file', files)
  await page.click('#batchButton')
  await page.selectOption('#batchAction', action)
  if (action === 'contract') await page.fill('#batchText', '仅供归档')
  await page.selectOption('#packMode', mode)
  await page.fill('#packLimit', String(limit))
  await page.click('#runBatch')
  await page.waitForSelector('#batchReport:enabled', { timeout: 120000 })
  return page.locator('.packageRow')
}

async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
  return readFileSync(await file.path())
}

async function unpack(page, row) {
  return unzipSync(await download(page, row.locator('.packDownload')))
}

async function release(row) {
  await row.locator('.packRelease').click()
  await row.locator('.packConfirm').click()
  await row.locator('.packDownload:disabled').waitFor()
}

async function outputs(page) {
  return JSON.parse((await download(page, page.locator('#batchReport'))).toString()).map((item) => item.输出)
}

test('100 份同名合同按数量分包，逐份校验末页、水印和释放后的报告', async (t) => {
  const page = await open(t)
  const files = []
  for (let i = 1; i <= 100; i++) files.push(await sample(i))
  const rows = await batch(page, files, 'contract', 'count', 23)
  assert.equal(await rows.count(), 5)
  const names = []
  for (let i = 0; i < 5; i++) {
    const row = rows.nth(i)
    const parts = await unpack(page, row)
    assert.equal(Object.keys(parts).length, i === 4 ? 8 : 23)
    for (const [name, bytes] of Object.entries(parts)) {
      const id = names.length + 1
      assert.equal(name, '合同_' + String(id).padStart(3, '0') + '.pdf')
      const pdf = await PDFDocument.load(bytes)
      assert.equal(pdf.getPageCount(), 1, name)
      const last = pdf.getPage(0)
      assert.equal(last.getWidth(), 160 + id, name)
      const objects = last.node.Resources().lookup(PDFName.of('XObject'))
      assert.equal(objects.keys().length, 1, name)
      assert.equal(
        objects.lookup(objects.keys()[0]).dict.get(PDFName.of('Subtype')).toString(),
        '/Image',
        name
      )
      names.push(name)
    }
    await release(row)
  }
  assert.equal(new Set(names).size, 100)
  assert.deepEqual(
    await outputs(page),
    names.map((name) => [name])
  )
})

test('按体积分包，超限单文件独立成包且不改写原始字节', async (t) => {
  const page = await open(t)
  const files = [await sample(1), await sample(2, 1, true), await sample(3), await sample(4)]
  assert.ok(files[1].buffer.length > 1024 * 1024)
  const rows = await batch(page, files, 'rename', 'size', 1)
  assert.equal(await rows.count(), 3)
  for (const [i, ids] of [[1], [2], [3, 4]].entries()) {
    const parts = await unpack(page, rows.nth(i))
    assert.equal(Object.keys(parts).length, ids.length)
    for (const id of ids) assert.ok(files[id - 1].buffer.equals(parts['合同_00' + id + '.pdf']))
  }
})

test('多页转图按输出图片分包，模拟 ZIP 内存不足后原包可重试', async (t) => {
  const page = await open(t)
  const rows = await batch(page, [await sample(1, 3), await sample(2, 2)], 'images', 'count', 2)
  assert.equal(await rows.count(), 3)
  const first = await unpack(page, rows.first())
  await release(rows.first())

  // Fail just the next ZIP allocation. A retry must use the existing results,
  // without reprocessing input files or reviving the previously released part.
  await page.evaluate(() => {
    const NativeBlob = window.Blob
    window.Blob = class extends NativeBlob {
      constructor(parts, options) {
        if (options?.type === 'application/zip') {
          window.Blob = NativeBlob
          throw new RangeError('Simulated ZIP allocation failure')
        }
        super(parts, options)
      }
    }
  })
  await rows.nth(1).locator('.packDownload').click()
  await page.waitForSelector('#packError')
  assert.ok((await page.innerText('#packError')).trim())
  const second = await unpack(page, rows.nth(1))
  const third = await unpack(page, rows.last())
  assert.ok(await rows.first().locator('.packDownload').isDisabled())
  const packages = [first, second, third]
  assert.deepEqual(
    packages.map((part) => Object.keys(part).length),
    [2, 2, 1]
  )
  const report = await outputs(page)
  assert.deepEqual(
    report.map((group) => group.length),
    [3, 2]
  )
  const names = packages.flatMap((part) => Object.keys(part))
  assert.deepEqual(names, report.flat())
  assert.equal(new Set(names).size, 5)
  const widths = packages.flatMap((part) =>
    Object.values(part).map((image) => {
      const png = Buffer.from(image)
      assert.equal(png.toString('ascii', 1, 4), 'PNG')
      return png.readUInt32BE(16)
    })
  )
  assert.deepEqual(widths, [242, 244, 322, 242, 324])
})

test('128 MiB 累计输出暂停，释放后继续不重复生成', async (t) => {
  const page = await open(t)
  const input = await sample(1, 7, true)
  const { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } = require('node:fs')
  const dir = mkdtempSync(resolve(require('node:os').tmpdir(), 'pagecut-pack-'))
  const paths = []
  try {
    for (let i = 0; i < 17; i++) {
      const path = resolve(dir, 'archive-' + i + '.pdf')
      writeFileSync(path, input.buffer, { flag: 'wx' })
      paths.push(path)
    }
    const rows = await batch(page, paths, 'rename', 'size', 25)
    assert.match(await page.innerText('#packError'), /暂停/)
    const initial = await rows.count()
    assert.ok(initial > 1)
    const seen = new Set()
    const checkPart = async (row) => {
      const data = await download(page, row.locator('.packDownload'))
      assert.ok(data.length <= 25 * 1024 * 1024)
      for (const [name, bytes] of Object.entries(unzipSync(data))) {
        assert.ok(!seen.has(name))
        seen.add(name)
        assert.ok(input.buffer.equals(bytes))
      }
      await release(row)
    }
    for (let i = 0; i < initial; i++) await checkPart(rows.nth(i))
    assert.ok(seen.size < 17)
    assert.match(await page.innerText('.packages'), /0 KiB/)
    await page.click('#resumeBatch')
    await page.waitForSelector('#batchReport:enabled')
    for (let i = initial; i < (await rows.count()); i++) await checkPart(rows.nth(i))
    assert.equal(seen.size, 17)
    assert.equal((await outputs(page)).flat().length, 17)
  } finally {
    for (const path of paths) unlinkSync(path)
    rmdirSync(dir)
  }
})
test('失败项改页码重试，已释放包保持原状', async (t) => {
  const p = await open(t)
  await p.setInputFiles('#file', [await sample(1, 1), await sample(2, 3)])
  await p.click('#batchButton')
  await p.selectOption('#batchRule', 'range')
  await p.fill('#batchRange', '3')
  await p.selectOption('#packMode', 'count')
  await p.fill('#packLimit', '3')
  await p.click('#runBatch')
  const rows = p.locator('.packageRow')
  await p.waitForSelector('#batchReport:enabled')
  await unpack(p, rows.first())
  await release(rows.first())
  await p.fill('#batchRange', '1')
  await p.click('.retryOne')
  await p.waitForSelector('#batchReport:enabled')
  assert.equal(await rows.count(), 2)
  assert.ok(await rows.first().locator('.packDownload').isDisabled())
  assert.deepEqual(Object.keys(await unpack(p, rows.last())), ['合同_001.pdf'])
  assert.deepEqual(await outputs(p), [['合同_001.pdf'], ['合同_002.pdf']])
})
