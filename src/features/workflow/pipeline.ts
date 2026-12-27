import { t } from '@/locales'
import { batchLabels } from '@/locales/catalog'
import { PDFDocument } from 'pdf-lib'
import type { DocumentEntry } from '@/core/pdf/document'
import { createEntry, documentBytes } from '@/core/pdf/document'
import { selection } from '@/core/pdf/selection'
import type { TaskContext } from '@/core/task/manager'
import type { Stamp } from '@/core/pdf/watermark'
import { tools, type WorkflowId } from '@/services/tools'

// 首版只允许单 PDF 输入、单 PDF 输出。后一步的页码始终相对前一步的结果。
type Options = {
  extract: { range: string }
  watermark: { range: string; stamp: Stamp }
  compress: Record<never, never>
}
export type Step = { [K in WorkflowId]: { tool: K } & Options[K] }[WorkflowId]
export async function runPipeline(input: DocumentEntry, steps: Step[], ctx: TaskContext) {
  if (!steps.length) return input
  const data = await pipelineBytes(input, steps, ctx, ctx.progress)
  return nextEntry(input, data)
}

async function nextEntry(input: DocumentEntry, data: Uint8Array) {
  return { ...createEntry(await PDFDocument.load(data), null, ''), name: input.name }
}

// Batch output is already serialized. Only reopen intermediate PDFs needed by another step.
export async function pipelineBytes(
  input: DocumentEntry,
  steps: Step[],
  ctx: TaskContext,
  progress?: TaskContext['progress']
) {
  let current = input
  for (const [i, step] of steps.entries()) {
    if (Object.hasOwn(batchLabels, step.tool)) ctx.step(t(batchLabels[step.tool]))
    await ctx.yield()
    let data: Uint8Array
    switch (step.tool) {
      case 'extract':
        data = await tools.extract.execute(current.source, selection(step.range, current.total))
        break
      case 'watermark':
        data = await tools.watermark.execute(
          current.source,
          selection(step.range, current.total),
          step.stamp,
          ctx.signal
        )
        break
      case 'compress':
        data = (await tools.compress.execute(current)).data
        break
      default:
        throw Error(t('unsupportedStep'))
    }
    ctx.checkpoint()
    progress?.(i + 1, steps.length)
    if (i + 1 === steps.length) return data
    current = await nextEntry(input, data)
  }
  return documentBytes(input)
}
