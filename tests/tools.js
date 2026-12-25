const test = require('node:test')
const assert = require('node:assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
const { chromium } = require('playwright-core')
const { unzipSync } = require('fflate')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

async function open(t) {
  const browser = await chromium.launch({ channel: process.env.PAGECUT_BROWSER || 'chrome' })
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  t.after(async () => { await browser.close(); assert.deepEqual(errors, []) })
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(path.resolve(__dirname, '../dist/PageCut.html')).href)
  return page
}
async function sample(count = 5, name = '样例.pdf') {
  const doc = await PDFDocument.create()
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage([300 + i,400])
    page.drawRectangle({x:20,y:20,width:60,height:40,color:rgb(1,0,0)})
  }
  return {name, mimeType:'application/pdf', buffer: Buffer.from(await doc.save())}
}
async function download(page, selector) {
  const ready = page.waitForEvent('download')
  await page.click(selector)
  return readFileSync(await (await ready).path())
}

test('页面编辑', async t => {
  const p = await open(t)
  await p.setInputFiles('#file', await sample())
  await p.fill('#range','2,4')
  await p.click('#turnLeft')
  const pdf = await PDFDocument.load(await download(p,'#whole'))
  assert.deepEqual(pdf.getPages().map(pg=>pg.getRotation().angle), [0,270,0,270,0])
  await p.click('#turnRight')
  await p.click('#removePages')
  const cut = await PDFDocument.load(await download(p,'#whole'))
  assert.deepEqual(cut.getPages().map(pg=>pg.getWidth()),[301,303,305])
  await p.click('#undoEdit')
  assert.equal(await p.inputValue('#range'),'2,4')
  await p.fill('#range','1-5')
  await p.click('#removePages')
  assert.match(await p.innerText('#status'),/至少/)
})

test('快捷选页', async t => {
  const p = await open(t)
  await p.setInputFiles('#file', await sample())
  for (const [choice, expected] of [['odd','1, 3, 5'],['invert','2, 4'],['reverse','4, 2'],['even','2, 4'],['all','1-5'],['clear','']]) {
    await p.click('[data-choice=' + choice + ']')
    assert.equal(await p.inputValue('#range'),expected)
  }
  await p.click('[data-choice=reverse]')
  const pdf = await PDFDocument.load(await download(p,'#save'))
  assert.deepEqual(pdf.getPages().map(pg => pg.getWidth()),[305,304,303,302,301])
  await p.setInputFiles('#file', await sample(2))
  await p.click('[data-choice=even]')
  assert.equal(await p.inputValue('.entry:last-child input'),'2')
  assert.equal(await p.inputValue('.entry:first-child input'),'5, 4, 3, 2, 1')
})

async function photo(p, w=80, h=40, type='image/png') {
  const encoded = await p.evaluate(({w,h,type}) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d').fillRect(0,0,w,h)
    return c.toDataURL(type).split(',')[1]
  },{w,h,type})
  return {name:'图'+w+'.'+type.slice(6), mimeType:type, buffer:Buffer.from(encoded,'base64')}
}

test('图片转PDF', async t => {
  const p = await open(t)
  await p.setInputFiles('#images',[await photo(p),await photo(p,40,60,'image/jpeg'),await photo(p,30,30,'image/webp')])
  await p.waitForSelector('#photos li')
  await p.dragAndDrop('#photos li:first-child','#photos li:last-child')
  await p.selectOption('#paper','native')
  await p.fill('#margin','0')
  const pdf = await PDFDocument.load(await download(p,'#photoSave'))
  assert.deepEqual(pdf.getPages().map(pg=>pg.getWidth()),[40,30,80])
  await p.selectOption('#paper','A3')
  await p.selectOption('#perSheet','2')
  await p.selectOption('#fit','cover')
  await p.click('#photoOpen')
  await p.waitForSelector('.thumb canvas')
  const out = await PDFDocument.load(await download(p,'#save'))
  assert.equal(out.getPageCount(),2)
  assert.ok(out.getPage(0).getHeight()>1100)
})

test('PDF转图片', async t => {
  const p = await open(t)
  await p.setInputFiles('#file', await sample())
  await p.fill('#range','3,1')
  await p.click('#toImages')
  await p.selectOption('#imageDpi','72')
  const files = unzipSync(await download(p,'#exportImage'))
  assert.deepEqual(Object.keys(files), ['样例_001_第3页.png','样例_002_第1页.png'])
  assert.equal(Buffer.from(Object.values(files)[0]).readUInt32BE(16),303)
  await p.selectOption('#imageLayout','long')
  const long = await download(p,'#exportImage')
  assert.equal(long.readUInt32BE(20),800)
  await p.fill('#imageRange','1')
  await p.selectOption('#imageFormat','webp')
  assert.equal((await download(p,'#exportImage')).toString('ascii',8,12),'WEBP')
  await p.selectOption('#imageFormat','jpeg')
  assert.equal((await download(p,'#exportImage')).readUInt16BE(0),0xffd8)
  await p.fill('#imageRange','8')
  await p.click('#exportImage')
  assert.match(await p.innerText('#imageStatus'),/页码/)
})

test('添加水印', async t => {
  const p = await open(t)
  await p.setInputFiles('#file', await sample(2))
  await p.fill('#range','2')
  await p.click('#turnRight')
  await p.click('#toStamp')
  await p.fill('#stampText','仅供内部使用')
  await p.click('#rememberStamp')
  await p.fill('#stampText','修改')
  await p.click('#restoreStamp')
  assert.equal(await p.inputValue('#stampText'),'仅供内部使用')
  await p.waitForSelector('#stampView canvas')
  const pdf = await PDFDocument.load(await download(p,'#stampSave'))
  assert.equal(pdf.getPageCount(),2)
  assert.equal(pdf.getPage(1).getRotation().angle,90)
  const count = page => page.node.Resources().lookup(require('pdf-lib').PDFName.of('XObject'))?.keys().length || 0
  assert.equal(count(pdf.getPage(0)),0)
  assert.equal(count(pdf.getPage(1)),1)
  await p.selectOption('#stampKind','image')
  await p.setInputFiles('#stampImage',await photo(p))
  await p.selectOption('#stampLayout','center')
  await p.fill('#stampOpacity','100')
  const output = await download(p,'#stampSave')
  await p.click('#closeStamp')
  await p.click('#change')
  await p.setInputFiles('#file',{name:'水印.pdf',mimeType:'application/pdf',buffer:output})
  await p.waitForSelector('.tile:nth-child(2) canvas')
  const center = await p.locator('.tile:nth-child(2) canvas').evaluate(c => c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0])
  assert.ok(center < 20)
})

test('批量处理', async t => {
  const p = await open(t)
  const inputs = [await sample(2),await sample(3)]
  const chooser = p.waitForEvent('filechooser')
  await p.click('[data-open=batchButton]')
  await (await chooser).setFiles(inputs)
  await p.waitForSelector('#batchList li')
  const run = async (button = '#runBatch') => {
    await p.click(button)
    await p.waitForSelector('#batchSave:enabled')
    return unzipSync(await download(p,'#batchSave'))
  }
  const last = await run()
  assert.deepEqual(Object.keys(last),['样例_001.pdf','样例_002.pdf'])
  assert.equal((await PDFDocument.load(last['样例_002.pdf'])).getPage(0).getWidth(),303)
  await p.selectOption('#batchRule','range')
  await p.fill('#batchRange','3')
  assert.equal(Object.keys(await run()).length,1)
  const report = JSON.parse((await download(p,'#batchReport')).toString())
  assert.equal(report[0].输出.length,0)
  await p.fill('#batchRange','1')
  const fixed = await run('#retryBatch')
  assert.equal((await PDFDocument.load(fixed['样例_001.pdf'])).getPage(0).getWidth(),301)
  assert.equal((await PDFDocument.load(fixed['样例_002.pdf'])).getPage(0).getWidth(),303)
  await p.selectOption('#batchAction','split')
  assert.equal(Object.keys(await run()).length,5)
  await p.selectOption('#batchAction','images')
  const imgs = await run()
  assert.equal(Object.keys(imgs).length,5)
  assert.equal(Buffer.from(Object.values(imgs)[0]).readUInt32BE(16),602)
  await p.selectOption('#batchAction','watermark')
  const stamped = await run()
  assert.equal((await PDFDocument.load(stamped['样例_001.pdf'])).getPageCount(),2)
  await p.selectOption('#batchAction','compress')
  assert.ok((await run())['样例_001.pdf'].length<=inputs[0].buffer.length)
  await p.selectOption('#batchAction','rename')
  await p.fill('#batchPrefix','归档')
  assert.ok(inputs[0].buffer.equals((await run())['归档_001.pdf']))
  await p.setViewportSize({width:390,height:844})
  assert.ok(await p.locator('#batch').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await p.click('#closeBatch')
  await p.waitForSelector('#mergeSave:enabled')
})
