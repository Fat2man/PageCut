import { t } from '@/locales'
export function selection(value: string, total: number) {
  const pages = new Set<number>()
  for (const part of value.split(/[,，]/)) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–—至]\s*(\d+))?$/)
    if (!m) throw Error(t('invalidRange'))
    const start = Number(m[1]),
      end = Number(m[2] ?? m[1])
    if (start < 1 || end > total || start > total || end < 1) throw Error(t('outOfBounds', { total }))
    if (start > end) throw Error(t('reversed'))
    for (let i = start; i <= end; i++) pages.add(i - 1)
  }
  return [...pages]
}

// Preserve download order, including non-contiguous selections such as 9, 2-4.
export function formatPages(indices: number[]) {
  const ranges = []
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i] + 1
    while (indices[i + 1] === indices[i] + 1) i++
    const end = indices[i] + 1
    ranges.push(start === end ? String(start) : start + '-' + end)
  }
  return ranges.join(', ')
}

export function togglePage(indices: Iterable<number>, index: number, anchor: number | null = null) {
  const selected = new Set(indices)
  if (anchor !== null) {
    for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) selected.add(i)
  } else if (!selected.delete(index)) selected.add(index)
  return [...selected]
}

export function quickPages(total: number, current: number[], choice: string) {
  const all = Array.from({ length: total }, (_, i) => i)
  const selected = new Set(current)
  switch (choice) {
    case 'all':
      return all
    case 'odd':
      return all.filter((i) => i % 2 === 0)
    case 'even':
      return all.filter((i) => i % 2 === 1)
    case 'invert':
      return all.filter((i) => !selected.has(i))
    case 'reverse':
      return current.length ? [...current].reverse() : all.reverse()
    case 'clear':
      return []
    default:
      throw Error(t('unknownChoice'))
  }
}

export const fullRange = (total: number) => (total === 1 ? '1' : '1-' + total)
export function parseRange(range: string, total: number) {
  try {
    return { indices: range.trim() ? selection(range, total) : [], error: '' }
  } catch (error) {
    return { indices: [], error: (error as Error).message }
  }
}
