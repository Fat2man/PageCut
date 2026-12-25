const el = id => document.getElementById(id)
const entries = []
let preview, active, dragging, busy = false

function statusMessage(message = '', error = false) {
  el('status').textContent = message
  el('status').classList.toggle('error', error)
}

function lock(value) {
  busy = value
  el('edit').inert = el('start').inert = value
  el('pictures').inert = value
  el('edit').setAttribute('aria-busy', value)
}

function merging() {
  return entries.length > 1
}

function fullRange(total) {
  return total === 1 ? '1' : '1-' + total
}

function validateEntry(entry) {
  const value = entry.range.trim()
  entry.indices = []
  entry.error = ''
  try {
    if (value) entry.indices = selection(value, entry.total)
  } catch (err) {
    entry.error = err.message
  }
  if (!merging()) return
  const { row, indices, total, error } = entry
  row.querySelector('.details').textContent = '共 ' + total + ' 页 · 已选 ' + indices.length + ' 页'
  row.querySelector('.issue').textContent = error || (indices.length ? '' : '请至少选择一页。')
  row.querySelector('input').setAttribute('aria-invalid', !indices.length)
}

function updateSummary() {
  statusMessage()
  if (!merging()) {
    const { indices, error } = entries[0]
    el('selectedCount').textContent = '已选 ' + indices.length + ' / ' + entries[0].total
    if (error) statusMessage(error, true)
    el('save').disabled = !indices.length
    for (const id of ['turnLeft','turnRight','removePages']) el(id).disabled = !indices.length
    el('undoEdit').disabled = !entries[0].history.length
    el('whole').hidden = !entries[0].history.length
    el('saveLabel').textContent = indices.length ? '下载 PDF（' + indices.length + ' 页）' : '下载 PDF'
    return indices.length
  }
  const mode = el('mode').value
  el('modeHint').hidden = mode !== 'alternate' && mode !== 'reverseBack'
  let count = 0
  el('modeError').textContent = ''
  if (entries.every(entry => entry.indices.length)) {
    try {
      count = mergePlan(entries, mode).length
    } catch (err) {
      el('modeError').textContent = err.message
    }
  }
  el('count').textContent = count ? '合并后共 ' + count + ' 页' : '请检查合并方式和各文件页码'
  el('mergeSave').disabled = el('inspect').disabled = !count
  return count
}

function expandPreview(show) {
  el('preview').hidden = !show
  el('jump').hidden = !show || el('grid').hidden
  el('expand').setAttribute('aria-expanded', show)
}

function markActive(entry) {
  active = entry
  el('quick').hidden = !entry
  for (const item of entries) {
    item.row.classList.toggle('active', item === active)
    item.row.querySelector('.view').setAttribute('aria-pressed', item === active)
  }
  el('previewName').textContent = !merging() ? '' : entry ? entry.name : '合并结果'
}

// Keep just one PDF.js session alive. Its input and callback both belong to
// the same entry, including when the user reorders files with identical names.
function showEntry(entry, navigation) {
  preview?.destroy()
  markActive(entry)
  const input = merging() ? entry.row.querySelector('input') : el('range')
  preview = createPreview(input, value => {
    input.value = value
    editRange(entry, value, false)
  }, merging() ? null : {
    pages: entry.history.at(-1)?.pages,
    navigation,
    move: (moving, gap, origin, focus) => {
      const plan = pageMovePlan(entry.total, moving, gap)
      if (plan && active === entry && !entry.error && el('split').hidden)
        editPages('move', { ...plan, origin, focus, count: moving.length })
    }
  })
  // PDF.js transfers the buffer to its worker; pdf-lib retains its original copy.
  preview.open(entry.file && !entry.history.length ? entry.file.arrayBuffer() : entry.source.save(), entry.total)
  preview.sync(entry.indices, Boolean(entry.error))
}

function editRange(entry, value, typed = true) {
  entry.range = value
  validateEntry(entry)
  updateSummary()
  if (active !== entry) showEntry(entry)
  else {
    if (typed) preview.resetAnchor()
    preview.sync(entry.indices, Boolean(entry.error))
  }
}

function renderEntries(focus = active, navigation) {
  const multi = merging()
  const switchingMode = el('form').hidden !== multi
  splitUI.reset()
  el('tasks').hidden = multi
  el('start').hidden = true
  el('edit').hidden = false
  document.querySelector('main').classList.add('editing')
  el('title').textContent = multi ? '合并 PDF' : '提取 PDF 页面'
  el('merge').hidden = !multi
  el('form').hidden = multi
  el(multi ? 'merge' : 'form').after(el('status'))
  el('name').textContent = multi ? entries.length + ' 份 PDF' : entries[0].name
  el('change').textContent = multi ? '重新选择' : '更换文件'
  el('files').replaceChildren()
  if (!multi) {
    el('mode').value = 'sequence'
    el('count').textContent = '共 ' + entries[0].total + ' 页'
    el('range').value = entries[0].range
  }
  entries.forEach((entry, index) => {
    if (multi) {
      const { row } = entry
      row.querySelector('.grip span').textContent = String(index + 1).padStart(2, '0')
      row.querySelector('.up').disabled = index === 0
      row.querySelector('.down').disabled = index === entries.length - 1
      row.querySelector('input').value = entry.range
      row.querySelector('input').setAttribute('aria-label', '第 ' + (index + 1) + ' 份 PDF 页码')
      el('files').append(row)
    }
    validateEntry(entry)
  })
  updateSummary()
  if (switchingMode || active !== focus || !entries.includes(active))
    showEntry(entries.includes(focus) ? focus : entries[0], navigation)
  if (!multi && !busy) el('range').focus()
}

function move(entry, target) {
  const index = entries.indexOf(entry)
  if (index < 0 || target < 0 || target >= entries.length || index === target) return
  entries.splice(index, 1)
  entries.splice(target, 0, entry)
  renderEntries()
}

function makeEntry(file, source) {
  const name = file ? file.name : 'PageCut-demo.pdf'
  const total = source.getPageCount()
  if (!total) throw Error()
  const row = el('fileRow').content.firstElementChild.cloneNode(true)
  const entry = { file, source, original: source, history: [], name, total, row, range: file ? fullRange(total) : '50-80' }
  row.querySelector('.filename').textContent = name
  row.querySelector('input').oninput = event => editRange(entry, event.target.value)
  row.querySelector('.view').onclick = () => {
    if (entry !== active) showEntry(entry)
    expandPreview(true)
    el('tools').scrollIntoView({ block: 'start' })
  }
  row.querySelector('.up').onclick = () => move(entry, entries.indexOf(entry) - 1)
  row.querySelector('.down').onclick = () => move(entry, entries.indexOf(entry) + 1)
  row.querySelector('.remove').onclick = () => {
    entries.splice(entries.indexOf(entry), 1)
    renderEntries()
  }
  row.querySelector('.grip').ondragstart = event => {
    dragging = entry
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-pagecut-order', String(entries.indexOf(entry)))
  }
  row.ondragover = event => {
    if (!dragging) return
    event.preventDefault()
    row.classList.toggle('target', dragging !== entry)
  }
  row.ondragleave = event => {
    if (!row.contains(event.relatedTarget)) row.classList.remove('target')
  }
  row.ondrop = event => {
    if (!dragging) return
    event.preventDefault()
    event.stopPropagation()
    row.classList.remove('target')
    move(dragging, entries.indexOf(entry))
    dragging = null
  }
  return entry
}

async function example() {
  const doc = await PDFLib.PDFDocument.create()
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica)
  const bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold)
  const ink = PDFLib.rgb(.09,.19,.22)
  const pale = PDFLib.rgb(.9,.93,.94)
  const colors = [[.05,.46,.39],[.2,.38,.67],[.63,.32,.22],[.31,.29,.52]]
  for (let i = 1; i <= 200; i++) {
    const page = doc.addPage()
    const section = Math.floor((i-1)/10)
    const accent = PDFLib.rgb(...colors[section % colors.length])
    const rect = (x,y,width,height,color) => page.drawRectangle({x,y,width,height,color})
    page.drawText('PageCut', {x:48,y:772,size:22,font:bold,color:ink})
    page.drawText('SAMPLE DOCUMENT', {x:426,y:774,size:12,font,color:accent})
    rect(48,735,499,2,pale)
    rect(48,654,48,7,accent)
    page.drawText('Page ' + i, {x:46,y:546,size:82,font:bold,color:ink})
    page.drawText('Section ' + String(section+1).padStart(2,'0') + '    /    20', {x:50,y:497,size:18,font,color:accent})
    // A ten-page position indicator makes adjacent thumbnails easy to identify.
    for (let j = 0; j < 10; j++) rect(49+j*50,210,42,40+j*21,j <= (i-1)%10 ? accent : pale)
    rect(48,91,499,2,pale)
    page.drawText('Your PDFs stay yours.', {x:48,y:55,size:13,font,color:ink})
    page.drawText(String(i).padStart(3,'0') + ' / 200', {x:490,y:55,size:13,font,color:accent})
  }
  return doc
}

// Read one document at a time. A bad file never discards successful imports or edits.
async function addFiles(files) {
  if (busy || !files.length) return
  lock(true)
  const failures = [], added = []
  try {
    for (const file of files) {
      statusMessage('正在读取 ' + (file?.name || '示例文件') + '…')
      try {
        const doc = file ? await PDFLib.PDFDocument.load(await file.arrayBuffer()) : await example()
        added.push(makeEntry(file, doc))
      } catch (err) {
        const reason = err instanceof PDFLib.EncryptedPDFError ? '文件已加密' : '无法读取，请检查 PDF 是否完整'
        failures.push((file?.name || '示例文件') + '（' + reason + '）')
      }
    }
    if (added.length) {
      // An untouched single-file extractor starts empty. When adding a second
      // document, include the whole first file unless the user specified pages.
      if (entries.length === 1 && !entries[0].range.trim())
        entries[0].range = fullRange(entries[0].total)
      if (!entries.length && files.length === 1 && added[0].file) added[0].range = ''
      entries.push(...added)
      renderEntries(added[0])
    } else statusMessage()
    const warning = failures.length ? '未添加：' + failures.join('、') : ''
    if (entries.length) el('issues').textContent = warning
    else statusMessage(warning, true)
  } finally {
    lock(false)
  }
  if (added.length && !merging()) el('range').focus()
}

let requestedTool
function choosePDF(tool) {
  if (busy) return
  requestedTool = tool
  el('file').multiple = !tool || tool === 'batchButton' || tool === 'merge'
  el('file').accept = !tool && !entries.length ? '.pdf,application/pdf,image/png,image/jpeg,image/webp' : '.pdf,application/pdf'
  el('file').click()
}
el('drop').onclick = el('add').onclick = () => choosePDF()
for (const button of document.querySelectorAll('[data-open]'))
  button.onclick = () => choosePDF(button.dataset.open)
el('file').oncancel = () => { requestedTool = null; el('file').multiple = true }
function openWorkspaceFiles(files) {
  if (!files.some(f => f.type.startsWith('image/'))) return addFiles(files)
  if (files.every(f => f.type.startsWith('image/'))) return pictures.add(files)
  statusMessage('请分别打开 PDF 和图片。图片可先转为 PDF 再合并。', true)
}
el('file').onchange = async event => {
  const files = Array.from(event.target.files)
  const tool = requestedTool
  requestedTool = null
  event.target.value = ''
  event.target.multiple = true
  if (!tool && !entries.length) return openWorkspaceFiles(files)
  await addFiles(files)
  if (!entries.length || !tool) return
  if (tool === 'merge') {
    if (!merging()) statusMessage('已打开一份 PDF，点击「添加 PDF」继续合并。')
  } else if (tool === 'organize') {
    expandPreview(true)
    statusMessage('拖动缩略图排序，或选中要旋转、删除的页面。')
    el('expand').focus()
  } else el(tool).click()
}
el('demo').onclick = event => {
  event.stopPropagation()
  addFiles([null])
}
el('change').onclick = () => {
  el('groupMove').checked = false
  splitUI.reset()
  preview?.destroy()
  preview = active = dragging = null
  entries.length = 0
  el('files').replaceChildren()
  el('title').textContent = '本地 PDF 工具箱'
  document.querySelector('main').classList.remove('editing')
  el('edit').hidden = true
  el('start').hidden = false
  el('start').after(el('status'))
  el('issues').textContent = el('name').textContent = el('range').value = ''
  el('mode').value = 'sequence'
  statusMessage()
}
window.ondragover = window.ondrop = event => event.preventDefault()
window.ondragend = () => {
  dragging = null
  for (const row of document.querySelectorAll('.target')) row.classList.remove('target')
}
for (const zone of [el('drop'), el('edit')]) {
  zone.ondragover = event => {
    if (!busy && event.dataTransfer.types.includes('Files')) zone.classList.add('over')
  }
  zone.ondragleave = event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('over')
  }
  zone.ondrop = event => {
    event.preventDefault()
    zone.classList.remove('over')
    const files = Array.from(event.dataTransfer.files)
    if (zone === el('drop')) openWorkspaceFiles(files)
    else addFiles(files)
  }
}
el('expand').onclick = () => expandPreview(el('preview').hidden)
el('range').oninput = () => editRange(entries[0], el('range').value)
el('quick').onclick = event => {
  const choice = event.target.dataset.choice
  if (!choice || !active) return
  if (active.error && ['invert','reverse'].includes(choice)) return statusMessage(active.error, true)
  const pages = quickPages(active.total, active.indices, choice)
  const input = merging() ? active.row.querySelector('input') : el('range')
  input.value = formatPages(pages)
  editRange(active, input.value)
  if (pages.length) preview.locate(pages[0])
}
el('sort').onclick = () => {
  const names = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
  entries.sort((a, b) => names.compare(a.name, b.name))
  renderEntries()
}
el('mode').onchange = () => {
  updateSummary()
  if (!active) showEntry(entries[0])
}

function saveBlob(blob, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

function download(bytes) {
  const suffix = entries[0].range.trim().replace(/\s/g,'').replace(/[,，]/g,'_')
  const name = merging() ? 'PageCut-合并.pdf' : entries[0].name.replace(/\.pdf$/i,'').slice(0,60) + '_' +
    (suffix.length < 40 ? suffix : 'selected') + '.pdf'
  saveBlob(new Blob([bytes], {type:'application/pdf'}), name)
}

async function generate(inspect) {
  if (busy) return
  const count = updateSummary()
  if (!count) return
  lock(true)
  statusMessage('正在生成 PDF…')
  try {
    const bytes = merging() ? await mergePDF(entries, el('mode').value)
      : await extract(entries[0].source, entries[0].indices)
    if (inspect) {
      preview?.destroy()
      markActive(null)
      expandPreview(true)
      preview = createPreview(null)
      preview.open(bytes, count)
      statusMessage()
      el('tools').scrollIntoView({ block: 'start' })
    } else {
      download(bytes)
      statusMessage('已生成 ' + count + ' 页 PDF，请查看浏览器下载记录。')
    }
  } catch {
    statusMessage('生成失败，请检查文件或缩小页码范围。', true)
  } finally { lock(false) }
}
el('form').onsubmit = event => {
  event.preventDefault()
  generate(false)
}
el('mergeSave').onclick = () => generate(false)
el('inspect').onclick = () => generate(true)
for (const id of ['help','license']) el(id).onclick = () => {
  el('tips').hidden = id !== 'help'
  el('terms').hidden = id !== 'license'
  el('info').showModal()
  el('info').scrollTop = 0
}
el('close').onclick = () => el('info').close()

// History stores page references and quarter-turns, never copies of whole PDF files.
async function editPages(action, move) {
  const entry = entries[0]
  if (busy || merging()) return
  const selected = new Set(entry.indices)
  if (action === 'delete' && selected.size === entry.total)
    return statusMessage('至少需要保留一页。', true)
  const history = entry.history.slice()
  const previous = history.at(-1)?.pages ?? entry.original.getPageIndices().map(index => ({ index, angle: 0 }))
  let range = entry.range
  let navigation
  if (action === 'undo') {
    const step = history.pop()
    range = step.range
    if (step.origin !== undefined) navigation = { index: step.origin }
  } else if (action === 'move') {
    // 先用移动前的位置取回原始页引用和已有旋转，再把选区映射到新页码。
    const pages = move.order.map(index => previous[index])
    history.push({pages, range, origin: move.origin})
    range = formatPages(move.order.flatMap((index, i) => selected.has(index) ? [i] : []))
    navigation = { index: move.start, focus: move.focus }
  } else {
    const pages = action === 'delete' ? previous.filter((_, i) => !selected.has(i))
      : previous.map((item, i) => selected.has(i) ? { index: item.index, angle: item.angle + action } : item)
    history.push({ pages, range })
    if (action === 'delete') range = ''
  }
  if (navigation) {
    // 重载预览时临时保留面板高度，避免长文档在拖放后跳回页面顶部。
    const grid = el('grid')
    navigation.height = el('preview').offsetHeight
    navigation.top = grid.getBoundingClientRect().top
    navigation.windowY = window.scrollY
    navigation.scroll = grid.scrollTop
  }
  lock(true)
  try {
    let source = entry.original
    if (history.length) {
      const plan = history.at(-1).pages
      source = await PDFLib.PDFDocument.create()
      const copies = await source.copyPages(entry.original, plan.map(item => item.index))
      copies.forEach((page, i) => {
        const angle = (page.getRotation().angle + plan[i].angle) % 360
        page.setRotation(PDFLib.degrees((angle + 360) % 360))
        source.addPage(page)
      })
    }
    Object.assign(entry, { source, total: source.getPageCount(), range, history })
    active = null
    renderEntries(entry, navigation)
    if (action === 'move') {
      const target = move.count === 1 ? String(move.start+1) : (move.start+1) + '–' + (move.start+move.count)
      statusMessage('已移至第 ' + target + ' 页。点击「下载整份 PDF」保存新页序。')
    } else if (history.length) statusMessage('已更新页面。点击「下载整份 PDF」保存全部 ' + entry.total + ' 页。')
  } catch { statusMessage('编辑失败，已保留上次结果。', true) }
  finally { lock(false) }
}
el('turnLeft').onclick = () => editPages(-90)
el('turnRight').onclick = () => editPages(90)
el('removePages').onclick = () => editPages('delete')
el('undoEdit').onclick = () => editPages('undo')
el('whole').onclick = async () => {
  const entry = entries[0]
  lock(true)
  try {
    saveBlob(new Blob([await entry.source.save()], { type: 'application/pdf' }), safeStem(entry.name.replace(/\.pdf$/i,'')) + '_已编辑.pdf')
  } catch { statusMessage('生成失败，请重试。', true) }
  finally { lock(false) }
}
