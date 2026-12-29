import { PDFDocument } from 'pdf-lib'
import { pageBox } from './watermark'
import { visualPoint } from './numbers'
import { canvasBlob } from '../image/canvas'
import type { TaskContext } from '../task/manager'

type Shape = { width: number; height: number }
type Placement = { x: number; y: number; size: number }
export function signatureRect(box: Shape, image: Shape, placement: Placement) {
  const width = Math.min((box.width * placement.size) / 100, (box.height * image.width) / image.height)
  const height = (width * image.height) / image.width
  const left = Math.min(box.width - width, Math.max(0, (box.width * placement.x) / 100 - width / 2))
  const top = Math.min(box.height - height, Math.max(0, (box.height * placement.y) / 100 - height / 2))
  return { width, height, left, top }
}
export async function signPages(
  source: PDFDocument,
  indices: number[],
  canvas: HTMLCanvasElement,
  placement: Placement,
  ctx: TaskContext
) {
  const pdf = await PDFDocument.create()
  const png = await pdf.embedPng(await (await canvasBlob(canvas)).arrayBuffer())
  const pages = await pdf.copyPages(source, source.getPageIndices())
  pages.forEach((page) => pdf.addPage(page))
  for (const [n, index] of indices.entries()) {
    if (n % 20 === 0) await ctx.yield()
    const page = pages[index],
      box = pageBox(page)
    const { width, height, left, top } = signatureRect(box, png, placement)
    page.drawImage(png, {
      ...visualPoint(box, left, box.height - top - height),
      width,
      height,
      rotate: box.rotate
    })
    ctx.progress(n + 1, indices.length)
  }
  return pdf.save()
}
