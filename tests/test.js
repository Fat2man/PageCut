const test = require('node:test')
const assert = require('node:assert/strict')
global.PDFLib = require('pdf-lib')
const {selection, extract} = require('../src/core')
test('200 页中提取 50-80，逐页检查原始宽度', async () => {
  const doc = await PDFLib.PDFDocument.create()
  for (let i = 1; i <= 200; i++) doc.addPage([300+i,600])
  const out = await PDFLib.PDFDocument.load(await extract(doc,selection('50-80',200)))
  assert.deepEqual(out.getPages().map(p => p.getWidth()),Array.from({length:31},(_,i)=>350+i))
  assert.equal(doc.getPageCount(),200)
})
test('单页、边界、多段、去重和排序', () => {
  assert.deepEqual(selection('200， 1–3, 2, 5至6',200),[199,0,1,2,4,5])
  assert.deepEqual(selection('1',1),[0])
})
test('拒绝非法页码', () => {
  for (const value of ['','0','-1','1-201','80-50','2.5','1,','abc'])
    assert.throws(() => selection(value,200))
})
