const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { PDFDocument, rgb } = require('pdf-lib')
const { chromium } = require('playwright-core')

const url = pathToFileURL(path.resolve(__dirname, '../dist/PageCut.html')).href
const tile = number => '.tile[data-index="' + (number - 1) + '"]'
const thumb = number => tile(number) + ' .thumb'

async function fixture() {
  const doc = await PDFDocument.create()
  for (let i = 1; i <= 9; i++) {
    const page = doc.addPage([400 + i, i === 2 ? 200 : 600])
    page.drawRectangle({ x: 10, y: 10, width: 380, height: 160, color: rgb(1, 0, 0) })
  }
  return { name: '选页测试.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}

async function downloaded(page) {
  const ready = page.waitForEvent('download')
  await page.click('#save')
  const stream = await (await ready).createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  const pdf = await PDFDocument.load(Buffer.concat(chunks))
  return pdf.getPages().map(p => p.getWidth())
}

test('断网单文件预览、选页、翻页、导出和回退', async t => {
  const browser = await chromium.launch({ channel: process.env.PAGECUT_BROWSER || 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  page.setDefaultTimeout(10000)
  await page.goto(url)
  await page.click('#demo')
  await page.waitForSelector(thumb(50) + ' canvas')
  assert.equal(page.workers().length, 1)
  assert.equal(await page.locator('.thumb[aria-pressed=true]').count(), 31)
  assert.ok(await page.locator('#grid canvas').count() < 60)
  await page.fill('#pageNumber', '200')
  await page.click('#jump button')
  await page.waitForSelector(thumb(200) + ' canvas')
  await page.waitForSelector(thumb(50) + ' canvas', { state: 'detached' })
  await page.click('#expand')
  assert.ok(await page.isHidden('#grid'))
  await page.click('#expand')
  await page.click('#change')
  await page.setViewportSize({ width: 390, height: 844 })
  const file = await fixture()
  await page.setInputFiles('#file', file)
  await page.waitForSelector(thumb(2) + ' canvas')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.ok(await page.locator(thumb(2) + ' canvas').evaluate(c => {
    const [r, g, b] = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data
    return r > 240 && g < 10 && b < 10
  }))
  assert.equal(await page.inputValue('#range'), '')
  await page.fill('#range', '9, 2-4，3')
  assert.equal(await page.getAttribute(thumb(2), 'aria-pressed'), 'true')
  await page.dblclick(thumb(2))
  await page.waitForSelector('#large canvas')
  await page.click('#closeViewer')
  assert.equal(await page.inputValue('#range'), '9, 2-4，3')
  await page.click(thumb(3))
  await page.click(thumb(6), { modifiers: ['Shift'] })
  assert.equal(await page.inputValue('#range'), '9, 2, 4, 3, 5-6')
  await page.click(tile(2) + ' .zoom')
  await page.waitForSelector('#large canvas')
  await page.keyboard.press('ArrowLeft')
  await page.waitForSelector('#large canvas')
  assert.ok(await page.isDisabled('#prev'))
  await page.click('#pick')
  await page.keyboard.press('Escape')
  assert.deepEqual(await downloaded(page), [409,402,404,403,405,406,401])
  await page.fill('#range', '10')
  assert.ok(await page.isDisabled('#save'))
  await page.click(thumb(1))
  assert.equal(await page.inputValue('#range'), '10')

  // Replace a document while its worker may still be initializing.
  await page.click('#change')
  await page.click('#demo')
  await page.click('#change')
  await page.setInputFiles('#file', file)
  await page.waitForSelector(thumb(1) + ' canvas')
  assert.equal(await page.locator('.tile').count(), 9)
  await page.click('#change')
  await page.evaluate(() => { window.Worker = undefined })
  await page.setInputFiles('#file', file)
  await page.getByText('预览不可用', { exact: false }).waitFor()
  await page.fill('#range', '3, 1')
  assert.deepEqual(await downloaded(page), [403,401])
  assert.deepEqual(errors, [])
})
