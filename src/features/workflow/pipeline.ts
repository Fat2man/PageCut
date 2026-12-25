import { t } from '@/locales'
import { PDFDocument } from 'pdf-lib'
import type { DocumentEntry } from '@/core/pdf/document'
import { createEntry } from '@/core/pdf/document'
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
  let current = input
  for (const [i, step] of steps.entries()) {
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
    current = { ...createEntry(await PDFDocument.load(data), null, ''), name: input.name }
    ctx.progress(i + 1, steps.length)
  }
  return current
}
