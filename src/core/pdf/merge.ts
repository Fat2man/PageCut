import { PDFDocument, type PDFPage } from 'pdf-lib'

export type MergeMode = 'sequence' | 'blank' | 'alternate' | 'reverseBack'
interface Source {
  source: PDFDocument
  indices: number[]
}

// The same plan drives the displayed page count, final preview and download.
// Positions refer to each file's ordered selection, not its original page numbers.
export function mergePlan(entries: Pick<Source, 'indices'>[], mode: MergeMode = 'sequence') {
  if (!entries.length || entries.some((entry) => !entry.indices.length))
    throw Error('请为每个文件至少选择一页。')
  const plan: ([number, number] | null)[] = []
  if (mode === 'alternate' || mode === 'reverseBack') {
    if (entries.length !== 2) throw Error('交叉合并需要两份 PDF。')
    const [front, back] = entries.map((entry) => entry.indices.length)
    if (front !== back && front !== back + 1) throw Error('正面与背面页数应相同，或正面多一页。')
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

export async function mergePDF(entries: Source[], mode: MergeMode = 'sequence') {
  const plan = mergePlan(entries, mode)
  const result = await PDFDocument.create()
  // Copy once per source so shared fonts and images stay shared within the file.
  const copies = []
  for (const { source, indices } of entries) copies.push(await result.copyPages(source, indices))
  let previous: PDFPage | undefined
  for (const step of plan) {
    if (step) {
      previous = copies[step[0]][step[1]]
      result.addPage(previous)
    } else {
      if (!previous) throw Error('空白页前必须有源页面。')
      const { width, height } = previous.getSize()
      result.addPage([width, height]).setRotation(previous.getRotation())
    }
  }
  return result.save()
}

export function extract(source: PDFDocument, indices: number[]) {
  return mergePDF([{ source, indices }])
}
