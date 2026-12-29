import { t } from '@/locales'
import { PDFDocument, degrees } from 'pdf-lib'
import { formatPages, parseRange } from './selection'
import type { DocumentEntry } from './document'

// gap 是移动前的插入缝，0 表示首页之前，total 表示末页之后。
// 先扣除缝前被移走的页数，避免向后拖动时多移一页。多选按当前文档顺序移动。
export function pageMovePlan(total: number, moving: number[], gap: number) {
  const picked = new Set(moving)
  const block: number[] = [],
    rest: number[] = []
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
  const order = rest.slice(0, start).concat(block, rest.slice(start))
  if (order.every((page, i) => page === i)) return null
  return { order, start }
}

export type Move = { order: number[]; start: number; origin: number; focus: boolean; count: number }
export type EditAction = 'delete' | 'undo' | 'redo' | -90 | 90 | Move

// Materialize from the original document so undo never depends on a previous serialized copy.
export async function applyEdit(entry: DocumentEntry, action: EditAction): Promise<DocumentEntry> {
  const selected = new Set(entry.indices)
  if (action === 'delete' && selected.size === entry.total) throw Error(t('keepOne'))
  // 两个栈保存页面描述和操作前后的选区，不复制 PDF 字节。仅成功的编辑才提交新栈。
  const history = entry.history.slice()
  const future = action === 'undo' || action === 'redo' ? entry.future.slice() : []
  const previous =
    history.at(-1)?.pages ?? entry.original.getPageIndices().map((index) => ({ index, angle: 0 }))
  let range = entry.range
  if (action === 'undo') {
    const step = history.pop()
    if (!step) return entry
    future.push(step)
    range = step.range
  } else if (action === 'redo') {
    const step = future.pop()
    if (!step) return entry
    history.push(step)
    range = step.afterRange
  } else if (typeof action === 'object') {
    const { order, origin } = action
    if (
      order.length !== entry.total ||
      new Set(order).size !== entry.total ||
      order.some((i) => !Number.isInteger(i) || !previous[i])
    )
      throw Error(t('invalidOrder'))
    const afterRange = formatPages(order.flatMap((index, i) => (selected.has(index) ? [i] : [])))
    history.push({
      pages: order.map((i) => previous[i]),
      range,
      afterRange,
      origin,
      destination: action.start
    })
    range = afterRange
  } else {
    const pages =
      action === 'delete'
        ? previous.filter((_, i) => !selected.has(i))
        : previous.map((item, i) =>
            selected.has(i) ? { index: item.index, angle: item.angle + action } : item
          )
    const afterRange = action === 'delete' ? '' : range
    history.push({ pages, range, afterRange })
    range = afterRange
  }
  const plan = history.at(-1)?.pages
  let source = entry.original
  if (plan) {
    source = await PDFDocument.create()
    const copies = await source.copyPages(
      entry.original,
      plan.map((item) => item.index)
    )
    copies.forEach((page, i) => {
      const rotation = (page.getRotation().angle + plan[i].angle) % 360
      page.setRotation(degrees((rotation + 360) % 360))
      source.addPage(page)
    })
  }
  const total = source.getPageCount()
  return { ...entry, source, total, history, future, range, ...parseRange(range, total) }
}
