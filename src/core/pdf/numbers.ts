import { PDFDocument, StandardFonts } from 'pdf-lib'
import { pageBox } from './watermark'
import type { TaskContext } from '../task/manager'

export function visualPoint(box: ReturnType<typeof pageBox>, left: number, bottom: number) {
  const { x, y, rotate } = box
  switch (rotate.angle) {
    case 90:
      return { x: x - bottom, y: y + left }
    case 180:
      return { x: x - left, y: y - bottom }
    case 270:
      return { x: x + bottom, y: y - left }
    default:
      return { x: x + left, y: y + bottom }
  }
}

export function numberLabel(value: number, last: number, format: string) {
  return format === 'total' ? value + ' / ' + last : format === 'dash' ? '- ' + value + ' -' : String(value)
}

export async function numberPages(
  source: PDFDocument,
  indices: number[],
  start: number,
  position: string,
  format: string,
  ctx: TaskContext
) {
  const output = await PDFDocument.create()
  const font = await output.embedFont(StandardFonts.Helvetica)
  const pages = await output.copyPages(source, source.getPageIndices())
  pages.forEach((page) => output.addPage(page))
  const [side, align] = position.split('-')
  const sorted = [...indices].sort((a, b) => a - b)
  for (const [n, i] of sorted.entries()) {
    if (n % 20 === 0) await ctx.yield()
    const page = pages[i],
      box = pageBox(page)
    const label = numberLabel(start + n, start + sorted.length - 1, format)
    const size = Math.min(11, box.height / 15, (box.width * 0.8) / font.widthOfTextAtSize(label, 1))
    const w = font.widthOfTextAtSize(label, size)
    const pad = Math.min(24, box.width * 0.08, box.height * 0.08)
    const left = align === 'left' ? pad : align === 'right' ? box.width - pad - w : (box.width - w) / 2
    const bottom = side === 'top' ? box.height - pad - size : pad
    page.drawText(label, { ...visualPoint(box, left, bottom), rotate: box.rotate, font, size })
    ctx.progress(n + 1, sorted.length)
  }
  return output.save()
}
