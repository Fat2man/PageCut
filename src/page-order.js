// Only an editable single-document preview owns these events. Replacing the
// document cancels the gesture, the scrolling frame and all attached listeners.
function bindPageOrder(grid, total, move) {
  const controller = new AbortController()
  const signal = controller.signal
  const group = el('groupMove')
  const dialog = el('moveDialog')
  let selected, enabled, drag, frame, suppressClick = false

  function pagesAt(index) {
    if (group.checked && !group.disabled && selected.has(index))
      return [...selected].sort((a,b) => a-b)
    return [index]
  }

  function update(available, selection) {
    selected = selection
    enabled = available
    grid.classList.toggle('sortable', enabled)
    group.disabled = !enabled || selected.size < 2 || selected.size === total
    el('groupOption').hidden = group.disabled
    if (!enabled) cancel()
  }

  function clearMarker() {
    drag.marker?.classList.remove('insert-before','insert-after')
    drag.marker = null
    drag.gap = null
  }

  function cancel() {
    if (!drag) return
    const { pointerId, ghost, moving } = drag
    clearMarker()
    cancelAnimationFrame(frame)
    for (const i of moving) grid.children[i]?.classList.remove('lifted')
    ghost?.remove()
    document.body.classList.remove('moving')
    drag = null
    if (grid.hasPointerCapture(pointerId)) grid.releasePointerCapture(pointerId)
  }

  function lift() {
    const ghost = document.createElement('div')
    ghost.className = 'pageGhost'
    ghost.setAttribute('aria-hidden','true')
    const source = grid.children[drag.origin].querySelector('canvas')
    if (source) {
      const image = document.createElement('canvas')
      const scale = Math.min(90/source.width,96/source.height)
      image.width = Math.max(1, source.width*scale)
      image.height = Math.max(1, source.height*scale)
      image.getContext('2d').drawImage(source,0,0,image.width,image.height)
      ghost.append(image)
    }
    const label = document.createElement('span')
    label.textContent = drag.moving.length === 1 ? '第 ' + (drag.origin+1) + ' 页' : drag.moving.length + ' 页'
    ghost.append(label)
    document.body.append(ghost)
    document.body.classList.add('moving')
    drag.ghost = ghost
    for (const i of drag.moving) grid.children[i].classList.add('lifted')
    suppressClick = true
    grid.setPointerCapture(drag.pointerId)
    frame = requestAnimationFrame(autoScroll)
  }

  // Hit-test the actual layout, including the gutters between rows and the
  // trailing space of a partial last row. The marker is the insertion boundary.
  function targetAt(x,y) {
    const box = grid.getBoundingClientRect()
    if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return null
    const hit = (left,top) => document.elementFromPoint(left,top)?.closest('#grid .tile')
    let tile = hit(x,y) || hit(x-12,y) || hit(x+12,y) || hit(x,y-10) || hit(x,y+10)
    if (!tile) {
      const last = grid.lastElementChild.getBoundingClientRect()
      if (y >= last.top && (x >= last.right || y >= last.bottom)) tile = grid.lastElementChild
      else if (x <= grid.firstElementChild.getBoundingClientRect().left) tile = hit(box.left+26,y)
      if (!tile) return null
    }
    const index = Number(tile.dataset.index)
    if (drag.moving.includes(index)) return null
    const bounds = tile.getBoundingClientRect()
    const offset = x - bounds.left - bounds.width/2
    const after = Math.abs(offset) < 5 ? index > drag.origin : offset > 0
    return { tile, after, gap: index + Number(after) }
  }

  function paintMarker() {
    const target = targetAt(drag.x,drag.y)
    if (target && target.gap === drag.gap) return
    clearMarker()
    if (!target) return
    drag.gap = target.gap
    drag.marker = target.tile
    target.tile.classList.add(target.after ? 'insert-after' : 'insert-before')
  }

  function autoScroll() {
    if (!drag?.ghost) return
    const rect = grid.getBoundingClientRect()
    const top = Math.max(0,rect.top), bottom = Math.min(innerHeight,rect.bottom)
    const {x,y} = drag
    if (x >= rect.left && x <= rect.right && y >= top && y <= bottom) {
      const speed = Math.max(0, 42-(bottom-y)) - Math.max(0, 42-(y-top))
      if (speed) {
        const before = grid.scrollTop
        grid.scrollTop += Math.sign(speed)*Math.ceil(Math.abs(speed)*.34)
        if (before !== grid.scrollTop) paintMarker()
      }
    }
    frame = requestAnimationFrame(autoScroll)
  }

  grid.addEventListener('pointerdown', event => {
    suppressClick = false
    if (!enabled || busy || !event.isPrimary || event.button !== 0 || drag) return
    const tile = event.target.closest('.tile')
    if (!tile || event.target.closest('.zoom')) return
    // Leave native touch panning on the page itself. Only the handle captures touch.
    if (event.pointerType !== 'mouse' && !event.target.closest('.pageGrip')) return
    const origin = Number(tile.dataset.index)
    drag = { origin, pointerId:event.pointerId, x:event.clientX, y:event.clientY, moving:pagesAt(origin) }
  }, {signal})

  window.addEventListener('pointermove', event => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const x = event.clientX, y = event.clientY
    if (!drag.ghost) {
      if (Math.hypot(x-drag.x,y-drag.y) < 6) return
      lift()
    }
    drag.x = x
    drag.y = y
    drag.ghost.style.transform = 'translate(' + (x+14) + 'px,' + (y+12) + 'px)'
    paintMarker()
  }, {signal})

  window.addEventListener('pointerup', event => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const { origin, moving, ghost } = drag
    const target = ghost && targetAt(event.clientX,event.clientY)
    cancel()
    if (target) move(moving,target.gap,origin,false)
  }, {signal})
  window.addEventListener('pointercancel',cancel,{signal})
  window.addEventListener('blur',cancel,{signal})
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') cancel()
  },{signal})
  grid.addEventListener('lostpointercapture', event => {
    if (drag?.pointerId === event.pointerId && event.target === grid) cancel()
  },{signal})

  grid.addEventListener('click',event => {
    if (suppressClick && event.detail) {
      event.stopImmediatePropagation()
      return
    }
    const handle = event.target.closest('.pageGrip')
    if (!handle || !enabled || busy) return
    const origin = Number(handle.closest('.tile').dataset.index)
    const moving = pagesAt(origin)
    const input = el('movePosition')
    const max = total-moving.length+1
    input.max = max
    input.value = Math.min(origin+1,max)
    el('moveHint').textContent = '移动 ' + moving.length + ' 页，可输入 1 至 ' + max + '。'
    el('moveForm').onsubmit = e => {
      e.preventDefault()
      // Convert a position in the remaining list to a gap in the original list.
      let gap = input.valueAsNumber-1
      for (const i of moving) if (i <= gap) gap++
      dialog.close()
      move(moving,gap,origin,true)
    }
    dialog.showModal()
    input.select()
  },{capture:true, signal})
  el('closeMove').addEventListener('click', () => dialog.close(),{signal})

  grid.addEventListener('keydown', event => {
    if (!enabled || busy || !event.altKey || !event.target.closest('.pageGrip')) return
    const origin = Number(event.target.closest('.tile').dataset.index)
    const moving = pagesAt(origin)
    const gap = {ArrowLeft:moving[0]-1, ArrowRight:moving.at(-1)+2, Home:0, End:total}[event.key]
    if (gap === undefined) return
    event.preventDefault()
    move(moving,gap,origin,true)
  }, {signal})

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
