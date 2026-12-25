// Load PDF.js from the single HTML file. No PDF or font requests go to the network.
let renderer
async function loadRenderer() {
  const assets = JSON.parse(el('assets').textContent)
  async function unpack(name) {
    if (!Object.hasOwn(assets, name)) throw Error('缺少预览资源')
    const bytes = Uint8Array.from(atob(assets[name]), c => c.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  async function scriptURL(name) {
    return URL.createObjectURL(new Blob([await unpack(name)], { type: 'text/javascript' }))
  }
  const pdf = await import(await scriptURL('pdf.min.mjs'))
  const workerURL = await scriptURL('pdf.worker.min.mjs')
  class BinaryDataFactory {
    fetch({ filename }) { return unpack(filename) }
  }
  // Supply the port directly: file:// documents cannot import PDF.js's nested blob wrapper.
  return data => {
    const port = new Worker(workerURL)
    const worker = new pdf.PDFWorker({ port })
    const task = pdf.getDocument({ data, worker, BinaryDataFactory, useWorkerFetch: false })
    const failure = new Promise((_, reject) => port.addEventListener('error', reject, { once: true }))
    return {
      promise: Promise.race([task.promise, failure]),
      async destroy() {
        try { await task.destroy() }
        finally {
          worker.destroy()
          port.terminate()
        }
      }
    }
  }
}

// A session owns its PDF.js worker, pending renders and object references.
// File replacement cancels the session even while modules or pages are loading.
function createPreview(range, onToggle, order) {
  const grid = el('grid')
  const viewer = el('viewer')
  let loading, doc, observer, total, current, anchor
  let ready, splitAction, sorting
  let closed = false, invalid = false, selected = new Set()
  const jobs = new Map()
  const pending = new Set()
  let active = 0

  function release(target) {
    jobs.get(target)?.task?.cancel()
    jobs.delete(target)
    const canvas = target.querySelector('canvas')
    if (canvas) canvas.width = canvas.height = 0
    target.textContent = '加载中…'
  }

  async function paint(target, index, size) {
    const job = {}
    jobs.set(target, job)
    let page
    try {
      page = await doc.getPage(index + 1)
      if (jobs.get(target) !== job) return
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(size / base.width, size * 1.4 / base.height)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      job.task = page.render({ canvas, viewport })
      await job.task.promise
      if (jobs.get(target) === job) target.replaceChildren(canvas)
    } catch {
      if (jobs.get(target) === job) target.textContent = '本页预览失败'
    } finally {
      if (jobs.get(target) === job) jobs.delete(target)
      page?.cleanup()
    }
  }

  // Bound thumbnail concurrency and discard canvases outside the scroll window.
  function pump() {
    while (!closed && active < 2 && pending.size) {
      const tile = pending.values().next().value
      pending.delete(tile)
      active++
      paint(tile.querySelector('.sheet'), Number(tile.dataset.index), 360).finally(() => {
        active--
        pump()
      })
    }
  }

  function locate(index) {
    const tile = grid.children[index]
    if (!tile) return
    grid.scrollTop += tile.getBoundingClientRect().top - grid.getBoundingClientRect().top - 12
    el('pageNumber').value = index + 1
  }

  function sync(pages, hasError) {
    invalid = hasError
    const next = new Set(pages)
    for (const i of new Set([...selected, ...next])) {
      if (next.has(i) !== selected.has(i))
        grid.children[i]?.querySelector('.thumb').setAttribute('aria-pressed', next.has(i))
    }
    selected = next
    if (doc) {
      sorting?.update(!splitAction && !invalid, selected)
      const status = el('previewStatus')
      if (splitAction) status.textContent = splitAction.hint
      else if (!range) status.textContent = '合并结果仅供预览。点击页面放大，修改文件顺序或页码可重新生成。'
      else if (invalid) status.textContent = '请先修正或清空页码，再点选页面。'
      else if (sorting) status.textContent = '单击选页，Shift 连选，双击放大。拖动缩略图排序，或点击右下角手柄指定位置。'
      else status.textContent = '单击选页，按住 Shift 连选。双击或点击放大镜查看大图。'
    }
    el('pick').disabled = invalid
    el('pick').textContent = selected.has(current) ? '取消选择' : '选择此页'
  }

  function toggle(index, shift) {
    if (invalid) return range.focus()
    onToggle(formatPages(togglePage(selected, index, shift ? anchor : null)))
    anchor = index
  }

  function show(index) {
    if (index < 0 || index >= total) return
    current = index
    el('viewerTitle').textContent = '第 ' + (index + 1) + ' 页 / 共 ' + total + ' 页'
    el('prev').disabled = !index
    el('next').disabled = index === total - 1
    el('pick').hidden = !range || Boolean(splitAction)
    el('pick').textContent = selected.has(index) ? '取消选择' : '选择此页'
    if (!viewer.open) viewer.showModal()
    release(el('large'))
    paint(el('large'), index, 1600)
  }

  function mount() {
    const fragment = document.createDocumentFragment()
    for (let index = 0; index < total; index++) {
      const tile = el('tile').content.firstElementChild.cloneNode(true)
      tile.dataset.index = index
      tile.querySelector('.number').textContent = index + 1
      const original = order?.pages?.[index]?.index ?? index
      if (original !== index) {
        const label = document.createElement('span')
        label.className = 'originalPage'
        label.textContent = '原 ' + (original+1)
        tile.querySelector('.thumb').append(label)
      }
      const handle = tile.querySelector('.pageGrip')
      handle.title = '拖动排序或点击移动第 ' + (index+1) + ' 页'
      handle.setAttribute('aria-label',handle.title)
      const thumb = tile.querySelector('.thumb')
      thumb.setAttribute('aria-label', '第 ' + (index + 1) + ' 页')
      thumb.setAttribute('aria-pressed', selected.has(index))
      if (!range) {
        thumb.removeAttribute('aria-pressed')
        tile.querySelector('.zoom').hidden = true
      }
      const zoom = tile.querySelector('.zoom')
      zoom.title = '放大第 ' + (index + 1) + ' 页'
      zoom.setAttribute('aria-label', zoom.title)
      fragment.append(tile)
    }
    grid.replaceChildren(fragment)
    if (order && total > 1) sorting = bindPageOrder(grid, total, order.move)
    let firstClick
    grid.onclick = event => {
      const tile = event.target.closest('.tile')
      if (!tile) return
      const index = Number(tile.dataset.index)
      if (!range || event.target.closest('.zoom')) return show(index)
      if (splitAction) return splitAction.cut ? splitAction.cut(index + 1) : show(index)
      if (!event.target.closest('.thumb')) return
      // Restore the exact input before opening a double-clicked page. Toggling
      // twice would move a previously selected page to the end of the export.
      if (event.detail === 2 && firstClick?.index === index) {
        anchor = firstClick.anchor
        onToggle(firstClick.range)
        return show(index)
      }
      firstClick = { index, anchor, range: range.value }
      toggle(index, event.shiftKey)
    }
    el('prev').onclick = () => show(current - 1)
    el('next').onclick = () => show(current + 1)
    el('pick').onclick = () => toggle(current, false)
    el('closeViewer').onclick = () => viewer.close()
    viewer.onclose = () => release(el('large'))
    viewer.onkeydown = event => {
      if (event.key === 'ArrowLeft') show(current - 1)
      if (event.key === 'ArrowRight') show(current + 1)
    }
    el('jump').onsubmit = event => {
      event.preventDefault()
      locate(el('pageNumber').valueAsNumber - 1)
    }
    el('jump').hidden = el('preview').hidden
    grid.hidden = false
    sync(selected, invalid)
    const navigation = order?.navigation
    if (navigation) {
      el('preview').style.minHeight = ''
      grid.scrollTop = navigation.scroll
      const tile = grid.children[navigation.index]
      const box = grid.getBoundingClientRect()
      const bounds = tile.getBoundingClientRect()
      const scrollBy = box.top - navigation.top
      if (box.height && window.scrollY === navigation.windowY) window.scrollBy(0,scrollBy)
      if (bounds.top < box.top || bounds.bottom > box.bottom) {
        grid.scrollTop += bounds.top - box.top - (box.height - bounds.height)/2
        tile.scrollIntoView({ block:'nearest' })
      }
      el('pageNumber').value = navigation.index + 1
      if (navigation.focus) tile.querySelector('.pageGrip').focus({preventScroll:true})
    } else locate(selected.values().next().value ?? 0)
    observer = new IntersectionObserver(entries => {
      if (closed) return
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) pending.add(target)
        else {
          pending.delete(target)
          release(target.querySelector('.sheet'))
        }
      }
      pump()
    }, { root: grid, rootMargin: '180px 0px' })
    for (const tile of grid.children) observer.observe(tile)
  }

  async function open(bytes, count) {
    total = count
    if (order?.navigation) el('preview').style.minHeight = order.navigation.height + 'px'
    el('pageNumber').max = count
    el('jump').hidden = grid.hidden = true
    el('previewStatus').textContent = '正在加载页面预览…'
    try {
      renderer ??= loadRenderer()
      const [load, data] = await Promise.all([renderer, bytes])
      if (closed) return
      loading = load(data)
      doc = await loading.promise
      if (closed) return
      if (doc.numPages !== total) throw Error('页数不一致')
      mount()
    } catch {
      if (closed) return
      destroy()
      el('jump').hidden = grid.hidden = true
      el('previewStatus').textContent = range ? '预览不可用，仍可输入页码下载 PDF。' : '预览不可用，仍可合并下载。'
    }
  }

  function destroy() {
    closed = true
    el('preview').style.minHeight = ''
    sorting?.destroy()
    observer?.disconnect()
    pending.clear()
    for (const target of jobs.keys()) release(target)
    grid.replaceChildren()
    grid.onclick = viewer.onkeydown = viewer.onclose = null
    for (const id of ['prev','next','pick','closeViewer']) el(id).onclick = null
    el('jump').onsubmit = null
    loading?.destroy().catch(() => {})
    doc = loading = null
  }

  return {
    open(bytes, count) { ready = open(bytes, count) },
    sync, destroy, locate,
    async document() {
      await ready
      if (!doc || closed) throw Error('当前文件无法渲染，请更换文件或浏览器。')
      return doc
    },
    resetAnchor() { anchor = null },
    setSplit(action) { splitAction = action },
    async chapters() {
      await ready
      if (!doc || closed) throw Error('无法读取书签，请选择其他拆分方式。')
      return chapterStarts(doc)
    }
  }
}
