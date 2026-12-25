import { formatPages } from '../core/pdf/selection'
import type { Part } from '../core/pdf/split'
export function safeStem(text: string) {
  const clean = text
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '')
  // Reserve room for a second Unicode component, serial and extension.
  const encoder = new TextEncoder()
  let stem = '',
    size = 0
  for (const char of clean) {
    size += encoder.encode(char).length
    if (size > 112 || stem.length + char.length > 48) break
    stem += char
  }
  return stem || 'PageCut'
}

export function partName(prefix: string, part: Part, index: number, naming: string) {
  const serial = String(index + 1).padStart(3, '0')
  let extra = ''
  if (naming === 'pages') extra = '_' + safeStem(formatPages(part.indices).replaceAll(', ', '_'))
  if (naming === 'title' && part.title) extra = '_' + safeStem(part.title)
  return safeStem(prefix) + '_' + serial + extra + '.pdf'
}
