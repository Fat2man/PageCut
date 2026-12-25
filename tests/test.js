const test = require('node:test')
const assert = require('node:assert/strict')
const PDFLib = require('pdf-lib')
const {selection, formatPages, togglePage} = require('../src/core/pdf/selection.ts')
const {extract, mergePlan, mergePDF} = require('../src/core/pdf/merge.ts')
const {splitPlan, chapterStarts} = require('../src/core/pdf/split.ts')
const {partName} = require('../src/services/naming.ts')

test('逐页、固定页数和均分覆盖全部页面，余数分配正确', () => {
  const groups = (mode, value) => splitPlan(10, mode, value).map(p => formatPages(p.indices))
  assert.equal(groups('each').length, 10)
  assert.deepEqual(groups('fixed', '4'), ['1-4','5-8','9-10'])
  assert.deepEqual(groups('fixed', '11'), ['1-10'])
  assert.deepEqual(groups('equal', '3'), ['1-4','5-7','8-10'])
  for (const value of ['', '0', '-1', '1.2', '11']) assert.throws(() => groups('equal', value))
})

test('自定义区间保留各份独立顺序，切分点去重且按页序排列', () => {
  assert.deepEqual(splitPlan(8,'custom','5,1-2，5；1,8').map(p => p.indices), [[4,0,1],[0,7]])
  assert.deepEqual(splitPlan(8,'cuts','6,2，2').map(p => p.indices), [[0,1],[2,3,4,5],[6,7]])
  for (const value of ['0','8','1,','1-4']) assert.throws(() => splitPlan(8,'cuts',value))
  assert.throws(() => splitPlan(8,'custom','1-2;'), /第 2 份/)
  assert.throws(() => splitPlan(8,'custom','9'), /第 1 份/)
})

test('一级书签按物理页排序，忽略坏目标和重复页，保留前置页', async () => {
  const chapters = await chapterStarts({
    numPages: 8,
    getOutline: async () => [{title:'乙',dest:[5]},{title:'甲',dest:'a'},{title:'重',dest:[5]},{dest:'bad'}],
    getDestination: async name => name === 'a' ? [{num:10,gen:0}] : null,
    getPageIndex: async () => 2
  })
  const parts = splitPlan(8,'bookmarks','',chapters)
  assert.deepEqual(parts.map(p => [p.title, formatPages(p.indices)]), [['前置页','1-2'],['甲','3-5'],['乙','6-8']])
  assert.throws(() => splitPlan(1,'bookmarks','',[]), /书签/)
  assert.equal(partName('合同', parts[1], 1, 'pages'), '合同_002_3-5.pdf')
  assert.equal(partName('../合同', {title:'../甲:乙'}, 0, 'title'), '_合同_001__甲_乙.pdf')
  assert.ok(Buffer.byteLength(partName('报告'.repeat(30), {title:'章节'.repeat(80)}, 1, 'title')) < 255)
})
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
test('点选后保留输入顺序，取消中间页会拆分区间', () => {
  const pages = selection('9, 2-4，3', 9)
  assert.equal(formatPages(pages), '9, 2-4')
  assert.equal(formatPages(togglePage(pages, 2)), '9, 2, 4')
  assert.equal(formatPages(togglePage([0], 0)), '')
  assert.deepEqual(selection(formatPages(togglePage(pages, 4)), 9), [8,1,2,3,4])
})
test('Shift 连选向前或向后追加未选页，保留已有顺序和原始输入', () => {
  const pages = [8, 2]
  assert.deepEqual(togglePage(pages, 5, 2), [8,2,3,4,5])
  assert.deepEqual(togglePage(pages, 0, 2), [8,2,0,1])
  assert.deepEqual(pages, [8,2])
})

async function part(width, indices) {
  const source = await PDFLib.PDFDocument.create()
  for (let i = 1; i <= 3; i++) source.addPage([width + i, 600])
  return { source, indices }
}

async function widths(entries, mode) {
  const pdf = await PDFLib.PDFDocument.load(await mergePDF(entries, mode))
  assert.equal(pdf.getPageCount(), mergePlan(entries, mode).length)
  return pdf.getPages().map(page => page.getWidth())
}

test('顺序合并保留每份选页及顺序，空白页继承上页尺寸和旋转', async () => {
  const a = await part(300, [2, 0])
  const b = await part(400, [1])
  a.source.getPage(0).setRotation(PDFLib.degrees(90))
  assert.deepEqual(await widths([a, b]), [303,301,402])
  assert.deepEqual(await widths([b, a, b], 'blank'), [402,402,303,301,301,402])
  const doc = await PDFLib.PDFDocument.load(await mergePDF([a,b], 'blank'))
  assert.equal(doc.getPage(2).getRotation().angle, 90)
  assert.equal(a.source.getPageCount(), 3)
})

test('交叉合并依照正背选页顺序，允许背面倒序和单独尾页', async () => {
  const a = await part(500, [0, 1, 2])
  const b = await part(600, [2, 0])
  assert.deepEqual(await widths([a,b], 'alternate'), [501,603,502,601,503])
  assert.deepEqual(await widths([a,b], 'reverseBack'), [501,601,502,603,503])
  assert.deepEqual(b.indices, [2,0])
  assert.throws(() => mergePlan([a,b,a], 'alternate'), /两份/)
  assert.throws(() => mergePlan([b,a], 'reverseBack'), /正面多一页/)
  assert.throws(() => mergePlan([a,{ indices: [] }]), /至少选择一页/)
})

test('拖拽页序按原文档缝隙插入，向前向后和多选均不丢页', () => {
  const { pageMovePlan } = require('../src/core/pdf/history.ts')
  assert.deepEqual(pageMovePlan(5,[0],3), {order:[1,2,0,3,4],start:2})
  assert.deepEqual(pageMovePlan(5,[4],0), {order:[4,0,1,2,3],start:0})
  assert.deepEqual(pageMovePlan(6,[3,1],6), {order:[0,2,4,5,1,3],start:4})
  assert.deepEqual(pageMovePlan(6,[1,4],3), {order:[0,2,1,4,3,5],start:2})
  for (const gap of [1,2,3,6,-1]) assert.equal(pageMovePlan(5,[1,2],gap),null)
  assert.equal(pageMovePlan(5,[5],0),null)
  assert.equal(pageMovePlan(1,[0],1),null)
})
