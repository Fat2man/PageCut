import { t } from '@/locales'
// Only an editable single-document preview owns these events. Replacing the
// document cancels the gesture, the scrolling frame and all attached listeners.
interface Gesture {
  pointerId: number
  x: number
  y: number
  origin: number
  moving: number[]
  ghost?: HTMLElement
  marker?: Element | null
  gap?: number | null
}
export function bindPageOrder(
  grid: HTMLElement,
  total: number,
  move: (moving: number[], gap: number, origin: number, focus: boolean) => void,
  busy: () => boolean
) {
  // 原生指针捕获和命中检测只在已挂载的预览组件内使用。
  const el = (id: string) => grid.closest('.canvasPane')!.querySelector<HTMLElement>('#' + id)!
  const controller = new AbortController()
  const signal = controller.signal
  const group = el('groupMove') as HTMLInputElement
  const dialog = el('moveDialog') as HTMLDialogElement
  let selected: Set<number>,
    enabled: boolean,
    drag: Gesture | null = null,
    frame: number,
    suppressClick = false

  const tileAt = (i: number) => grid.querySelector<HTMLElement>('[data-index="' + i + '"]')
  function pagesAt(index: number) {
    if (group.checked && !group.disabled && selected.has(index)) return [...selected].sort((a, b) => a - b)
    return [index]
  }

  function update(available: boolean, selection: Set<number>) {
    selected = selection
    enabled = available
    grid.classList.toggle('sortable', enabled)
    group.disabled = !enabled || selected.size < 2 || selected.size === total
    el('groupOption').hidden = group.disabled
    if (!enabled) cancel()
  }

  function clearMarker() {
    if (!drag) return
    drag.marker?.classList.remove('insert-before', 'insert-after')
    drag.marker = null
    drag.gap = null
  }

  function cancel() {
    if (!drag) return
    const { pointerId, ghost, moving } = drag
    clearMarker()
    cancelAnimationFrame(frame)
    for (const i of moving) tileAt(i)?.classList.remove('lifted')
    ghost?.remove()
    document.body.classList.remove('moving')
    drag = null
    if (grid.hasPointerCapture(pointerId)) grid.releasePointerCapture(pointerId)
  }

  function lift() {
    if (!drag) return
    const ghost = document.createElement('div')
    ghost.className = 'pageGhost'
    ghost.setAttribute('aria-hidden', 'true')
    const source = tileAt(drag.origin)?.querySelector('canvas')
    if (source) {
      const image = document.createElement('canvas')
      const scale = Math.min(90 / source.width, 96 / source.height)
      image.width = Math.max(1, source.width * scale)
      image.height = Math.max(1, source.height * scale)
      image.getContext('2d')!.drawImage(source, 0, 0, image.width, image.height)
      ghost.append(image)
    }
    const label = document.createElement('span')
    label.textContent =
      drag.moving.length === 1
        ? t('pageNo', { page: drag.origin + 1 })
        : t('pageCount', { count: drag.moving.length })
    ghost.append(label)
    document.body.append(ghost)
    document.body.classList.add('moving')
    drag.ghost = ghost
    for (const i of drag.moving) tileAt(i)?.classList.add('lifted')
    suppressClick = true
    grid.setPointerCapture(drag.pointerId)
    frame = requestAnimationFrame(autoScroll)
  }

  // Hit-test the actual layout, including the gutters between rows and the
  // trailing space of a partial last row. The marker is the insertion boundary.
  function targetAt(x: number, y: number) {
    if (!drag) return null
    const box = grid.getBoundingClientRect()
    if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return null
    const hit = (left: number, top: number) =>
      document.elementFromPoint(left, top)?.closest<HTMLElement>('#grid .tile')
    let tile = hit(x, y) || hit(x - 12, y) || hit(x + 12, y) || hit(x, y - 10) || hit(x, y + 10)
    if (!tile) {
      if (!grid.lastElementChild || !grid.firstElementChild) return null
      const last = grid.lastElementChild.getBoundingClientRect()
      if (
        grid.lastElementChild?.getAttribute('data-index') === String(total - 1) &&
        y >= last.top &&
        (x >= last.right || y >= last.bottom)
      )
        tile = grid.lastElementChild as HTMLElement
      else if (x <= grid.firstElementChild!.getBoundingClientRect().left) tile = hit(box.left + 26, y)
      if (!tile) return null
    }
    const index = Number(tile.dataset.index)
    if (drag.moving.includes(index)) return null
    const bounds = tile.getBoundingClientRect()
    const offset = x - bounds.left - bounds.width / 2
    const after = Math.abs(offset) < 5 ? index > drag.origin : offset > 0
    return { tile, after, gap: index + Number(after) }
  }

  function paintMarker() {
    if (!drag) return
    const target = targetAt(drag.x, drag.y)
    if (target && target.gap === drag.gap && target.tile === drag.marker) return
    clearMarker()
    if (!target) return
    drag.gap = target.gap
    drag.marker = target.tile
    target.tile.classList.add(target.after ? 'insert-after' : 'insert-before')
  }

  function autoScroll() {
    if (!drag?.ghost) return
    const rect = grid.getBoundingClientRect()
    const top = Math.max(0, rect.top),
      bottom = Math.min(innerHeight, rect.bottom)
    const { x, y } = drag
    if (x >= rect.left && x <= rect.right && y >= top && y <= bottom) {
      const speed = Math.max(0, 42 - (bottom - y)) - Math.max(0, 42 - (y - top))
      if (speed) {
        const before = grid.scrollTop
        grid.scrollTop += Math.sign(speed) * Math.ceil(Math.abs(speed) * 0.34)
        if (before !== grid.scrollTop) paintMarker()
      }
    }
    frame = requestAnimationFrame(autoScroll)
  }

  grid.addEventListener(
    'pointerdown',
    (event) => {
      suppressClick = false
      if (!enabled || busy() || !event.isPrimary || event.button !== 0 || drag) return
      const tile = (event.target as HTMLElement).closest<HTMLElement>('.tile')
      if (!tile || (event.target as HTMLElement).closest<HTMLElement>('.zoom')) return
      // Leave native touch panning on the page itself. Only the handle captures touch.
      if (event.pointerType !== 'mouse' && !(event.target as HTMLElement).closest<HTMLElement>('.pageGrip'))
        return
      const origin = Number(tile.dataset.index)
      drag = {
        origin,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moving: pagesAt(origin)
      }
    },
    { signal }
  )

  window.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return
      const x = event.clientX,
        y = event.clientY
      if (!drag.ghost) {
        if (Math.hypot(x - drag.x, y - drag.y) < 6) return
        lift()
      }
      drag.x = x
      drag.y = y
      drag.ghost!.style.transform = 'translate(' + (x + 14) + 'px,' + (y + 12) + 'px)'
      paintMarker()
    },
    { signal }
  )

  window.addEventListener(
    'pointerup',
    (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return
      const { origin, moving, ghost } = drag
      const target = ghost && targetAt(event.clientX, event.clientY)
      cancel()
      if (target) move(moving, target.gap, origin, false)
    },
    { signal }
  )
  window.addEventListener('pointercancel', cancel, { signal })
  window.addEventListener('blur', cancel, { signal })
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') cancel()
    },
    { signal }
  )
  grid.addEventListener(
    'lostpointercapture',
    (event) => {
      if (drag?.pointerId === event.pointerId && event.target === grid) cancel()
    },
    { signal }
  )

  grid.addEventListener(
    'click',
    (event) => {
      if (suppressClick && event.detail) {
        event.stopImmediatePropagation()
        return
      }
      const handle = (event.target as HTMLElement).closest<HTMLElement>('.pageGrip')
      if (!handle || !enabled || busy()) return
      const origin = Number(handle.closest<HTMLElement>('.tile')!.dataset.index)
      const moving = pagesAt(origin)
      const input = el('movePosition') as HTMLInputElement
      const max = total - moving.length + 1
      input.max = String(max)
      input.value = String(Math.min(origin + 1, max))
      el('moveHint').textContent =
        moving.length === 1 ? t('moveOne', { max }) : t('moveHint', { count: moving.length, max })
      el('moveForm').onsubmit = (e) => {
        e.preventDefault()
        // Convert a position in the remaining list to a gap in the original list.
        let gap = input.valueAsNumber - 1
        for (const i of moving) if (i <= gap) gap++
        dialog.close()
        move(moving, gap, origin, true)
      }
      dialog.showModal()
      input.select()
    },
    { capture: true, signal }
  )
  el('closeMove').addEventListener('click', () => dialog.close(), { signal })

  grid.addEventListener(
    'keydown',
    (event) => {
      if (
        !enabled ||
        busy() ||
        !event.altKey ||
        !(event.target as HTMLElement).closest<HTMLElement>('.pageGrip')
      )
        return
      const origin = Number((event.target as HTMLElement).closest<HTMLElement>('.tile')!.dataset.index)
      const moving = pagesAt(origin)
      const gap = { ArrowLeft: moving[0] - 1, ArrowRight: moving.at(-1)! + 2, Home: 0, End: total }[
        event.key as 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'
      ]
      if (gap === undefined) return
      event.preventDefault()
      move(moving, gap, origin, true)
    },
    { signal }
  )

  return {
    update,
    destroy() {
      cancel()
      controller.abort()
      el('moveForm').onsubmit = null
      grid.classList.remove('sortable')
      el('groupOption').hidden = true
    }
  }
}
