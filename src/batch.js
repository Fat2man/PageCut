function batchPages(entry, rule, value) {
  switch (rule) {
    case 'last': return [entry.total - 1]
    case 'first': return [0]
    case 'current':
      if (entry.error) throw Error(entry.error)
      if (!entry.indices.length) throw Error('此文件未选页。')
      return entry.indices
    case 'range': return selection(value, entry.total)
    default: return quickPages(entry.total, [], rule)
  }
}

// Keep outputs private to this attempt until every part of the input succeeds.
// The stable sequence protects same-name documents and repeated chapter titles.
async function batchFile(entry, index, options, stopped) {
  const {source, total} = entry
  const stem = safeStem(options.prefix || entry.name.replace(/\.pdf$/i,''))
  const name = stem + '_' + String(index + 1).padStart(3, '0')
  const files = new Map()
  const add = (suffix, bytes) => files.set(name + suffix, bytes)
  let detail = ''
  if (options.action === 'split') {
    const parts = splitPlan(total,'fixed',options.size)
    for (const [i,part] of parts.entries()) {
      if (stopped()) throw Error('已停止')
      add('_' + String(i+1).padStart(3,'0') + '.pdf', await extract(source,part.indices))
      await new Promise(resolve => setTimeout(resolve,0))
    }
  } else if (options.action === 'rename' || options.action === 'compress') {
    // Preserve the input bytes on rename and never replace them with a larger file.
    const bytes = entry.file && !entry.history.length
      ? new Uint8Array(await entry.file.arrayBuffer()) : await source.save()
    let result = bytes
    if (options.action === 'compress') {
      const compact = await source.save({useObjectStreams:true})
      if (compact.length < bytes.length) result = compact
      detail = result === bytes ? '保留原大小' : '减少 ' + Math.round((1-result.length/bytes.length)*100) + '%'
    }
    add('.pdf',result)
  } else {
    const pages = batchPages(entry,options.rule,options.range)
    if (!pages.length) throw Error('没有符合条件的页面。')
    if (options.action === 'extract') add('.pdf',await extract(source,pages))
    if (options.action === 'watermark') {
      if (!options.text) throw Error('请输入水印文字。')
      add('.pdf',await stampedPDF(source,pages,{
        text:options.text, font:'sans-serif', size:28, color:'#344a58', opacity:20, layout:'tile', angle:-30
      }))
    }
    if (options.action === 'images') {
      renderer ??= loadRenderer()
      const load = await renderer
      const session = load(await source.save())
      try {
        const doc = await session.promise
        if (doc.numPages !== total) throw Error('渲染页数不一致。')
        await exportImages(doc,pages,{
          format:options.format,scale:2,quality:.9,
          progress() { if (stopped()) throw Error('已停止') }
        }, async (suffix, blob) => add('_'+suffix,new Uint8Array(await blob.arrayBuffer())))
      } finally { await session.destroy() }
    }
  }
  return { files, detail }
}

const batchUI = (() => {
  const dialog = el('batch'), action = el('batchAction'), rule = el('batchRule')
  let jobs = [], cancelled = false
  const hints = {
    extract:'每份文件各生成一份 PDF。统一页码越界时只跳过该文件。',
    split:'每份文件从第一页起按固定页数拆分，末份保留剩余页。',
    watermark:'保留全部页面，指定页添加 20% 不透明度、倾斜 30° 的平铺文字水印。',
    images:'按所选范围逐页导出，分辨率 144 DPI。',
    compress:'尝试压缩 PDF 对象流，不降低图片分辨率。若体积未减小则保留输入文件。',
    rename:'按列表顺序添加三位序号，填写统一前缀可替换原文件名。'
  }
  function configure() {
    const type = action.value
    el('batchScope').hidden = !['extract','watermark','images'].includes(type)
    el('batchRangeLabel').hidden = el('batchScope').hidden || rule.value !== 'range'
    el('batchSizeLabel').hidden = type !== 'split'
    el('batchTextLabel').hidden = type !== 'watermark'
    el('batchFormatLabel').hidden = type !== 'images'
    el('batchHint').textContent = hints[type] + (el('issues').textContent ? ' ' + el('issues').textContent : '')
  }

  function reset() {
    jobs = entries.map(entry => {
      const row = document.createElement('li')
      const label = document.createElement('span'), status = document.createElement('span')
      label.textContent = entry.name
      status.textContent = '等待处理'
      row.append(label,status)
      return { entry, row, status }
    })
    el('batchList').replaceChildren(...jobs.map(job => job.row))
    el('batchProgress').max = jobs.length
    el('batchProgress').value = 0
    el('retryBatch').hidden = true
    el('batchSave').disabled = el('batchReport').disabled = true
    feedback('batchStatus','共 ' + jobs.length + ' 份文件')
  }

  function report() {
    const summary = jobs.map(({ entry, status, action, files }) => ({
      文件:entry.name, 任务:action, 结果:status.textContent, 输出:files ? [...files.keys()] : []
    }))
    saveBlob(new Blob([JSON.stringify(summary,null,2)], {type:'application/json'}),'PageCut-批量处理报告.json')
  }

  function setRunning(running) {
    lock(running)
    el('batchFields').inert = running
    for (const id of ['runBatch','retryBatch','batchReport','batchSave','closeBatch']) el(id).disabled = running
    el('stopBatch').hidden = !running
  }

  async function run(retry) {
    if (busy) return
    if (!retry) reset()
    cancelled = false
    const options = {
      action: action.value, rule: rule.value, range:el('batchRange').value, size:el('batchSize').value,
      prefix:el('batchPrefix').value.trim(), text:el('batchText').value.trim(), format:el('batchFormat').value
    }
    setRunning(true)
    try {
      for (const [i,job] of jobs.entries()) {
        if (cancelled) break
        if (retry && !job.failed) continue
        job.action = action.selectedOptions[0].textContent
        job.status.textContent = '处理中…'
        job.row.classList.remove('failed')
        feedback('batchStatus','正在处理 ' + (i+1) + ' / ' + jobs.length)
        await new Promise(resolve => setTimeout(resolve,0))
        try {
          if (cancelled) throw Error('已停止')
          const result = await batchFile(job.entry,i,options,() => cancelled)
          job.files = result.files
          job.failed = false
          job.status.textContent = '完成 · ' + (result.detail || job.files.size + ' 份')
        } catch (error) {
          job.failed = true
          job.row.classList.add('failed')
          job.status.textContent = error.message
        }
        el('batchProgress').value = jobs.filter(item => item.files || item.failed).length
      }
    } finally {
      setRunning(false)
      const success = jobs.filter(job => job.files).length
      const failed = jobs.filter(job => job.failed).length
      el('retryBatch').hidden = !failed
      el('batchSave').disabled = !success
      feedback('batchStatus',(cancelled ? '已停止。' : '') + '成功 ' + success + ' 份，失败 ' + failed + ' 份，未处理 ' + (jobs.length-success-failed) + ' 份。', Boolean(failed))
    }
  }

  el('batchButton').onclick = () => {
    configure()
    reset()
    dialog.showModal()
  }
  action.onchange = () => {
    rule.value = action.value === 'extract' ? 'last' : 'all'
    configure()
    reset()
  }
  rule.onchange = configure
  el('batchFields').oninput = () => {
    if (!el('batchReport').disabled) feedback('batchStatus','参数已修改。下载仍使用上次结果，点击开始处理可全部重新生成。')
  }
  el('closeBatch').onclick = () => dialog.close()
  dialog.oncancel = e => { if (busy) e.preventDefault() }
  dialog.onclose = () => { jobs = []; el('batchList').replaceChildren() }
  el('runBatch').onclick = () => run(false)
  el('retryBatch').onclick = () => run(true)
  el('stopBatch').onclick = () => { cancelled = true }
  el('batchReport').onclick = report
  el('batchSave').onclick = () => {
    try {
      const data = Object.create(null)
      for (const {files} of jobs) if (files)
        for (const [name,bytes] of files) data[name] = bytes
      saveBlob(new Blob([fflate.zipSync(data,{level:0})],{type:'application/zip'}),'PageCut-批量处理.zip')
    } catch { feedback('batchStatus','打包失败，请尝试减少文件数量。',true) }
  }
})()
