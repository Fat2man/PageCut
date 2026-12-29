import { ref, onMounted, onBeforeUnmount, watch, type Ref } from 'vue'

const key = 'pagecut.thumbnailScale'
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function usePreviewZoom(
  grid: Ref<HTMLElement | undefined>,
  large: Ref<HTMLElement | undefined>,
  page: Ref<number>,
  locate: (index: number) => void
) {
  const size = ref(100),
    magnification = ref(100)
  try {
    const value = Number(localStorage.getItem(key))
    if (value >= 70 && value <= 200 && value % 10 === 0) size.value = value
  } catch {
    /* Some file URLs have no storage. */
  }

  let anchor = 0
  function remember() {
    const root = grid.value
    if (!root?.clientWidth) return
    const top = root.getBoundingClientRect().top
    const target = root.children[page.value - 1]?.getBoundingClientRect()
    if (target && target.bottom > top + 12 && target.top < top + root.clientHeight - 12) {
      anchor = page.value - 1
      return
    }
    const tile = root.firstElementChild
    if (!tile) return
    const css = getComputedStyle(root)
    const cols = css.gridTemplateColumns.split(' ').length
    const rowHeight = tile.getBoundingClientRect().height + parseFloat(css.rowGap)
    anchor = Math.min(
      root.children.length - 1,
      Math.floor((root.scrollTop + root.clientHeight / 2) / rowHeight) * cols
    )
  }
  function restore() {
    if (grid.value?.clientWidth) locate(anchor)
  }
  watch(size, () => {
    remember()
    try {
      localStorage.setItem(key, String(size.value))
    } catch {
      /* Use session value. */
    }
  })
  watch(size, restore, { flush: 'post' })

  function wheel(event: WheelEvent) {
    if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return
    event.preventDefault()
    if (document.body.classList.contains('moving')) return
    const step = -Math.sign(event.deltaY)
    if (event.currentTarget === large.value)
      magnification.value = clamp(magnification.value + 25 * step, 100, 400)
    else size.value = clamp(size.value + 10 * step, 70, 200)
  }

  let pan: { pointer: number; x: number; y: number } | undefined
  const x = ref(0),
    y = ref(0)
  function constrain() {
    const root = large.value
    const image = root?.querySelector('canvas')
    if (!root || !image) return
    const dx = Math.max(0, ((image.offsetWidth * magnification.value) / 100 - root.clientWidth) / 2)
    const dy = Math.max(0, ((image.offsetHeight * magnification.value) / 100 - root.clientHeight) / 2)
    x.value = clamp(x.value, -dx, dx)
    y.value = clamp(y.value, -dy, dy)
  }
  function reset() {
    pan = undefined
    x.value = y.value = 0
    magnification.value = 100
  }
  function startPan(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || magnification.value <= 100) return
    large.value!.setPointerCapture(e.pointerId)
    pan = { pointer: e.pointerId, x: e.clientX - x.value, y: e.clientY - y.value }
  }
  function movePan(e: PointerEvent) {
    if (e.pointerId !== pan?.pointer) return
    x.value = e.clientX - pan.x
    y.value = e.clientY - pan.y
    constrain()
  }
  function endPan() {
    pan = undefined
  }
  watch(magnification, constrain)
  let resize: ResizeObserver
  onMounted(() => {
    let previous = 0
    resize = new ResizeObserver(() => {
      const width = grid.value!.clientWidth
      if (width && previous && width !== previous) restore()
      previous = width
      constrain()
    })
    resize.observe(grid.value!)
    resize.observe(large.value!)
  })
  onBeforeUnmount(() => resize.disconnect())
  return { size, magnification, remember, wheel, reset, x, y, startPan, movePan, endPan }
}
