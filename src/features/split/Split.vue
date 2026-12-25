<script setup lang="ts">
import { t } from '@/locales'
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
const fields = computed(() => ({
  each: ['', t('splitEachHint')],
  fixed: [t('partSize'), t('splitSizeHint')],
  equal: [t('partNumber'), t('splitEqualHint')],
  custom: [t('partRanges'), t('splitRangeHint')],
  cuts: [t('cutAfter'), t('cutsHelp')],
  bookmarks: ['', t('bookmarksHint')]
}))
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
    return { parts: [], error: '', caption: t('needCut') }
  if (mode.value === 'bookmarks' && !chapters.value)
    return { parts: [], error: '', caption: t('readingBookmarks') }
  try {
    const parts = tools.split.execute(total.value, mode.value, arg, chapters.value)
    return {
      parts,
      error: '',
      caption: parts.length === 1 ? t('outputOne') : t('outputCount', { count: parts.length })
    }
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
  [mode, () => editor.splitting, () => args[mode.value], total, chapters],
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
    if (page === total.value) return ui.notify(t('lastCut'))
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
      ui.notify(t('partReady', { index: index + 1 }))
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
    saveBlob(zip, safeStem(prefix.value) + t('splitZip'))
    ui.notify(parts.length === 1 ? t('packedOne') : t('packed', { count: parts.length }))
  } catch {
    if (tasks.state.phase === 'cancelled') ui.notify(t('cancelled'))
    else ui.notify(t('splitFail'), true)
  }
}
</script>

<template>
  <div id="split">
    <div id="splitFields">
      <label>
        {{ t('splitMode') }}
        <select id="splitMode" v-model="mode">
          <option value="each">{{ t('each') }}</option>
          <option value="fixed">{{ t('fixed') }}</option>
          <option value="equal">{{ t('equal') }}</option>
          <option value="custom">{{ t('custom') }}</option>
          <option value="cuts">{{ t('cuts') }}</option>
          <option value="bookmarks">{{ t('bookmarks') }}</option>
        </select>
      </label>
      <label id="argField" :hidden="!fields[mode][0]">
        <span id="argLabel">{{ fields[mode][0] }}</span>
        <input
          id="splitArg"
          v-model="args[mode]"
          :type="mode === 'fixed' || mode === 'equal' ? 'number' : 'text'"
          min="1"
          :placeholder="mode === 'cuts' ? t('cutsExample') : ''"
          autocomplete="off"
          aria-describedby="splitHint"
        />
      </label>
      <label>
        {{ t('prefix') }}
        <input id="prefix" v-model="prefix" maxlength="48" autocomplete="off" placeholder="PageCut" />
      </label>
      <label>
        {{ t('naming') }}
        <select id="naming" v-model="naming">
          <option value="serial">{{ t('serial') }}</option>
          <option value="pages">{{ t('appendRange') }}</option>
          <option value="title" :disabled="mode !== 'bookmarks'">{{ t('appendTitle') }}</option>
        </select>
      </label>
    </div>
    <small id="splitHint">{{ fields[mode][1] }}</small>
    <div class="row" id="splitSummary">
      <div>
        <strong id="outputCount" role="status">{{ plan.caption }}</strong>
        <div id="splitError" role="alert">{{ plan.error }}</div>
        <small id="partHint" :hidden="!plan.parts.length">{{ t('partListHint') }}</small>
      </div>
      <button id="splitSave" @click="save()" :disabled="!plan.parts.length" class="main">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
        {{ t('zipAll') }}
      </button>
    </div>
    <ol id="parts" ref="list" @scroll="loadMore" :aria-label="t('parts')">
      <li v-for="(part, i) in plan.parts.slice(0, limit)" :key="i">
        <button :aria-current="i === selected" @click="show(i, true)">
          <span>{{ name(i) }}</span>
          <span>
            {{
              part.indices.length === 1
                ? t('pageNo', { page: part.indices[0] + 1 })
                : t('partPages', { pages: formatPages(part.indices) })
            }}
          </span>
          <span>
            {{ part.indices.length === 1 ? t('onePage') : t('pageCount', { count: part.indices.length }) }}
          </span>
        </button>
        <button :aria-label="t('downloadPart', { index: i + 1 })" @click="save(i)">
          {{ t('download') }}
        </button>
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
          {{ t('packing', { done: tasks.state.completed, total: tasks.state.total }) }}
        </strong>
        <progress id="packProgress" :max="tasks.state.total" :value="tasks.state.completed"></progress>
        <button id="cancelPack" @click="tasks.cancel()">{{ t('cancelZip') }}</button>
      </dialog>
    </Teleport>
  </div>
</template>
