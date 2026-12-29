import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TaskContext } from '../task/manager'

export async function pageText(doc: PDFDocumentProxy, index: number) {
  const page = await doc.getPage(index + 1)
  try {
    const { items } = await page.getTextContent()
    return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join('')
  } finally {
    page.cleanup()
  }
}

export async function extractText(doc: PDFDocumentProxy, indices: number[], ctx: TaskContext) {
  const pages: { page: number; text: string }[] = []
  for (const index of indices) {
    ctx.checkpoint()
    const text = await pageText(doc, index)
    pages.push({ page: index + 1, text })
    ctx.progress(pages.length, indices.length)
  }
  return pages
}
