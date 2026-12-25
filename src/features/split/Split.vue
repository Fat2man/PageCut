<script setup lang="ts">
import { computed, ref, reactive, shallowRef, watch } from 'vue'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { vModal } from '@/app/modal'
import { chapterStarts, type Chapter, type Part, type SplitMode } from '@/core/pdf/split'
import { formatPages } from '@/core/pdf/selection'
import { message } from '@/core/task/manager'
import { tools } from '@/services/tools'
import { Archive } from '@/services/archive'
import { saveBlob, pdfBlob } from '@/services/download'
import { partName, safeStem } from '@/services/naming'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import { useEditor } from '@/stores/editor'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore(),
  editor = useEditor()

const { ready: previewReady } = usePreviewDocument()
const fields = {
  each: ['', '每页生成一份 PDF。'],
  fixed: ['每份页数', '从第一页起按固定页数拆分，剩余页面单独成一份。'],
  equal: ['拆成几份', '尽量均分所有页面，余页依次分给前几份。'],
  custom: ['页码区间', '分号分文件，逗号合并同一份中的页码。例如 1-3;4,6。未指定的页面不导出。'],
  cuts: ['在哪些页后切分', '输入页码并用逗号分隔，或点击下方缩略图设置切分点。末页自动结束。'],
  bookmarks: ['', '按一级书签的起始页拆分。同页书签合并，首个书签之前的页面单独保留。']
}
const mode = computed({
  get: () => editor.splitMode,
  set: (value: SplitMode) => {
    editor.splitMode = value
  }
})
const total = computed(() => docs.active.total)
const prefix = ref(safeStem(docs.active.name.replace(/\.pdf$/i, '')))
const naming = ref('serial')
const args = reactive<Record<SplitMode, string | number>>({
  each: '',
  bookmarks: '',
  fixed: Math.min(5, total.value),
  equal: Math.min(2, total.value),
  custom: total.value > 1 ? '1;2-' + total.value : '1',
  cuts: ''
})
const chapters = shallowRef<Chapter[]>()
const selected = ref(0),
  limit = ref(100)
const list = ref<HTMLOListElement>()
const plan = computed<{ parts: Part[]; error: string; caption: string }>(() => {
  if (!editor.splitting) return { parts: [], error: '', caption: '' }
  const arg = String(args[mode.value])
  if (mode.value === 'cuts' && !arg.trim() && total.value > 1)
    return { parts: [], error: '', caption: '请设置至少一个切分点' }
  if (mode.value === 'bookmarks' && !chapters.value) return { parts: [], error: '', caption: '正在读取书签…' }
  try {
    const parts = tools.split.execute(total.value, mode.value, arg, chapters.value)
    return { parts, error: '', caption: '将生成 ' + parts.length + ' 份 PDF' }
  } catch (e) {
    return { parts: [], error: message(e), caption: '' }
  }
})
watch(mode, (value) => {
  if (value === 'bookmarks') naming.value = 'title'
  else if (naming.value === 'title') naming.value = 'serial'
})
watch(
  [mode, () => editor.splitting, () => docs.active, previewReady],
  async ([key, split, entry, ready], _, cleanup) => {
    chapters.value = undefined
    if (key !== 'bookmarks' || !split || !ready || !entry) return
    let stale = false
    cleanup(() => {
      stale = true
    })
    try {
      const results = await chapterStarts(await ready)
      if (!stale) chapters.value = results
    } catch {
      if (!stale) chapters.value = []
    }
  },
  { immediate: true }
)
function show(i: number, jump = false) {
  selected.value = i
  const parts = plan.value.parts
  const indices = parts[i]?.indices ?? []
  editor.marks = mode.value === 'cuts' ? parts.slice(0, -1).map((p) => p.indices.at(-1)!) : indices
  if (jump) editor.expanded = true
  if ((jump || mode.value !== 'cuts') && indices.length) editor.locate(indices[0])
}
watch(
  plan,
  () => {
    if (!editor.splitting) return
    ui.notify()
    limit.value = 100
    if (list.value) list.value.scrollTop = 0
    show(0)
  },
  { immediate: true }
)
watch(
  () => editor.cutRequest,
  (request) => {
    if (!request || !editor.splitting || mode.value !== 'cuts') return
    const { page } = request
    if (page === total.value) return ui.notify('末页自动结束，无需切分。')
    if (plan.value.error) return
    const cuts = new Set(plan.value.parts.slice(0, -1).map((p) => p.indices.at(-1)! + 1))
    if (!cuts.delete(page)) cuts.add(page)
    args.cuts = [...cuts].sort((a, b) => a - b).join(', ')
  }
)
function loadMore() {
  const el = list.value!
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 60) limit.value += 100
}
function name(i: number) {
  return partName(prefix.value, plan.value.parts[i], i, naming.value)
}
async function save(index?: number) {
  const parts = plan.value.parts,
    source = docs.active.source
  if (!parts.length || tasks.busy) return
  try {
    if (index !== undefined) {
      const bytes = await tasks.run('part', () => tools.extract.execute(source, parts[index].indices))
      saveBlob(pdfBlob(bytes), name(index))
      ui.notify('已生成第 ' + (index + 1) + ' 份 PDF。')
      return
    }
    const zip = await tasks.run('pack', async (ctx) => {
      const archive = new Archive()
      try {
        for (const [i, part] of parts.entries()) {
          ctx.progress(i, parts.length)
          await ctx.yield()
          const bytes = await tools.extract.execute(source, part.indices)
          ctx.checkpoint()
          archive.add(name(i), bytes)
        }
        ctx.progress(parts.length, parts.length)
        return archive.finish()
      } catch (e) {
        archive.cancel()
        throw e
      }
    })
    saveBlob(zip, safeStem(prefix.value) + '_拆分.zip')
    ui.notify('已打包 ' + parts.length + ' 份 PDF，请查看浏览器下载记录。')
  } catch {
    if (tasks.state.phase === 'cancelled') ui.notify('已取消打包，拆分设置已保留。')
    else ui.notify('拆分失败，请尝试减少文件数量或单独下载。', true)
  }
}
</script>

<template>
  <div id="split">
    <div id="splitFields">
      <label>
        拆分方式
        <select id="splitMode" v-model="mode">
          <option value="each">逐页拆分</option>
          <option value="fixed">固定页数</option>
          <option value="equal">平均拆分</option>
          <option value="custom">自定义区间</option>
          <option value="cuts">指定切分位置</option>
          <option value="bookmarks">按一级书签</option>
        </select>
      </label>
      <label id="argField" :hidden="!fields[mode][0]">
        <span id="argLabel">{{ fields[mode][0] }}</span>
        <input
          id="splitArg"
          v-model="args[mode]"
          :type="mode === 'fixed' || mode === 'equal' ? 'number' : 'text'"
          min="1"
          :placeholder="mode === 'cuts' ? '例如 3, 6' : ''"
          autocomplete="off"
          aria-describedby="splitHint"
        />
      </label>
      <label>
        文件名前缀
        <input id="prefix" v-model="prefix" maxlength="48" autocomplete="off" placeholder="PageCut" />
      </label>
      <label>
        命名规则
        <select id="naming" v-model="naming">
          <option value="serial">前缀 + 序号</option>
          <option value="pages">附加页码</option>
          <option value="title" :disabled="mode !== 'bookmarks'">附加书签名</option>
        </select>
      </label>
    </div>
    <small id="splitHint">{{ fields[mode][1] }}</small>
    <div class="row" id="splitSummary">
      <div>
        <strong id="outputCount" role="status">{{ plan.caption }}</strong>
        <div id="splitError" role="alert">{{ plan.error }}</div>
        <small id="partHint" :hidden="!plan.parts.length">点击文件名核对原页，也可单独下载。</small>
      </div>
      <button id="splitSave" @click="save()" :disabled="!plan.parts.length" class="main">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
        打包下载 ZIP
      </button>
    </div>
    <ol id="parts" ref="list" @scroll="loadMore" aria-label="拆分文件清单">
      <li v-for="(part, i) in plan.parts.slice(0, limit)" :key="i">
        <button :aria-current="i === selected" @click="show(i, true)">
          <span>{{ name(i) }}</span>
          <span>第 {{ formatPages(part.indices) }} 页</span>
          <span>{{ part.indices.length }} 页</span>
        </button>
        <button :aria-label="'下载第 ' + (i + 1) + ' 份 PDF'" @click="save(i)">下载</button>
      </li>
    </ol>
    <Teleport to="body">
      <dialog
        v-if="tasks.busy && tasks.state.name === 'pack'"
        v-modal
        id="packing"
        aria-labelledby="packText"
        @cancel.prevent="tasks.cancel()"
      >
        <strong id="packText" role="status">
          正在打包 {{ tasks.state.completed }} / {{ tasks.state.total }}
        </strong>
        <progress id="packProgress" :max="tasks.state.total" :value="tasks.state.completed"></progress>
        <button id="cancelPack" @click="tasks.cancel()">取消打包</button>
      </dialog>
    </Teleport>
  </div>
</template>
