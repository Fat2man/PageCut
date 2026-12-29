import { t } from '@/locales'
import { PDFDocument } from 'pdf-lib'
import { parseRange } from './selection'

export type PageRef = { index: number; angle: number }
export interface EditStep {
  pages: PageRef[]
  range: string
  afterRange: string
  origin?: number
  destination?: number
}
export interface DocumentEntry {
  id: string
  name: string
  unlocked?: boolean
  file: File | null
  original: PDFDocument
  source: PDFDocument
  total: number
  history: EditStep[]
  future: EditStep[]
  range: string
  indices: number[]
  error: string
}

// 仅用于当前窗口中的列表身份，不依赖 HTTPS 或可用的安全上下文。
let nextId = 0
export function createEntry(source: PDFDocument, file: File | null, range: string): DocumentEntry {
  const total = source.getPageCount()
  if (!total) throw Error(t('emptyFile'))
  return {
    id: String(++nextId),
    file,
    name: file?.name ?? 'PageCut-demo.pdf',
    total,
    source,
    original: source,
    history: [],
    future: [],
    range,
    ...parseRange(range, total)
  }
}

// Never transfer pdf-lib's internal buffer to a worker.
export async function documentBytes(entry: DocumentEntry) {
  return entry.file && !entry.history.length
    ? new Uint8Array(await entry.file.arrayBuffer())
    : entry.source.save()
}
