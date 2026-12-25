import { t } from '@/locales'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { canvasBlob, makeCanvas } from './canvas'

export interface ImageOptions {
  format: 'jpeg' | 'png' | 'webp'
  scale: number
  quality: number
  long?: boolean
  progress?: (completed: number) => void
  signal?: AbortSignal
}
export async function renderPage(doc: PDFDocumentProxy, index: number, scale: number) {
  const page = await doc.getPage(index + 1)
  try {
    const viewport = page.getViewport({ scale })
    const canvas = makeCanvas(viewport.width, viewport.height)
    await page.render({ canvas, viewport }).promise
    return canvas
  } finally {
    page.cleanup()
  }
}

// Render one source page at a time. The long-image canvas is allocated only
// after the whole layout has passed the dimensions check.
export async function exportImages(
  doc: PDFDocumentProxy,
  indices: number[],
  options: ImageOptions,
  emit: (name: string, data: Blob) => Promise<void>
) {
  const { format, scale, quality, long, progress } = options
  const mime = 'image/' + format
  const ext = format === 'jpeg' ? 'jpg' : format
  let sheet,
    ctx,
    y = 0
  if (long) {
    let width = 0,
      height = 0
    for (const index of indices) {
      options.signal?.throwIfAborted()
      const viewport = (await doc.getPage(index + 1)).getViewport({ scale })
      width = Math.max(width, Math.ceil(viewport.width))
      height += Math.ceil(viewport.height)
    }
    sheet = makeCanvas(width, height)
    ctx = sheet.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, width, height)
  }
  for (const [position, index] of indices.entries()) {
    options.signal?.throwIfAborted()
    const canvas = await renderPage(doc, index, scale)
    try {
      if (sheet) {
        ctx!.drawImage(canvas, Math.floor((sheet.width - canvas.width) / 2), y)
        y += canvas.height
      } else {
        const suffix = String(position + 1).padStart(3, '0') + t('imageSuffix', { page: index + 1 }) + ext
        await emit(suffix, await canvasBlob(canvas, mime, quality))
      }
      progress?.(position + 1)
    } finally {
      canvas.width = canvas.height = 0
    }
  }
  if (sheet) {
    try {
      await emit(t('stripName') + ext, await canvasBlob(sheet, mime, quality))
    } finally {
      sheet.width = sheet.height = 0
    }
  }
}
