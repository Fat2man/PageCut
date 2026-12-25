// Decode through the browser to honour EXIF orientation, including WebP sources.
async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d').drawImage(bitmap, 0, 0)
    return canvas
  } finally { bitmap.close() }
}

function canvasBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob && blob.type === type) resolve(blob)
    else reject(Error('图片过大或浏览器不支持该格式，请降低分辨率或更换格式。'))
  }, type, quality))
}

const pictures = (() => {
  const items = []
  const panel = el('pictures')
  let dragged
  const native = () => el('paper').value === 'native'
  const perPage = () => native() ? 1 : Number(el('perSheet').value)

  function refresh() {
    for (const id of ['perSheet','direction','fit']) el(id).disabled = native()
    el('photoCount').textContent = items.length + ' 张图片 · 共 ' + Math.ceil(items.length / perPage()) + ' 页'
    el('photos').replaceChildren(...items.map(({row, file}, i) => {
      row.querySelector('span').textContent = (i+1) + '. ' + file.name
      row.querySelector('button').disabled = !i
      row.querySelectorAll('button')[1].disabled = i === items.length - 1
      return row
    }))
  }

  function moveItem(item, target) {
    const i = items.indexOf(item)
    if (i < 0 || target < 0 || target >= items.length) return
    items.splice(i, 1)
    items.splice(target, 0, item)
    refresh()
  }

  function remove(item) {
    URL.revokeObjectURL(item.url)
    items.splice(items.indexOf(item), 1)
    if (items.length) refresh()
    else leave()
  }

  function makeItem(file) {
    const row = document.createElement('li')
    const url = URL.createObjectURL(file)
    const item = { file, url, row }
    row.draggable = true
    row.innerHTML = '<img draggable="false" alt=""><span></span><div class="row"><button>前移</button><button>后移</button><button>移除</button></div>'
    row.querySelector('img').src = url
    const [left, right, del] = row.querySelectorAll('button')
    left.onclick = () => moveItem(item, items.indexOf(item)-1)
    right.onclick = () => moveItem(item, items.indexOf(item)+1)
    del.onclick = () => remove(item)
    row.ondragstart = e => {
      dragged = item
      e.dataTransfer.setData('application/x-photo', 'move')
    }
    row.ondragover = e => {
      if (dragged) { e.preventDefault(); row.classList.add('target') }
    }
    row.ondragleave = () => row.classList.remove('target')
    row.ondragend = () => { dragged = null }
    row.ondrop = e => {
      if (!dragged) return
      e.preventDefault()
      e.stopPropagation()
      row.classList.remove('target')
      moveItem(dragged, items.indexOf(item))
      dragged = null
    }
    return item
  }

  async function add(files) {
    if (busy) return
    lock(true)
    const failed = []
    try {
      for (const file of files) {
        try {
          if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error()
          const image = await createImageBitmap(file)
          image.close()
          items.push(makeItem(file))
        } catch { failed.push(file.name) }
      }
      if (items.length) {
        el('title').textContent = '图片转 PDF'
        el('start').hidden = true
        panel.hidden = false
        document.querySelector('main').classList.add('editing')
        refresh()
      }
      statusMessage(failed.length ? '无法添加：' + failed.join('、') : '', true)
    } finally { lock(false) }
  }

  function leave() {
    for (const item of items) URL.revokeObjectURL(item.url)
    items.length = 0
    el('photos').replaceChildren()
    panel.hidden = true
    el('change').onclick()
  }

  async function create(open) {
    const margin = el('margin').valueAsNumber * 72 / 25.4
    if (!Number.isFinite(margin) || margin < 0 || margin > 50 * 72 / 25.4)
      return statusMessage('边距应在 0 至 50 毫米之间。', true)
    const count = perPage()
    let file
    lock(true)
    try {
      const doc = await PDFLib.PDFDocument.create()
      let page, columns, rows, width, height
      for (const [i, item] of items.entries()) {
        statusMessage('正在排版 ' + (i+1) + ' / ' + items.length)
        const canvas = await imageCanvas(item.file)
        const blob = await canvasBlob(canvas, item.file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .96)
        canvas.width = canvas.height = 0
        const bytes = await blob.arrayBuffer()
        const img = blob.type === 'image/jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes)
        if (i % count === 0) {
          const dir = el('direction').value
          const landscape = dir === 'landscape' || (dir === 'auto' && img.width > img.height)
          const paper = [...(PDFLib.PageSizes[el('paper').value] || [])]
          if (landscape) paper.reverse()
          page = doc.addPage(native() ? [img.width + 2*margin, img.height + 2*margin] : paper)
          columns = landscape ? Math.ceil(Math.sqrt(count)) : Math.floor(Math.sqrt(count))
          rows = count / columns
          width = (page.getWidth()-2*margin) / columns
          height = (page.getHeight()-2*margin) / rows
        }
        const cell = i % count
        const x = margin + cell % columns * width
        const y = margin + (rows-1-Math.floor(cell / columns)) * height
        const scale = (el('fit').value === 'cover' ? Math.max : Math.min)(width/img.width, height/img.height)
        const w = img.width*scale, h = img.height*scale
        // A cover crop must never spill into neighbouring cells or the margin.
        page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.rectangle(x,y,width,height), PDFLib.clip(), PDFLib.endPath())
        page.drawImage(img, {x:x+(width-w)/2, y:y+(height-h)/2, width:w, height:h})
        page.pushOperators(PDFLib.popGraphicsState())
      }
      file = new File([await doc.save()], '图片合成.pdf', {type:'application/pdf'})
      if (!open) {
        saveBlob(file, file.name)
        statusMessage('已生成 ' + doc.getPageCount() + ' 页 PDF。')
      }
    } catch { statusMessage('图片排版失败，请尝试减小图片尺寸。', true) }
    finally { lock(false) }
    if (open && file) {
      leave()
      await addFiles([file])
      el('quick').querySelector('[data-choice=all]').click()
    }
  }

  el('imageChoose').onclick = el('morePhotos').onclick = () => el('images').click()
  el('images').onchange = e => {
    add([...e.target.files])
    e.target.value = ''
  }
  el('paper').onchange = el('perSheet').onchange = refresh
  el('photoSort').onclick = () => {
    items.sort((a,b) => a.file.name.localeCompare(b.file.name, 'zh-CN', { numeric:true }))
    refresh()
  }
  panel.ondragover = e => { if (!dragged) { e.preventDefault(); panel.classList.add('over') } }
  panel.ondragleave = () => panel.classList.remove('over')
  panel.ondrop = e => {
    e.preventDefault()
    panel.classList.remove('over')
    if (!dragged) add([...e.dataTransfer.files])
  }
  el('leavePhotos').onclick = leave
  el('photoSave').onclick = () => create(false)
  el('photoOpen').onclick = () => create(true)
  return { add }
})()
