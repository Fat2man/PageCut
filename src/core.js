function selection(value, total) {
  const pages = new Set()
  for (const part of value.split(/[,，]/)) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–—至]\s*(\d+))?$/)
    if (!m) throw Error('请输入页码或范围，例如 1, 5-8, 12。')
    const start = Number(m[1]), end = Number(m[2] ?? m[1])
    if (start < 1 || end > total || start > total || end < 1)
      throw Error('页码必须在 1 到 ' + total + ' 之间。')
    if (start > end) throw Error('起始页不能大于结束页。')
    for (let i = start; i <= end; i++) pages.add(i - 1)
  }
  return [...pages]
}

async function extract(source, indices) {
  const result = await PDFLib.PDFDocument.create()
  for (const page of await result.copyPages(source, indices)) result.addPage(page)
  return result.save()
}

if (typeof module !== 'undefined') module.exports = { selection, extract }
