import { PDFDocument } from 'pdf-lib'
import type { TaskContext } from '../task/manager'
import { downsample } from './downsample'
import { t } from '@/locales'
import { documentBytes, type DocumentEntry } from './document'

export async function compress(entry: DocumentEntry) {
  const bytes = await documentBytes(entry)
  const compact = await entry.source.save({ useObjectStreams: true })
  return compact.length < bytes.length
    ? {
        data: compact,
        detail: t('reduced', { percent: Math.round((1 - compact.length / bytes.length) * 100) })
      }
    : { data: bytes, detail: t('unchanged') }
}

const presets = { high: [2400, 0.9], balanced: [1800, 0.78], small: [1200, 0.6] } as const
export async function optimizePDF(entry: DocumentEntry, quality: keyof typeof presets, ctx: TaskContext) {
  const original = await documentBytes(entry)
  const pdf = await PDFDocument.load(original, { updateMetadata: false })
  const [edge, level] = presets[quality]
  const count = await downsample(pdf, edge, level, ctx)
  ctx.checkpoint()
  const compact = await pdf.save({ useObjectStreams: true })
  const smaller = compact.length < original.length
  return { before: original.length, bytes: smaller ? compact : original, count: smaller ? count : 0, smaller }
}
