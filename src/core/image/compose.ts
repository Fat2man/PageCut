import { t } from '@/locales'
import * as PDFLib from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { canvasBlob, imageCanvas } from './canvas'
import { renderFit } from './export'
import type { TaskContext } from '../task/manager'

export interface Layout {
  paper: 'A4' | 'A3' | 'native'
  direction: 'auto' | 'portrait' | 'landscape'
  fit: 'contain' | 'cover'
  perPage: 1 | 2 | 4 | 6 | 9
  margin: number
}
type Source = File[] | { doc: PDFDocumentProxy; indices: number[] }

async function cellImage(source: Source, index: number, task: TaskContext) {
  const canvas = Array.isArray(source)
    ? await imageCanvas(source[index])
    : await renderFit(source.doc, source.indices[index], 2200, task.signal)
  try {
    task.checkpoint()
    const jpeg = Array.isArray(source) && source[index].type === 'image/jpeg'
    return await canvasBlob(canvas, jpeg ? 'image/jpeg' : 'image/png', 0.96)
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function compose(source: Source, layout: Layout, task: TaskContext) {
  const margin = (layout.margin * 72) / 25.4
  if (!Number.isFinite(margin) || layout.margin < 0 || layout.margin > 50) throw Error(t('marginError'))
  const total = Array.isArray(source) ? source.length : source.indices.length
  if (!total) throw Error(t(Array.isArray(source) ? 'needImage' : 'invalidRange'))
  const count = layout.paper === 'native' ? 1 : layout.perPage
  const doc = await PDFLib.PDFDocument.create()
  let page!: PDFLib.PDFPage,
    columns = 1,
    rows = 1,
    width = 0,
    height = 0
  for (let i = 0; i < total; i++) {
    task.checkpoint()
    const blob = await cellImage(source, i, task)
    task.checkpoint()
    const bytes = await blob.arrayBuffer()
    const img = blob.type === 'image/jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes)
    // Flush each rasterized PDF page before decoding the next full-resolution PNG.
    if (!Array.isArray(source)) await img.embed()
    if (i % count === 0) {
      const dir = layout.direction
      const landscape = dir === 'landscape' || (dir === 'auto' && img.width > img.height)
      const paper: [number, number] = [...PDFLib.PageSizes[layout.paper === 'native' ? 'A4' : layout.paper]]
      if (landscape) paper.reverse()
      page = doc.addPage(
        layout.paper === 'native' ? [img.width + 2 * margin, img.height + 2 * margin] : paper
      )
      columns = landscape ? Math.ceil(Math.sqrt(count)) : Math.floor(Math.sqrt(count))
      rows = count / columns
      width = (page.getWidth() - 2 * margin) / columns
      height = (page.getHeight() - 2 * margin) / rows
    }
    const cell = i % count
    const x = margin + (cell % columns) * width
    const y = margin + (rows - 1 - Math.floor(cell / columns)) * height
    const scale = (layout.fit === 'cover' ? Math.max : Math.min)(width / img.width, height / img.height)
    const w = img.width * scale,
      h = img.height * scale
    // A cover crop must never spill into neighbouring cells or the margin.
    page.pushOperators(
      PDFLib.pushGraphicsState(),
      PDFLib.rectangle(x, y, width, height),
      PDFLib.clip(),
      PDFLib.endPath()
    )
    page.drawImage(img, { x: x + (width - w) / 2, y: y + (height - h) / 2, width: w, height: h })
    page.pushOperators(PDFLib.popGraphicsState())
    task.progress(i + 1, total)
  }
  return doc.save()
}
