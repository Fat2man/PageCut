import { t } from '@/locales'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { selection } from './selection'
export interface Chapter {
  index: number
  title: string
}
export interface Part {
  indices: number[]
  title: string
}
export type SplitMode = 'custom' | 'cuts' | 'bookmarks' | 'each' | 'fixed' | 'equal'

// Every output stores the ordered zero-based page indices used for export.
// Subranges are independent: a shared cover may occur in several output files.
export function splitPlan(total: number, mode: SplitMode, value: string, chapters?: Chapter[]) {
  const parts: Part[] = []
  const append = (start: number, end: number, title = '') => {
    parts.push({ indices: Array.from({ length: end - start }, (_, i) => start + i), title })
  }
  if (mode === 'custom') {
    for (const [i, group] of value.split(/[;；]/).entries()) {
      try {
        parts.push({ indices: selection(group, total), title: '' })
      } catch (error) {
        throw Error(t('partError', { index: i + 1, error: (error as Error).message }))
      }
    }
  } else if (mode === 'cuts') {
    const numbers = value.split(/[,，]/).map((s) => s.trim())
    if (!numbers.every((n) => /^\d+$/.test(n) && +n >= 1 && +n < total))
      throw Error(total === 1 ? t('singleCut') : t('badCut', { max: total - 1 }))
    let start = 0
    for (const end of [...new Set(numbers.map(Number))].sort((a, b) => a - b)) {
      append(start, end)
      start = end
    }
    append(start, total)
  } else if (mode === 'bookmarks') {
    if (!chapters?.length) throw Error(t('noBookmarks'))
    if (chapters[0].index > 0) append(0, chapters[0].index, t('frontMatter'))
    chapters.forEach(({ index, title }, i) =>
      append(index, chapters[i + 1]?.index ?? total, title || t('chapter'))
    )
  } else {
    const n = mode === 'each' ? 1 : Number(value)
    if (!Number.isSafeInteger(n) || n < 1 || (mode === 'equal' && n > total))
      throw Error(mode === 'equal' ? t('invalidParts', { total }) : t('invalidSize'))
    if (mode === 'equal') {
      let start = 0
      for (let i = 0; i < n; i++) {
        const size = Math.floor(total / n) + (i < total % n ? 1 : 0)
        append(start, start + size)
        start += size
      }
    } else {
      for (let i = 0; i < total; i += n) append(i, Math.min(i + n, total))
    }
  }
  return parts
}

// PDF.js resolves both named destinations and indirect references. Skip
// external actions and broken bookmarks rather than losing other chapters.
export async function chapterStarts(
  doc: Pick<PDFDocumentProxy, 'getOutline' | 'getDestination' | 'getPageIndex' | 'numPages'>
) {
  const starts = new Map<number, Chapter>()
  for (const item of (await doc.getOutline()) || []) {
    if (!item.dest) continue
    try {
      const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest
      if (!Array.isArray(dest) || !dest.length) continue
      const index = Number.isInteger(dest[0]) ? dest[0] : await doc.getPageIndex(dest[0])
      if (index >= 0 && index < doc.numPages && !starts.has(index))
        starts.set(index, { index, title: item.title || '' })
    } catch {
      /* Ignore this destination only. */
    }
  }
  return [...starts.values()].sort((a, b) => a.index - b.index)
}
