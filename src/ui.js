const el = id => document.getElementById(id)
let source, preview, busy = false
function statusMessage(message = '', error = false) {
  el('status').textContent = message
  el('status').classList.toggle('error', error)
}
function lock(value) {
  busy = value
  el('preview').inert = value
  for (const id of ['choose','change','demo','range','save']) el(id).disabled = value
}
function validate() {
  const value = el('range').value.trim()
  let pages = []
  try {
    if (value) pages = selection(value, source.getPageCount())
    statusMessage()
  } catch (err) {
    statusMessage(err.message, true)
  }
  el('save').disabled = !pages.length
  el('saveLabel').textContent = pages.length ? '下载 PDF（' + pages.length + ' 页）' : '下载 PDF'
  preview?.sync(pages, Boolean(value && !pages.length))
  return pages
}
async function example() {
  const doc = await PDFLib.PDFDocument.create()
  for (let i = 1; i <= 200; i++) {
    const page = doc.addPage()
    page.drawText('PageCut   /   SAMPLE DOCUMENT', {x:54,y:760,size:14})
    page.drawText('Page ' + i, {x:54,y:421,size:60,color:PDFLib.rgb(.06,.42,.35)})
  }
  return doc
}
async function openFile(file) {
  if (busy) return
  lock(true)
  statusMessage('正在读取文件…')
  try {
    const bytes = file && await file.arrayBuffer()
    const doc = file ? await PDFLib.PDFDocument.load(bytes) : await example()
    const total = doc.getPageCount()
    if (!total) throw Error()
    source = doc
    el('name').textContent = file ? file.name : 'PageCut-demo.pdf'
    el('count').textContent = '共 ' + total + ' 页'
    el('start').hidden = true
    el('edit').hidden = false
    el('form').after(el('status'))
    document.querySelector('main').classList.add('editing')
    preview = createPreview(value => {
      el('range').value = value
      validate()
    })
    // PDF.js transfers its buffer to a worker. Keep pdf-lib's input intact for export.
    preview.open(file ? file.arrayBuffer() : doc.save(), total)
    el('range').value = file ? '' : '50-80'
    lock(false)
    validate()
    el('range').focus()
  } catch (err) {
    lock(false)
    if (source) validate()
    statusMessage(err instanceof PDFLib.EncryptedPDFError ? '文件已加密，请选择未加密的 PDF。' : '无法读取，请检查 PDF 是否完整。', true)
  }
}
el('drop').onclick = () => { if (!busy) el('file').click() }
el('file').onchange = event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) openFile(file)
}
el('demo').onclick = () => openFile(null)
el('change').onclick = () => {
  preview?.destroy()
  preview = null
  document.querySelector('main').classList.remove('editing')
  source = null
  el('edit').hidden = true
  el('start').hidden = false
  el('start').after(el('status'))
  el('name').textContent = el('range').value = ''
  statusMessage()
}
window.ondragover = e => e.preventDefault()
window.ondrop = e => e.preventDefault()
el('drop').ondragover = () => el('drop').classList.add('over')
el('drop').ondragleave = () => el('drop').classList.remove('over')
el('drop').ondrop = e => {
  el('drop').classList.remove('over')
  const files = e.dataTransfer.files
  if (files.length === 1) openFile(files[0])
  else statusMessage('请一次拖入一个 PDF 文件。', true)
}
el('expand').onclick = () => {
  const hidden = !el('preview').hidden
  el('preview').hidden = hidden
  el('jump').hidden = hidden || el('grid').hidden
  el('expand').setAttribute('aria-expanded', !hidden)
}
el('range').oninput = () => {
  preview?.resetAnchor()
  validate()
}
el('form').onsubmit = async e => {
  e.preventDefault()
  if (busy) return
  const pages = validate()
  if (!pages.length) return
  lock(true)
  statusMessage('正在生成 PDF…')
  try {
    const bytes = await extract(source, pages)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}))
    const suffix = el('range').value.trim().replace(/\s/g,'').replace(/[,，]/g,'_')
    link.download = el('name').textContent.replace(/\.pdf$/i,'').slice(0,60) + '_' +
      (suffix.length < 40 ? suffix : 'selected') + '.pdf'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    statusMessage('已生成 ' + pages.length + ' 页 PDF，请查看浏览器下载记录。')
  } catch {
    statusMessage('生成失败，请检查文件或缩小页码范围。', true)
  } finally { lock(false) }
}
for (const id of ['help','license']) el(id).onclick = () => {
  el('tips').hidden = id !== 'help'
  el('terms').hidden = id !== 'license'
  el('info').showModal()
  el('info').scrollTop = 0
}
el('close').onclick = () => el('info').close()
