const splitUI = (() => {
  const mode = el('splitMode'), arg = el('splitArg'), list = el('parts')
  const fields = {
    each: ['', '每页生成一份 PDF。'],
    fixed: ['每份页数', '从第一页起按固定页数拆分，剩余页面单独成一份。'],
    equal: ['拆成几份', '尽量均分所有页面，余页依次分给前几份。'],
    custom: ['页码区间', '分号分文件，逗号合并同一份中的页码。例如 1-3;4,6。未指定的页面不导出。'],
    cuts: ['在哪些页后切分', '输入页码并用逗号分隔，或点击下方缩略图设置切分点。末页自动结束。'],
    bookmarks: ['', '按一级书签的起始页拆分。同页书签合并，首个书签之前的页面单独保留。']
  }
  let values, parts = [], chapters, loading, selected = 0

  function reset() {
    values = chapters = loading = null
    parts = []
    list.replaceChildren()
    el('split').hidden = true
    el('extractTab').setAttribute('aria-pressed', true)
    el('splitTab').setAttribute('aria-pressed', false)
    el('grid').classList.remove('splitting', 'cutting')
  }

  function switchTask(split) {
    if (busy || merging() || split === !el('split').hidden) return
    const entry = entries[0]
    el('extractTab').setAttribute('aria-pressed', !split)
    el('splitTab').setAttribute('aria-pressed', split)
    el('title').textContent = split ? '拆分 PDF' : '提取 PDF 页面'
    el('split').hidden = !split
    el('form').hidden = split
    el('grid').classList.toggle('splitting', split)
    preview.resetAnchor()
    statusMessage()
    if (!split) {
      el('grid').classList.remove('cutting')
      preview.setSplit(null)
      preview.sync(entry.indices, Boolean(entry.error))
      preview.locate(entry.indices[0] ?? 0)
      updateSummary()
      return
    }
    if (!values) {
      const n = entry.total
      values = { fixed: Math.min(5, n), equal: Math.min(2, n), custom: n > 1 ? '1;2-' + n : '1', cuts: '' }
      mode.value = 'each'
      el('prefix').value = safeStem(entry.name.replace(/\.pdf$/i, ''))
      el('naming').value = 'serial'
    }
    configure()
  }

  function configure() {
    const key = mode.value
    const [label, hint] = fields[key]
    el('argLabel').textContent = label
    el('argField').hidden = !label
    el('splitHint').textContent = hint
    arg.type = key === 'fixed' || key === 'equal' ? 'number' : 'text'
    arg.min = 1
    arg.value = values[key] ?? ''
    arg.placeholder = key === 'cuts' ? '例如 3, 6' : ''
    el('naming').querySelector('[value=title]').disabled = key !== 'bookmarks'
    if (key === 'bookmarks') el('naming').value = 'title'
    else if (el('naming').value === 'title') el('naming').value = 'serial'
    el('grid').classList.toggle('cutting', key === 'cuts')
    preview.setSplit(key === 'cuts'
      ? { cut: toggleCut, hint: '点击页面在其后切分，再次点击取消。点击放大镜查看大图。' }
      : { hint: '高亮显示当前文件包含的原页。点击页面放大。' })
    if (key === 'bookmarks' && !chapters && !loading) loadChapters()
    refresh()
    if (key !== 'cuts') preview.locate(parts[0]?.indices[0] ?? 0)
  }

  async function loadChapters() {
    const session = preview
    loading = true
    try {
      const result = await session.chapters()
      if (session === preview) chapters = result
    } catch {
      if (session === preview) chapters = []
    } finally {
      // A slow outline must not replace another document's split plan.
      if (session === preview) {
        loading = false
        if (!el('split').hidden && mode.value === 'bookmarks') refresh()
      }
    }
  }

  function toggleCut(page) {
    if (page === entries[0].total) {
      statusMessage('末页自动结束，无需切分。')
      return
    }
    if (arg.value.trim() && !parts.length) return arg.focus()
    const points = new Set(parts.slice(0, -1).map(part => part.indices.at(-1) + 1))
    if (!points.delete(page)) points.add(page)
    arg.value = [...points].sort((a,b) => a - b).join(', ')
    values.cuts = arg.value
    refresh()
  }

  function highlight(index, jump) {
    list.children[selected]?.firstElementChild.removeAttribute('aria-current')
    selected = index
    list.children[selected]?.firstElementChild.setAttribute('aria-current', true)
    const indices = parts[index]?.indices || []
    const marks = mode.value === 'cuts' ? parts.slice(0, -1).map(part => part.indices.at(-1)) : indices
    preview.sync(marks, false)
    if (jump && indices.length) {
      expandPreview(true)
      preview.locate(indices[0])
      el('tools').scrollIntoView({ block: 'start' })
    }
  }

  function refresh() {
    statusMessage()
    parts = []
    el('splitError').textContent = ''
    try {
      if (mode.value === 'cuts' && !arg.value.trim() && entries[0].total > 1)
        el('outputCount').textContent = '请设置至少一个切分点'
      else if (mode.value === 'bookmarks' && loading) el('outputCount').textContent = '正在读取书签…'
      else {
        parts = splitPlan(entries[0].total, mode.value, arg.value, chapters)
        el('outputCount').textContent = '将生成 ' + parts.length + ' 份 PDF'
      }
    } catch (error) {
      el('outputCount').textContent = ''
      el('splitError').textContent = error.message
    }
    el('partHint').hidden = !parts.length
    el('splitSave').disabled = !parts.length
    list.replaceChildren()
    list.scrollTop = 0
    // Keep the initial DOM small for long scanned books. The ZIP always uses all parts.
    appendRows()
    highlight(0, false)
  }

  function filename(index) {
    return partName(el('prefix').value, parts[index], index, el('naming').value)
  }

  function appendRows() {
    const end = Math.min(parts.length, list.childElementCount + 100)
    for (let i = list.childElementCount; i < end; i++) {
      const row = document.createElement('li')
      const view = document.createElement('button')
      const save = document.createElement('button')
      const pages = parts[i].indices
      for (const value of [filename(i), '第 ' + formatPages(pages) + ' 页', pages.length + ' 页']) {
        const label = document.createElement('span')
        label.textContent = value
        view.append(label)
      }
      view.onclick = () => highlight(i, true)
      save.textContent = '下载'
      save.setAttribute('aria-label', '下载第 ' + (i + 1) + ' 份 PDF')
      save.onclick = () => exportParts(i)
      row.append(view, save)
      list.append(row)
    }
  }

  list.onscroll = () => {
    if (list.scrollTop + list.clientHeight >= list.scrollHeight - 60) appendRows()
  }
  function rename() {
    Array.from(list.children).forEach((row, index) => {
      row.querySelector('span').textContent = filename(index)
    })
  }

  async function exportParts(single) {
    if (busy || !parts.length) return
    const source = entries[0].source
    const dialog = el('packing')
    let cancelled = false
    lock(true)
    statusMessage('正在生成 PDF…')
    try {
      if (single !== undefined) {
        const bytes = await extract(source, parts[single].indices)
        saveBlob(new Blob([bytes], { type: 'application/pdf' }), filename(single))
        statusMessage('已生成第 ' + (single + 1) + ' 份 PDF。')
        return
      }
      el('cancelPack').onclick = dialog.oncancel = event => {
        event.preventDefault()
        cancelled = true
        el('packText').textContent = '正在取消…'
      }
      el('packProgress').max = parts.length
      el('packProgress').value = 0
      dialog.showModal()
      // PDF streams are already compressed. Add each finished file directly
      // to the archive without retaining a second array of all exported PDFs.
      const chunks = []
      const zip = new fflate.Zip((error, chunk) => {
        if (error) throw error
        chunks.push(chunk)
      })
      for (const [i, part] of parts.entries()) {
        el('packText').textContent = '正在打包 ' + (i + 1) + ' / ' + parts.length
        await new Promise(resolve => setTimeout(resolve, 0))
        if (cancelled) break
        const bytes = await extract(source, part.indices)
        if (cancelled) break
        const file = new fflate.ZipPassThrough(filename(i))
        zip.add(file)
        file.push(bytes, true)
        el('packProgress').value = i + 1
      }
      if (cancelled) {
        zip.terminate()
        statusMessage('已取消打包，拆分设置已保留。')
        return
      }
      zip.end()
      saveBlob(new Blob(chunks, { type: 'application/zip' }), safeStem(el('prefix').value) + '_拆分.zip')
      statusMessage('已打包 ' + parts.length + ' 份 PDF，请查看浏览器下载记录。')
    } catch {
      statusMessage('拆分失败，请尝试减少文件数量或单独下载。', true)
    } finally {
      dialog.close()
      lock(false)
    }
  }

  el('extractTab').onclick = () => switchTask(false)
  el('splitTab').onclick = () => switchTask(true)
  mode.onchange = configure
  arg.oninput = () => {
    values[mode.value] = arg.value
    refresh()
  }
  el('prefix').oninput = el('naming').onchange = rename
  el('splitSave').onclick = () => exportParts()
  return { reset }
})()
