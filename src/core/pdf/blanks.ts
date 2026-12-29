import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TaskContext } from '../task/manager'
import { pageText } from './text'
import { renderFit } from '../image/export'

// Only isolated, neutral specks may enter manual review. Never preselect them.
function specks(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
  const points: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    const low = Math.min(data[i], data[i + 1], data[i + 2])
    if (Math.max(data[i], data[i + 1], data[i + 2]) - low > 5) return null
    if (low >= 250) continue
    if (points.length >= 32) return null
    points.push(i / 4)
  }
  for (const p of points) {
    const neighbors = points.filter(
      (q) =>
        Math.abs((p % width) - (q % width)) <= 3 &&
        Math.abs(Math.floor(p / width) - Math.floor(q / width)) <= 3
    )
    if (neighbors.length > 9) return null
  }
  return points.length
}
export async function findBlanks(doc: PDFDocumentProxy, indices: number[], ctx: TaskContext) {
  const result: { index: number; pixels: number }[] = []
  for (const [n, index] of indices.entries()) {
    ctx.checkpoint()
    if (!(await pageText(doc, index)).trim()) {
      const canvas = await renderFit(doc, index, 1200, ctx.signal)
      try {
        const pixels = specks(canvas)
        if (pixels !== null) result.push({ index, pixels })
      } finally {
        canvas.width = canvas.height = 0
      }
    }
    ctx.progress(n + 1, indices.length)
  }
  return result
}
