const test = require('node:test')
const assert = require('node:assert/strict')
const { PDFDocument } = require('pdf-lib')
const { createPinia, setActivePinia } = require('pinia')
const { TaskManager } = require('../src/core/task/manager.ts')
const { createEntry } = require('../src/core/pdf/document.ts')
const { applyEdit } = require('../src/core/pdf/history.ts')
const { runPipeline } = require('../src/features/workflow/pipeline.ts')
const { tools, launchers } = require('../src/services/tools.ts')
const { batchLabels, catalog } = require('../src/locales/catalog.ts')
const { batchFile } = require('../src/features/batch/execute.ts')
const { useDocuments } = require('../src/stores/documents.ts')
const { Archive } = require('../src/services/archive.ts')
const { unzipSync } = require('fflate')

async function fixture() {
  const pdf = await PDFDocument.create()
  for (let i = 1; i <= 4; i++) pdf.addPage([300 + i, 500])
  return createEntry(pdf, null, '3, 1')
}

test('任务互斥，取消清理结束后才可重入，过期进度不覆盖新任务', async () => {
  const tasks = new TaskManager()
  let old
  const first = tasks.run('first', async (ctx) => {
    old = ctx
    await ctx.yield()
  })
  tasks.cancel()
  assert.equal(tasks.state.phase, 'stopping')
  await assert.rejects(
    tasks.run('second', async () => {}),
    /等待/
  )
  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(tasks.state.phase, 'cancelled')
  await tasks.run('third', async (ctx) => {
    ctx.progress(1, 2)
    ctx.step('current')
    old.step('previous')
    old.progress(8, 9)
    assert.equal(tasks.state.step, 'current')
    assert.equal(tasks.state.completed, 1)
  })
  assert.equal(tasks.state.phase, 'done')
  await assert.rejects(
    tasks.run('test', async () => {
      throw Error('test')
    })
  )
  assert.equal(tasks.state.phase, 'failed')
})

test('编辑历史脱离 DOM 和 Vue 运行，撤销恢复原文档与选区', async () => {
  const source = await fixture()
  assert.ok(!('row' in source))
  const deleted = await applyEdit(source, 'delete')
  assert.equal(deleted.total, 2)
  assert.equal(source.source.getPageCount(), 4)
  const original = await applyEdit(deleted, 'undo')
  assert.equal(original.source, source.original)
  assert.equal(original.range, '3, 1')
  await assert.rejects(applyEdit(source, { order: [0, 1, 2, 2] }), /无效/)
})

test('Pinia 工作区之间相互隔离且保持 PDFDocument 对象身份', async () => {
  const entry = await fixture()
  setActivePinia(createPinia())
  const a = useDocuments()
  a.arrange([entry])
  setActivePinia(createPinia())
  const b = useDocuments()
  assert.equal(a.active.source, entry.source)
  assert.equal(b.entries.length, 0)
})

test('批量能力声明与注册一致，单文件和批量共用提取算法', async () => {
  assert.deepEqual(catalog.map((item) => item[0]).sort(), Object.keys(launchers).sort())
  const ids = Object.keys(tools)
    .filter((id) => tools[id].batch)
    .sort()
  assert.deepEqual(ids, Object.keys(batchLabels).sort())
  const entry = await fixture()
  const task = new TaskManager()
  const result = await task.run('extract', (ctx) =>
    batchFile(entry, 0, { action: 'extract', rule: 'current', prefix: '文档' }, ctx)
  )
  const bytes = result.files.get('文档_001.pdf')
  const doc = await PDFDocument.load(bytes)
  assert.deepEqual(
    doc.getPages().map((p) => p.getWidth()),
    [303, 301]
  )
})

test('单文档工作流按上一步输出解释页码，拒绝不支持的分支', async () => {
  const entry = await fixture()
  const task = new TaskManager()
  const result = await task.run('pipeline', (ctx) =>
    runPipeline(
      entry,
      [{ tool: 'extract', range: '4,1-2' }, { tool: 'extract', range: '2,1' }, { tool: 'compress' }],
      ctx
    )
  )
  assert.deepEqual(
    result.source.getPages().map((p) => p.getWidth()),
    [301, 304]
  )
  assert.equal(task.state.completed, 3)
  assert.equal(entry.source.getPageCount(), 4)
  await assert.rejects(
    task.run('pipeline', (ctx) => runPipeline(entry, [{ tool: 'merge' }], ctx)),
    /不支持/
  )
})

test('共享归档服务保留中文文件名及字节', async () => {
  const zip = new Archive()
  zip.add('档案_001.pdf', Uint8Array.of(1, 2, 3))
  const files = unzipSync(new Uint8Array(await zip.finish().arrayBuffer()))
  assert.deepEqual([...files['档案_001.pdf']], [1, 2, 3])
})

test('队列隔离失败，按原下标重试，取消后不再调度', async () => {
  const { runQueue } = require('../src/core/task/queue.ts')
  const tasks = new TaskManager()
  const done = [],
    failed = []
  await tasks.run('batch', (ctx) =>
    runQueue(
      [0, 1, 2],
      ctx,
      async (i) => {
        if (i === 1) throw Error('单项失败')
        return i
      },
      (event) => {
        if (event.phase === 'done') done.push(event.index)
        if (event.phase === 'failed') failed.push(event.index)
      }
    )
  )
  assert.deepEqual(done, [0, 2])
  assert.deepEqual(failed, [1])
  await tasks.run('retry', (ctx) =>
    runQueue(
      failed,
      ctx,
      async (i) => i,
      (event) => {
        if (event.phase === 'done') done.push(event.index)
      }
    )
  )
  assert.deepEqual(done, [0, 2, 1])
  const phases = []
  await assert.rejects(
    tasks.run('cancel', (ctx) =>
      runQueue(
        [0, 1],
        ctx,
        async () => tasks.cancel(),
        (event) => phases.push(event.phase)
      )
    ),
    { name: 'AbortError' }
  )
  assert.deepEqual(phases, ['running', 'cancelled'])
})

test('中英文语言包键与插值参数一致，浏览器识别与显式偏好优先级稳定', () => {
  const { languages, detectLocale } = require('../src/locales/index.ts')
  const en = languages['en-US'],
    zh = languages['zh-CN']
  const fields = (text) => (text.match(/\{\w+\}/g) ?? []).sort()
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  for (const key of Object.keys(zh)) {
    assert.deepEqual(fields(zh[key]), fields(en[key]), key)
    assert.doesNotMatch(en[key], /\p{Script=Han}/u, key)
  }
  assert.equal(detectLocale(null, 'zh-Hans'), 'zh-CN')
  assert.equal(detectLocale(null, 'de-DE'), 'en-US')
  assert.equal(detectLocale('invalid', 'en-GB'), 'en-US')
  assert.equal(detectLocale('en-US', 'zh-CN'), 'en-US')
  assert.equal(detectLocale('zh-CN', 'en-US'), 'zh-CN')
})

test('批量已有选页为空时单项失败，流程内部进度不会覆盖文件计数', async () => {
  const entry = await fixture()
  const task = new TaskManager()
  await assert.rejects(
    task.run('batch', (ctx) =>
      batchFile({ ...entry, indices: [] }, 0, { action: 'extract', rule: 'current', prefix: '' }, ctx)
    ),
    /页面|选/
  )
  const { pipelineBytes } = require('../src/features/workflow/pipeline.ts')
  const bytes = await task.run('batch', async (ctx) => {
    ctx.progress(2, 7)
    return pipelineBytes(
      entry,
      [
        { tool: 'extract', range: '2,3' },
        { tool: 'extract', range: '2' }
      ],
      ctx
    )
  })
  assert.equal(task.state.completed, 2)
  assert.equal(task.state.total, 7)
  assert.equal((await PDFDocument.load(bytes)).getPage(0).getWidth(), 303)
})

test('排序旋转删除逐步重做恢复选区与原始页引用', async () => {
  const base = await fixture()
  const move = await applyEdit(base, { order: [1, 0, 3, 2], start: 1, origin: 0, count: 1, focus: false })
  const rotate = await applyEdit(move, 90)
  const remove = await applyEdit(rotate, 'delete')
  let current = remove
  for (const expected of [rotate, move, base]) {
    current = await applyEdit(current, 'undo')
    assert.deepEqual(current.indices, expected.indices)
  }
  for (const expected of [move, rotate, remove]) {
    current = await applyEdit(current, 'redo')
    assert.deepEqual(current.indices, expected.indices)
    assert.deepEqual(
      current.source.getPages().map((p) => [p.getWidth(), p.getRotation().angle]),
      expected.source.getPages().map((p) => [p.getWidth(), p.getRotation().angle])
    )
  }
  const branch = await applyEdit(await applyEdit(current, 'undo'), -90)
  assert.equal(branch.future.length, 0)
})
