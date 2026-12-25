// The layer uses the page's visible orientation. Only the watermark becomes
// a PNG; the original PDF text and drawings stay in their original form.
function pageBox(page) {
  const box = page.getCropBox()
  const angle = (page.getRotation().angle % 360 + 360) % 360
  const sideways = angle === 90 || angle === 270
  return {
    width: sideways ? box.height : box.width,
    height: sideways ? box.width : box.height,
    x: box.x + (angle === 90 || angle === 180 ? box.width : 0),
    y: box.y + (angle >= 180 ? box.height : 0),
    rotate: PDFLib.degrees(angle)
  }
}

function stampLayer({width, height}, settings) {
  const { text, font, color, size, opacity, layout, angle, image } = settings
  const scale = Math.min(3, 2000 / Math.max(width,height))
  const canvas = makeCanvas(width*scale, height*scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale,scale)
  ctx.globalAlpha = opacity / 100
  ctx.fillStyle = color
  ctx.font = '600 ' + size + 'px ' + font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const w = image ? size * 4 : ctx.measureText(text).width
  const h = image ? w * image.height / image.width : size * 1.2
  const radians = angle*Math.PI/180
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians))
  const extentW = w*cos + h*sin, extentH = w*sin + h*cos
  const fit = Math.min(1, width*.9/extentW, height*.9/extentH)
  function draw(x,y) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(radians)
    ctx.scale(fit,fit)
    if (image) ctx.drawImage(image,-w/2,-h/2,w,h)
    else ctx.fillText(text,0,0)
    ctx.restore()
  }
  if (layout === 'tile') {
    const cols = Math.max(1, Math.min(40, Math.floor(width / (extentW*fit + 30))))
    const rows = Math.max(1, Math.min(60, Math.floor(height / (extentH*fit + 35))))
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++)
        draw((col+.5)*width/cols,(row+.5)*height/rows)
  } else if (layout === 'bottom') draw(width*.96 - extentW*fit/2, height*.96 - extentH*fit/2)
  else draw(width/2,height/2)
  return canvas
}

async function stampedPDF(source, indices, settings) {
  const result = await PDFLib.PDFDocument.create()
  const pages = await result.copyPages(source, source.getPageIndices())
  const selected = new Set(indices)
  const layers = new Map()
  for (const [i,page] of pages.entries()) {
    result.addPage(page)
    if (!selected.has(i)) continue
    const box = pageBox(page)
    const key = box.width + 'x' + box.height
    if (!layers.has(key)) {
      const layer = stampLayer(box, settings)
      const blob = await canvasBlob(layer)
      layer.width = layer.height = 0
      layers.set(key, await result.embedPng(await blob.arrayBuffer()))
    }
    page.drawImage(layers.get(key),box)
  }
  return result.save()
}

const stampUI = (() => {
  const dialog = el('stamp')
  const key = 'pagecut.stamp.v1'
  const fields = ['Text','Font','Color','Size','Angle','Opacity','Layout']
  let version = 0, timer, background, pageIndex
  function read() {
    const values = {}
    for (const name of fields) {
      const input = el('stamp'+name)
      if (!input.checkValidity() || (input.type === 'number' && !input.value)) throw Error('请检查字号、角度与不透明度。')
      values[name.toLowerCase()] = input.type === 'number' ? input.valueAsNumber : input.value
    }
    return values
  }
  async function settings() {
    const values = read()
    if (el('stampKind').value === 'image') {
      const file = el('stampImage').files[0]
      if (!file) throw Error('请选择水印图片。')
      values.image = await imageCanvas(file)
    } else if (!values.text.trim()) throw Error('请输入水印文字。')
    return values
  }
  function refresh() {
    const image = el('stampKind').value === 'image'
    for (const label of dialog.querySelectorAll('.textField')) label.hidden = image
    el('imageField').hidden = !image
    el('rememberStamp').disabled = image
    el('sizeLabel').textContent = image ? '图片大小（6–200）' : '字号（磅）'
    const request = ++version
    clearTimeout(timer)
    el('stampSave').disabled = true
    timer = setTimeout(async () => {
      try {
        const indices = selection(el('stampRange').value, active.total)
        const index = indices[0]
        const box = pageBox(active.source.getPage(index))
        const options = await settings()
        const base = pageIndex === index ? background :
          await renderPage(await preview.document(), index, 720 / Math.max(box.width,box.height))
        if (request !== version) return
        background = base
        pageIndex = index
        const layer = stampLayer(box,options)
        const output = makeCanvas(base.width,base.height)
        const ctx = output.getContext('2d')
        ctx.drawImage(base,0,0)
        ctx.drawImage(layer,0,0,base.width,base.height)
        el('stampView').replaceChildren(output)
        el('stampHint').textContent = '预览第 ' + (index+1) + ' 页 · 已选 ' + indices.length + ' 页添加水印，导出保留全部 ' + active.total + ' 页。'
        feedback('stampStatus','')
        el('stampSave').disabled = false
      } catch (err) {
        if (request !== version) return
        el('stampView').replaceChildren()
        el('stampHint').textContent = ''
        feedback('stampStatus',err.message,true)
      }
    },120)
  }

  el('toStamp').onclick = () => {
    el('stampRange').value = active.range.trim() || fullRange(active.total)
    dialog.showModal()
    refresh()
  }
  el('stampFields').oninput = refresh
  el('closeStamp').onclick = () => dialog.close()
  dialog.oncancel = event => { if (busy) event.preventDefault() }
  dialog.onclose = () => {
    version++
    clearTimeout(timer)
    background = pageIndex = null
    el('stampImage').value = ''
    el('stampKind').value = 'text'
    el('stampView').replaceChildren()
    el('stampHint').textContent = ''
  }
  for (const action of ['remember','restore','forget']) el(action+'Stamp').onclick = () => {
    try {
      if (action === 'remember') {
        localStorage.setItem(key, JSON.stringify(read()))
        feedback('stampStatus','已保存文字模板。')
      } else if (action === 'forget') {
        localStorage.removeItem(key)
        feedback('stampStatus','已删除模板。')
      } else {
        const config = JSON.parse(localStorage.getItem(key))
        if (!config) throw Error('没有已保存的模板。')
        for (const name of fields) el('stamp'+name).value = config[name.toLowerCase()]
        el('stampKind').value = 'text'
        refresh()
      }
    } catch (err) { feedback('stampStatus', err.message, true) }
  }
  el('stampSave').onclick = async () => {
    lock(true)
    dialog.inert = true
    try {
      const pages = selection(el('stampRange').value,active.total)
      const bytes = await stampedPDF(active.source,pages,await settings())
      saveBlob(new Blob([bytes],{type:'application/pdf'}),safeStem(active.name.replace(/\.pdf$/i,''))+'_水印.pdf')
      feedback('stampStatus','已生成带水印的 PDF。')
    } catch (err) { feedback('stampStatus',err.message,true) }
    finally { dialog.inert = false; lock(false) }
  }
})()
