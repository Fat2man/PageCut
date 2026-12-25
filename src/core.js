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

// The same plan drives the displayed page count, final preview and download.
// Positions refer to each file's ordered selection, not its original page numbers.
function mergePlan(entries, mode = 'sequence') {
  if (!entries.length || entries.some(entry => !entry.indices.length))
    throw Error('请为每个文件至少选择一页。')
  const plan = []
  if (mode === 'alternate' || mode === 'reverseBack') {
    if (entries.length !== 2) throw Error('交叉合并需要两份 PDF。')
    const [front, back] = entries.map(entry => entry.indices.length)
    if (front !== back && front !== back + 1)
      throw Error('正面与背面页数应相同，或正面多一页。')
    for (let i = 0; i < front; i++) {
      plan.push([0, i])
      if (i < back) plan.push([1, mode === 'reverseBack' ? back - 1 - i : i])
    }
  } else {
    entries.forEach(({ indices }, file) => {
      if (file && mode === 'blank') plan.push(null)
      indices.forEach((_, page) => plan.push([file, page]))
    })
  }
  return plan
}

async function mergePDF(entries, mode) {
  const plan = mergePlan(entries, mode)
  const result = await PDFLib.PDFDocument.create()
  // Copy once per source so shared fonts and images stay shared within the file.
  const copies = []
  for (const { source, indices } of entries) copies.push(await result.copyPages(source, indices))
  let previous
  for (const step of plan) {
    if (step) {
      previous = copies[step[0]][step[1]]
      result.addPage(previous)
    } else {
      const { width, height } = previous.getSize()
      result.addPage([width, height]).setRotation(previous.getRotation())
    }
  }
  return result.save()
}

function extract(source, indices) {
  return mergePDF([{ source, indices }])
}

// Preserve download order, including non-contiguous selections such as 9, 2-4.
function formatPages(indices) {
  const ranges = []
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i] + 1
    while (indices[i + 1] === indices[i] + 1) i++
    const end = indices[i] + 1
    ranges.push(start === end ? String(start) : start + '-' + end)
  }
  return ranges.join(', ')
}

function togglePage(indices, index, anchor = null) {
  const selected = new Set(indices)
  if (anchor !== null) {
    for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) selected.add(i)
  } else if (!selected.delete(index)) selected.add(index)
  return [...selected]
}

function quickPages(total, current, choice) {
  const all = Array.from({ length: total }, (_, i) => i)
  const selected = new Set(current)
  switch (choice) {
    case 'all': return all
    case 'odd': return all.filter(i => i % 2 === 0)
    case 'even': return all.filter(i => i % 2 === 1)
    case 'invert': return all.filter(i => !selected.has(i))
    case 'reverse': return current.length ? [...current].reverse() : all.reverse()
    case 'clear': return []
  }
}

// gap 是移动前的插入缝，0 表示首页之前，total 表示末页之后。
// 先扣除缝前被移走的页数，避免向后拖动时多移一页。多选按当前文档顺序移动。
function pageMovePlan(total, moving, gap) {
  const picked = new Set(moving)
  const block = [], rest = []
  let start = 0
  if (!picked.size || !Number.isInteger(gap) || gap < 0 || gap > total) return null
  for (let i = 0; i < total; i++) {
    if (picked.has(i)) block.push(i)
    else {
      if (i < gap) start++
      rest.push(i)
    }
  }
  if (block.length !== picked.size) return null
  const order = rest.slice(0,start).concat(block, rest.slice(start))
  if (order.every((page,i) => page === i)) return null
  return { order, start }
}

if (typeof module !== 'undefined') module.exports = { selection, extract, formatPages, togglePage, mergePlan, mergePDF, quickPages, pageMovePlan }
