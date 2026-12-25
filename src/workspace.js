// The catalogue is built before ui.js wires the existing file and tool handlers.
// All text and icon paths here are bundled constants, never file names or PDF data.
const tools = [
  ['extractTab','提取页面','选取指定页面，另存为 PDF','jade',
    '<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M7 2h9a2 2 0 0 1 2 2v6M9 14h12m-4-4 4 4-4 4"/>'],
  ['merge','合并 PDF','合并多份文件，自由排列顺序','blue',
    '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><path d="M6.5 15v1a2 2 0 0 0 2 2H12m5.5-3v1a2 2 0 0 1-2 2H12m0-3v7"/>'],
  ['splitTab','拆分 PDF','按页数、范围或书签拆分','orange',
    '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 12M8 16 21 4"/>'],
  ['organize','整理页面','拖拽排序、旋转或删除页面','iris',
    '<rect x="3" y="3" width="7" height="8" rx="1.4"/><rect x="14" y="3" width="7" height="8" rx="1.4"/><path d="M3 17h18m-15-3-3 3 3 3m12-6 3 3-3 3"/>'],
  ['imageChoose','图片转 PDF','多图排版，生成一份 PDF','blue',
    '<rect x="2.5" y="2.5" width="16" height="16" rx="3"/><path d="m3 15 5-5 4 4 2-2 4 4M22 7v12a3 3 0 0 1-3 3H7"/><circle cx="13.5" cy="7.5" r="1.4"/>'],
  ['toImages','PDF 转图片','导出高清图片或拼接长图','jade',
    '<path d="M9 21H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l5 5v2M12 2v6h6"/><rect x="9" y="11" width="13" height="11" rx="2"/><path d="m10 20 4-5 3 4 2-2 3 3"/>'],
  ['toStamp','添加水印','添加文字或图片，实时预览','iris',
    '<path d="M12 2C10 5 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 14 5 12 2ZM8 15a4 4 0 0 0 4 4"/>'],
  ['batchButton','批量处理','多份文件统一处理，打包下载','orange',
    '<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>']
]

for (const [action, title, detail, color, icon] of tools) {
  const button = document.createElement('button')
  button.className = 'tool ' + color
  if (action === 'imageChoose') button.id = action
  else button.dataset.open = action
  button.innerHTML = '<span class="toolIcon"><svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg></span>' +
    '<span class="toolLabel"><strong>' + title + '</strong><small>' + detail + '</small></span>' +
    '<svg class="toolArrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11"/></svg>'
  document.getElementById('catalog').append(button)
}

for (const button of document.querySelectorAll('[data-layout]')) {
  button.onclick = () => {
    document.getElementById('catalog').classList.toggle('asList', button.dataset.layout === 'list')
    for (const view of document.querySelectorAll('[data-layout]'))
      view.setAttribute('aria-pressed', view === button)
  }
}

document.getElementById('keys').onclick = () => el('keyHelp').showModal()
document.getElementById('closeKeys').onclick = () => el('keyHelp').close()
document.getElementById('home').onclick = () => {
  if (busy) return
  if (!el('start').hidden) return el('choose').focus()
  el('leave').returnValue = 'stay'
  el('leave').showModal()
}
document.getElementById('leave').onclose = () => {
  if (el('leave').returnValue !== 'home' || busy) return
  el(el('pictures').hidden ? 'change' : 'leavePhotos').click()
  el('choose').focus()
}
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() !== 'o' || !(event.ctrlKey || event.metaKey)) return
  if (busy || el('start').hidden || document.querySelector('dialog[open]')) return
  event.preventDefault()
  choosePDF()
})
