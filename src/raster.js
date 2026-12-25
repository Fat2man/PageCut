function makeCanvas(width, height) {
  if (!(width > 0 && height > 0) || width > 32767 || height > 32767 || width * height > 40000000)
    throw Error('图片尺寸超限，请降低分辨率、减少拼接页数或分开导出。')
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  return canvas
}

async function renderPage(doc, index, scale) {
  const page = await doc.getPage(index + 1)
  try {
    const viewport = page.getViewport({scale})
    const canvas = makeCanvas(viewport.width, viewport.height)
    await page.render({canvas, viewport}).promise
    return canvas
  } finally { page.cleanup() }
}

// Render one source page at a time. The long-image canvas is allocated only
// after the whole layout has passed the dimensions check.
async function exportImages(doc, indices, options, emit) {
  const {format, scale, quality, long, progress} = options
  const mime = 'image/' + format
  const ext = format === 'jpeg' ? 'jpg' : format
  let sheet, ctx, y = 0
  if (long) {
    let width = 0, height = 0
    for (const index of indices) {
      const viewport = (await doc.getPage(index + 1)).getViewport({ scale })
      width = Math.max(width, Math.ceil(viewport.width))
      height += Math.ceil(viewport.height)
    }
    sheet = makeCanvas(width, height)
    ctx = sheet.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0,0,width,height)
  }
  for (const [position,index] of indices.entries()) {
    progress?.(position + 1)
    const canvas = await renderPage(doc,index,scale)
    try {
      if (sheet) {
        ctx.drawImage(canvas, Math.floor((sheet.width - canvas.width)/2), y)
        y += canvas.height
      } else {
        const suffix = String(position+1).padStart(3,'0') + '_第' + (index+1) + '页.' + ext
        await emit(suffix, await canvasBlob(canvas,mime,quality))
      }
    } finally { canvas.width = canvas.height = 0 }
  }
  if (sheet) {
    try { await emit('长图.' + ext, await canvasBlob(sheet,mime,quality)) }
    finally { sheet.width = sheet.height = 0 }
  }
}

function feedback(id, text, error = false) {
  el(id).textContent = text
  el(id).classList.toggle('error', error)
}

const imageExportDialog = el('imageExport')
el('toImages').onclick = () => {
  el('imageRange').value = active.range.trim() || fullRange(active.total)
  feedback('imageStatus','')
  imageExportDialog.showModal()
}
el('closeImages').onclick = () => imageExportDialog.close()
el('imageFormat').onchange = () => {
  el('imageQuality').disabled = el('imageFormat').value === 'png'
}
imageExportDialog.oncancel = event => { if (busy) event.preventDefault() }

async function runImageExport(copy) {
  if (busy) return
  const prefix = safeStem(active.name.replace(/\.pdf$/i,''))
  const format = el('imageFormat').value
  const quality = el('imageQuality').valueAsNumber / 100
  lock(true)
  imageExportDialog.querySelector('.fields').inert = true
  imageExportDialog.querySelectorAll('button').forEach(b => b.disabled = true)
  try {
    const indices = selection(el('imageRange').value, active.total)
    if (copy && (indices.length !== 1 || format !== 'png')) throw Error('复制时请选择一页并使用 PNG 格式。')
    if (format !== 'png' && !(quality >= .01 && quality <= 1)) throw Error('图片质量须在 1 至 100 之间。')
    const long = el('imageLayout').value === 'long'
    const progress = i => feedback('imageStatus','正在转换 ' + i + ' / ' + indices.length)
    const options = {format, quality, long, scale:Number(el('imageDpi').value)/72, progress}
    const files = Object.create(null)
    await exportImages(await preview.document(), indices, options, async (suffix, blob) => {
      const name = prefix + '_' + suffix
      if (copy) {
        try { await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]) }
        catch { throw Error('浏览器不允许复制图片，请使用导出图片。') }
      } else if (long || indices.length === 1) saveBlob(blob,name)
      else files[name] = new Uint8Array(await blob.arrayBuffer())
    })
    if (Object.keys(files).length)
      saveBlob(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}),prefix + '_图片.zip')
    feedback('imageStatus',copy ? '已复制到剪贴板。' : '导出完成，请查看浏览器下载记录。')
  } catch (error) { feedback('imageStatus',error.message,true) }
  finally {
    imageExportDialog.querySelector('.fields').inert = false
    imageExportDialog.querySelectorAll('button').forEach(b => b.disabled = false)
    lock(false)
  }
}
el('copyImage').onclick = () => runImageExport(true)
el('exportImage').onclick = () => runImageExport(false)
