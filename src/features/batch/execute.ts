import { t } from '@/locales'
import { type DocumentEntry, documentBytes } from '@/core/pdf/document'
import { quickPages, selection } from '@/core/pdf/selection'
import type { ImageOptions } from '@/core/image/export'
import { withRenderer } from '@/core/renderer/session'
import { defaultStamp } from '@/core/pdf/watermark'
import type { TaskContext } from '@/core/task/manager'
import { tools, type BatchId } from '@/services/tools'
import { safeStem } from '@/services/naming'

export interface BatchOptions {
  action: BatchId
  prefix: string
  size: number
  format: ImageOptions['format']
  rule: string
  range: string
  text: string
}
function batchPages(entry: DocumentEntry, rule: string, value: string) {
  switch (rule) {
    case 'last':
      return [entry.total - 1]
    case 'first':
      return [0]
    case 'current':
      if (entry.error) throw Error(entry.error)
      if (!entry.indices.length) throw Error(t('noFilePages'))
      return entry.indices
    case 'range':
      return selection(value, entry.total)
    default:
      return quickPages(entry.total, [], rule)
  }
}

interface Input {
  entry: DocumentEntry
  options: BatchOptions
  ctx: TaskContext
  add: (suffix: string, bytes: Uint8Array) => void
}

function pages({ entry, options }: Input) {
  const indices = batchPages(entry, options.rule, options.range)
  if (!indices.length) throw Error(t('noMatch'))
  return indices
}

const handlers: Record<BatchId, (input: Input) => Promise<string | void>> = {
  async extract(input) {
    input.add('.pdf', await tools.extract.execute(input.entry.source, pages(input)))
  },
  async split({ entry, options, ctx, add }) {
    const parts = tools.split.execute(entry.total, 'fixed', String(options.size))
    for (const [i, part] of parts.entries()) {
      await ctx.yield()
      add(
        '_' + String(i + 1).padStart(3, '0') + '.pdf',
        await tools.extract.execute(entry.source, part.indices)
      )
    }
  },
  async watermark(input) {
    const { entry, options, ctx, add } = input
    if (!options.text) throw Error(t('enterStamp'))
    add(
      '.pdf',
      await tools.watermark.execute(
        entry.source,
        pages(input),
        { ...defaultStamp(), text: options.text },
        ctx.signal
      )
    )
  },
  async images(input) {
    const { entry, options, ctx, add } = input
    const indices = pages(input)
    await withRenderer(await documentBytes(entry), async (doc) => {
      if (doc.numPages !== entry.total) throw Error(t('renderMismatch'))
      await tools.images.execute(
        doc,
        indices,
        { format: options.format, scale: 2, quality: 0.9, signal: ctx.signal },
        async (suffix, blob) => add('_' + suffix, new Uint8Array(await blob.arrayBuffer()))
      )
    })
  },
  async compress({ entry, add }) {
    const { data, detail } = await tools.compress.execute(entry)
    add('.pdf', data)
    return detail
  },
  async rename({ entry, add }) {
    add('.pdf', await tools.rename.execute(entry))
  }
}

// 单份文件全部成功后才交付结果，失败时不会把半份拆分结果混入下一次重试。
export async function batchFile(
  entry: DocumentEntry,
  index: number,
  options: BatchOptions,
  ctx: TaskContext
) {
  const stem = safeStem(options.prefix || entry.name.replace(/\.pdf$/i, ''))
  const name = stem + '_' + String(index + 1).padStart(3, '0')
  const files = new Map<string, Uint8Array>()
  ctx.checkpoint()
  const detail = await handlers[options.action]({
    entry,
    options,
    ctx,
    add: (suffix, bytes) => files.set(name + suffix, bytes)
  })
  ctx.checkpoint()
  return { files, detail }
}
