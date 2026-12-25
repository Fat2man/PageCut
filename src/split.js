const splitCore = typeof module !== 'undefined' ? require('./core') : { selection, formatPages }

// Every output stores the ordered zero-based page indices used for export.
// Subranges are independent: a shared cover may occur in several output files.
function splitPlan(total, mode, value, chapters) {
  const parts = []
  const append = (start, end, title = '') => {
    parts.push({ indices: Array.from({ length: end - start }, (_, i) => start + i), title })
  }
  if (mode === 'custom') {
    for (const [i, group] of value.split(/[;；]/).entries()) {
      try {
        parts.push({ indices: splitCore.selection(group, total), title: '' })
      } catch (error) {
        throw Error('第 ' + (i + 1) + ' 份：' + error.message)
      }
    }
  } else if (mode === 'cuts') {
    const numbers = value.split(/[,，]/).map(s => s.trim())
    if (!numbers.every(n => /^\d+$/.test(n) && +n >= 1 && +n < total))
      throw Error(total === 1 ? '单页文件没有可用的切分位置。' : '请输入 1 至 ' + (total - 1) + ' 之间的页码，用逗号分隔。')
    let start = 0
    for (const end of [...new Set(numbers.map(Number))].sort((a, b) => a - b)) {
      append(start, end)
      start = end
    }
    append(start, total)
  } else if (mode === 'bookmarks') {
    if (!chapters?.length) throw Error('未找到可定位的一级书签，请选择其他拆分方式。')
    if (chapters[0].index > 0) append(0, chapters[0].index, '前置页')
    chapters.forEach(({ index, title }, i) => append(index, chapters[i + 1]?.index ?? total, title))
  } else {
    const n = mode === 'each' ? 1 : Number(value)
    if (!Number.isSafeInteger(n) || n < 1 || (mode === 'equal' && n > total))
      throw Error(mode === 'equal' ? '份数须为 1 至 ' + total + ' 之间的整数。' : '每份页数须为正整数。')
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
async function chapterStarts(doc) {
  const starts = new Map()
  for (const item of await doc.getOutline() || []) {
    if (!item.dest) continue
    try {
      const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest
      if (!Array.isArray(dest) || !dest.length) continue
      const index = Number.isInteger(dest[0]) ? dest[0] : await doc.getPageIndex(dest[0])
      if (index >= 0 && index < doc.numPages && !starts.has(index))
        starts.set(index, { index, title: item.title || '章节' })
    } catch { /* Ignore this destination only. */ }
  }
  return [...starts.values()].sort((a, b) => a.index - b.index)
}

function safeStem(text) {
  const clean = text.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().replace(/^[. ]+|[. ]+$/g, '')
  // Reserve room for a second Unicode component, serial and extension.
  const encoder = new TextEncoder()
  let stem = '', size = 0
  for (const char of clean) {
    size += encoder.encode(char).length
    if (size > 112 || stem.length + char.length > 48) break
    stem += char
  }
  return stem || 'PageCut'
}

function partName(prefix, part, index, naming) {
  const serial = String(index + 1).padStart(3, '0')
  let extra = ''
  if (naming === 'pages') extra = '_' + safeStem(splitCore.formatPages(part.indices).replaceAll(', ', '_'))
  if (naming === 'title' && part.title) extra = '_' + safeStem(part.title)
  return safeStem(prefix) + '_' + serial + extra + '.pdf'
}

if (typeof module !== 'undefined') module.exports = { splitPlan, chapterStarts, safeStem, partName }
