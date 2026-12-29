import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

export function thumbnails(doc: PDFDocumentProxy, grid: HTMLElement) {
  type Job = { task?: RenderTask }
  const jobs = new Map<HTMLElement, Job>()
  const pending = new Set<HTMLElement>()
  let active = 0,
    closed = false
  function release(target: HTMLElement) {
    jobs.get(target)?.task?.cancel()
    jobs.delete(target)
    const canvas = target.querySelector('canvas')
    if (canvas) canvas.width = canvas.height = 0
    target.replaceChildren()
    delete target.dataset.failed
  }

  async function paint(target: HTMLElement, index: number, size: number) {
    const job: Job = {}
    jobs.set(target, job)
    let page, canvas: HTMLCanvasElement | undefined
    try {
      page = await doc.getPage(index + 1)
      if (jobs.get(target) !== job) return
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(size / base.width, (size * 1.4) / base.height)
      const viewport = page.getViewport({ scale })
      canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      job.task = page.render({ canvas, viewport })
      await job.task.promise
      if (!closed && jobs.get(target) === job && target.isConnected) target.replaceChildren(canvas)
    } catch {
      if (jobs.get(target) === job) target.dataset.failed = 'true'
    } finally {
      if (jobs.get(target) === job) jobs.delete(target)
      if (canvas && !target.contains(canvas)) canvas.width = canvas.height = 0
      page?.cleanup()
    }
  }

  // Bound thumbnail concurrency and discard canvases outside the scroll window.
  function pump() {
    while (!closed && active < 2 && pending.size) {
      const tile = pending.values().next().value!
      pending.delete(tile)
      active++
      paint(tile.querySelector<HTMLElement>('.sheet')!, Number(tile.dataset.index), 360).finally(() => {
        active--
        pump()
      })
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (closed) return
      for (const { target, isIntersecting } of entries) {
        if (!(target instanceof HTMLElement) || target.parentElement !== grid) continue
        if (isIntersecting) pending.add(target)
        else {
          pending.delete(target)
          release(target.querySelector<HTMLElement>('.sheet')!)
        }
      }
      pump()
    },
    { root: grid, rootMargin: '180px 0px' }
  )
  // Virtual rows enter and leave without replacing the PDF.js session.
  const changes = new MutationObserver((records) => {
    if (closed) return
    for (const record of records) {
      for (const tile of record.removedNodes) {
        if (!(tile instanceof HTMLElement) || tile.parentElement === grid) continue
        observer.unobserve(tile)
        pending.delete(tile)
        release(tile.querySelector<HTMLElement>('.sheet')!)
      }
      for (const tile of record.addedNodes)
        if (tile instanceof HTMLElement && tile.parentElement === grid) observer.observe(tile)
    }
  })
  changes.observe(grid, { childList: true })
  for (const tile of grid.children) observer.observe(tile)

  return {
    paint,
    release,
    destroy() {
      closed = true
      changes.disconnect()
      observer.disconnect()
      pending.clear()
      for (const target of jobs.keys()) release(target)
      for (const canvas of grid.querySelectorAll('canvas')) canvas.width = canvas.height = 0
    }
  }
}
