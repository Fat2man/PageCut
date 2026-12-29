import { computed, ref, onMounted, onBeforeUnmount, type Ref } from 'vue'

// CSS 仍负责响应式列宽。整份文档仅保留固定高度的行轨道，Vue 只挂载窗口内的页。
export function useVirtualGrid(grid: Ref<HTMLElement | undefined>, total: Ref<number>, number: Ref<number>) {
  const columns = ref(1),
    first = ref(0),
    end = ref(12)
  const visible = computed(() =>
    Array.from(
      { length: Math.max(0, Math.min(total.value, end.value) - first.value) },
      (_, i) => first.value + i + 1
    )
  )
  let stride = 1,
    padding = 0,
    anchor = 0,
    measured = false
  function row(index: number) {
    return Math.floor(index / columns.value)
  }
  function windowRows() {
    const root = grid.value
    if (!root?.clientWidth || !measured) return
    if (total.value <= 16) {
      first.value = 0
      end.value = total.value
      return
    }
    const top = Math.max(0, root.scrollTop - padding)
    first.value = Math.max(0, Math.floor(top / stride) - 1) * columns.value
    end.value = (Math.ceil((top + root.clientHeight) / stride) + 1) * columns.value
  }
  function measure() {
    const root = grid.value!
    if (!root?.clientWidth) return false
    const css = getComputedStyle(root)
    // 旧行在缩窄时可能临时生成隐式列，按容器内容宽算列数，不读取旧网格的轨道列表。
    const width = root.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
    const gap = parseFloat(css.columnGap)
    const min = Math.max(88, parseFloat(css.getPropertyValue('--column')) * parseFloat(css.getPropertyValue('--thumb-scale')))
    columns.value = Math.max(1, Math.floor((width + gap) / (min + gap)))
    root.style.gridTemplateColumns = 'repeat(' + columns.value + ',minmax(0,1fr))'
    const columnWidth = (width + gap) / columns.value - gap
    padding = parseFloat(css.paddingTop)
    // 由 .sheet 的 3:4 比例、按钮边框和页码栏组成，向上取整避免累计行高偏移。
    const height = Math.ceil(((columnWidth - 4) * 4) / 3 + 32)
    stride = height + parseFloat(css.rowGap)
    root.style.gridTemplateRows = 'repeat(' + Math.ceil(total.value / columns.value) + ',' + height + 'px)'
    measured = true
    return true
  }
  function locate(index: number) {
    if (index < 0 || index >= total.value || !Number.isInteger(index)) return
    anchor = index
    number.value = index + 1
    if (!measure()) return
    grid.value!.scrollTop = Math.max(0, row(index) * stride + padding - 12)
    windowRows()
  }
  function scroll() {
    const root = grid.value!
    if (!root.clientWidth || !measured) return
    windowRows()
    const top = padding + row(anchor) * stride - root.scrollTop
    if (top >= root.clientHeight - 12 || top + stride < 24)
      anchor = Math.min(
        total.value - 1,
        Math.floor((root.scrollTop + root.clientHeight / 2) / stride) * columns.value
      )
  }
  function reflow() {
    if (!measure()) return
    const root = grid.value!
    const top = padding + row(anchor) * stride - root.scrollTop
    if (top < 0 || top + stride > root.clientHeight) root.scrollTop = row(anchor) * stride
    windowRows()
  }
  function restore(index: number, offset: number) {
    anchor = index
    number.value = index + 1
    if (measure()) {
      grid.value!.scrollTop = offset
      reflow()
    }
  }
  function clear() {
    measured = false
    first.value = 0
    end.value = 12
    anchor = 0
    grid.value?.style.removeProperty('grid-template-rows')
    grid.value?.style.removeProperty('grid-template-columns')
  }
  const observer = new ResizeObserver(reflow)
  onMounted(() => observer.observe(grid.value!))
  onBeforeUnmount(() => observer.disconnect())
  return { visible, row, scroll, locate, reflow, restore, clear }
}
