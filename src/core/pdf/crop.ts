import { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { t } from '@/locales'
import { renderFit } from '../image/export'
import type { TaskContext } from '../task/manager'
import { visualPoint } from './numbers'
import { pageBox } from './watermark'

// Margins are percentages of the visible page, after rotation.
export type Crop = { left: number; top: number; right: number; bottom: number }

function contentMargins(canvas: HTMLCanvasElement): Crop {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
  let x0 = width,
    y0 = height,
    x1 = 0,
    y1 = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (!data[i + 3] || Math.min(data[i], data[i + 1], data[i + 2]) >= 250) continue
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
    }
  }
  if (!x1) return { left: 0, top: 0, right: 0, bottom: 0 }
  // Round outward so the preview and the exported box retain a little white space.
  const margin = (pixels: number, extent: number) =>
    Math.max(0, Math.floor((pixels * 1000) / extent) / 10 - 1)
  return {
    left: margin(x0, width),
    top: margin(y0, height),
    right: margin(width - x1, width),
    bottom: margin(height - y1, height)
  }
}

export async function autoCrops(doc: PDFDocumentProxy, indices: number[], ctx: TaskContext) {
  const crops = new Map<number, Crop>()
  for (const index of indices) {
    ctx.checkpoint()
    const canvas = await renderFit(doc, index, 1400, ctx.signal)
    try {
      crops.set(index, contentMargins(canvas))
    } finally {
      canvas.width = canvas.height = 0
    }
    ctx.progress(crops.size, indices.length)
  }
  return crops
}

export async function cropPages(source: PDFDocument, crops: Map<number, Crop>, ctx: TaskContext) {
  ctx.checkpoint()
  const output = await PDFDocument.create()
  const pages = await output.copyPages(source, source.getPageIndices())
  pages.forEach((page) => output.addPage(page))
  let completed = 0
  for (const [index, { left, top, right, bottom }] of crops) {
    if (completed % 20 === 0) await ctx.yield()
    const page = pages[index]
    if (!page) throw Error(t('invalidRange'))
    if (
      ![left, top, right, bottom].every((n) => Number.isFinite(n) && n >= 0) ||
      left + right >= 100 ||
      top + bottom >= 100
    )
      throw Error(t('cropInvalid'))
    if (left || top || right || bottom) {
      const box = pageBox(page)
      const a = visualPoint(box, (box.width * left) / 100, (box.height * bottom) / 100)
      const b = visualPoint(box, (box.width * (100 - right)) / 100, (box.height * (100 - top)) / 100)
      page.setCropBox(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    }
    ctx.progress(++completed, crops.size)
  }
  return output.save()
}
