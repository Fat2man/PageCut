<script setup lang="ts">
import { t } from '@/locales'
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { documentBytes } from '@/core/pdf/document'
import { pageMovePlan } from '@/core/pdf/history'
import { togglePage, formatPages } from '@/core/pdf/selection'
import { openSession } from '@/core/renderer/session'
import { bindPageOrder } from './drag'
import { thumbnails } from './thumbnails'
import { useVirtualGrid } from './useVirtualGrid'
import ZoomBar from './ZoomBar.vue'
import { usePreviewZoom } from './usePreviewZoom'
import PageThumbnail from './PageThumbnail.vue'
import { useDocuments } from '@/stores/documents'
import { useTaskStore } from '@/stores/task'
import { useEditor } from '@/stores/editor'

const { ready: previewReady } = usePreviewDocument()
const docs = useDocuments(),
  tasks = useTaskStore(),
  editor = useEditor()

const grid = ref<HTMLElement>(),
  viewer = ref<HTMLDialogElement>(),
  large = ref<HTMLElement>()
const current = ref(0),
  number = ref(1),
  loaded = ref(false),
  failed = ref(false)
const minHeight = ref(0),
  generation = ref(0)
const total = computed(() => docs.inspection?.total ?? docs.active.total)
const invalid = computed(() => !editor.splitting && !!docs.active.error)
const selected = computed(() => new Set(editor.splitting ? editor.marks : docs.active.indices))
const order = computed(() => docs.active.history.at(-1)?.pages)
const previewName = computed(() =>
  docs.inspection ? t('mergedResult') : docs.merging ? docs.active.name : ''
)
const hint = computed(() => {
  if (failed.value) return docs.inspection ? t('mergeFallback') : t('fallback')
  if (!loaded.value) return t('previewLoading')
  if (docs.inspection) return t('readOnly')
  if (editor.splitting) return editor.splitMode === 'cuts' ? t('cutHint') : t('partHint')
  if (invalid.value) return t('fixRange')
  return t('previewIntro') + (docs.merging || total.value === 1 ? '' : t('dragHint'))
})
let drawing: ReturnType<typeof thumbnails> | undefined
let sorting: ReturnType<typeof bindPageOrder> | undefined
let click: { index: number; range: string; anchor: number | null } | undefined

const { visible, row, scroll, locate, reflow, restore, clear } = useVirtualGrid(grid, total, number)
const { size, magnification, wheel, reset, x, y, startPan, movePan, endPan } = usePreviewZoom(large, reflow)
function quick(e: MouseEvent) {
  const choice = (e.target as HTMLElement).dataset.choice
  if (!choice) return
  editor.anchor = null
  docs.quick(choice)
  if (docs.active.indices.length) locate(docs.active.indices[0])
}
function closeViewer() {
  reset()
  if (large.value) drawing?.release(large.value)
}
function zoom(index: number) {
  if (index < 0 || index >= total.value || !drawing) return
  reset()
  current.value = index
  if (!viewer.value!.open) viewer.value!.showModal()
  drawing.release(large.value!)
  drawing.paint(large.value!, index, 1600)
}
function toggle(index: number, shift = false) {
  if (invalid.value) return
  docs.select(docs.active, formatPages(togglePage(selected.value, index, shift ? editor.anchor : null)))
  editor.anchor = index
}
function select(index: number, event: MouseEvent) {
  if (docs.inspection) return zoom(index)
  if (editor.splitting) {
    if (editor.splitMode === 'cuts') editor.cutRequest = { page: index + 1 }
    else zoom(index)
    return
  }
  if (event.detail === 2 && click?.index === index) {
    docs.select(docs.active, click.range)
    editor.anchor = click.anchor
    return zoom(index)
  }
  click = { index, range: docs.active.range, anchor: editor.anchor }
  toggle(index, event.shiftKey)
}

function move(moving: number[], gap: number, origin: number, focus: boolean) {
  const plan = pageMovePlan(total.value, moving, gap)
  if (!plan || tasks.busy || invalid.value || editor.splitting) return
  const root = grid.value!
  editor.navigation = {
    index: plan.start,
    focus,
    top: root.getBoundingClientRect().top,
    height: root.offsetHeight,
    scroll: root.scrollTop,
    windowY: window.scrollY
  }
  docs.edit({ ...plan, origin, focus, count: moving.length })
}
function updateSort() {
  sorting?.update(!editor.splitting && !invalid.value, selected.value)
}
watch([selected, invalid, () => editor.splitting], updateSort, { flush: 'post' })
watch(
  () => editor.locator,
  (request) => {
    if (request) locate(request.page)
  },
  { flush: 'post' }
)

// 切换文档、重排或预览合并结果时销毁上一会话。异步返回只能渲染自己的那一代缩略图。
watch(
  [() => docs.active, () => docs.inspection, () => docs.merging],
  async ([entry, inspection, multi], _, cleanup) => {
    if (!entry) return
    let disposed = false
    let session: Awaited<ReturnType<typeof openSession>> | undefined
    const nav = editor.navigation
    editor.navigation = null
    minHeight.value = nav?.height ?? 0
    editor.anchor = null
    loaded.value = failed.value = false
    click = undefined
    generation.value++
    clear()
    cleanup(() => {
      disposed = true
      sorting?.destroy()
      drawing?.destroy()
      sorting = drawing = undefined
      session?.destroy().catch(() => {})
    })
    const ready = (async () => {
      const data = inspection ? inspection.data.slice() : await documentBytes(entry)
      if (disposed) throw Error(t('closed'))
      session = await openSession(data)
      if (disposed) {
        // 旧文件可能恰好在 Worker 建立时被替换，销毁时的拒绝也需要消费。
        session.promise.catch(() => {})
        await session.destroy()
        throw Error(t('closed'))
      }
      const doc = await session.promise
      if (doc.numPages !== total.value) throw Error(t('wrongCount'))
      return doc
    })()
    previewReady.value = ready
    try {
      const doc = await ready
      if (disposed) return
      loaded.value = true
      minHeight.value = 0
      await nextTick()
      if (disposed) return
      const root = grid.value!
      drawing = thumbnails(doc, root)
      if (!multi && total.value > 1) {
        sorting = bindPageOrder(root, total.value, move, () => tasks.busy)
        updateSort()
      }
      if (!nav) {
        locate(editor.restorePage ?? selected.value.values().next().value ?? 0)
        editor.restorePage = undefined
      } else {
        restore(nav.index, nav.scroll)
        await nextTick()
        if (disposed) return
        const tile = root.querySelector<HTMLElement>('[data-index="' + nav.index + '"]')
        if (!tile) return
        const box = root.getBoundingClientRect(),
          bounds = tile.getBoundingClientRect()
        if (box.height && window.scrollY === nav.windowY) window.scrollBy(0, box.top - nav.top)
        if (bounds.top < box.top || bounds.bottom > box.bottom) {
          root.scrollTop += bounds.top - box.top - (box.height - bounds.height) / 2
          tile.scrollIntoView({ block: 'nearest' })
        }
        number.value = nav.index + 1
        if (nav.focus) tile.querySelector<HTMLElement>('.pageGrip')?.focus({ preventScroll: true })
      }
    } catch {
      if (disposed) return
      loaded.value = false
      failed.value = true
      minHeight.value = 0
      session?.destroy().catch(() => {})
      session = undefined
    }
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  previewReady.value = null
})
</script>

<template>
  <div class="canvasPane" role="region" :aria-label="t('documentPreview')">
    <div class="row" id="tools">
      <button
        id="expand"
        :aria-expanded="editor.expanded"
        @click="editor.expanded = !editor.expanded"
        aria-controls="preview"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        {{ t('preview') }}
        <span id="previewName">{{ previewName }}</span>
      </button>
      <ZoomBar
        v-if="loaded && editor.expanded"
        id="thumbnailZoom"
        v-model="size"
        :min="70"
        :max="200"
        :step="10"
        :label="t('thumbScale')"
      />
      <form class="row" id="jump" @submit.prevent="locate(number - 1)" :hidden="!loaded || !editor.expanded">
        <label for="pageNumber">{{ t('jump') }}</label>
        <input
          id="pageNumber"
          v-model.number="number"
          :max="total"
          type="number"
          min="1"
          required
          :aria-label="t('jumpTarget')"
        />
        {{ t('jumpSuffix') }}
        <button>{{ t('go') }}</button>
      </form>
    </div>
    <div
      id="quick"
      @click="quick"
      :hidden="!!docs.inspection || editor.splitting"
      class="bar"
      role="group"
      :aria-label="t('shortcuts')"
    >
      <button data-choice="all">{{ t('all') }}</button>
      <button data-choice="odd">{{ t('odd') }}</button>
      <button data-choice="even">{{ t('even') }}</button>
      <button data-choice="invert">{{ t('invert') }}</button>
      <button data-choice="reverse" :title="t('reverseHint')">{{ t('reverse') }}</button>
      <button data-choice="clear">{{ t('clear') }}</button>
      <label id="groupOption" hidden>
        <input type="checkbox" id="groupMove" v-model="editor.grouped" />
        {{ t('group') }}
      </label>
    </div>
    <div id="preview" :hidden="!editor.expanded" :style="{ minHeight: minHeight + 'px' }">
      <div id="previewStatus" role="status">{{ hint }}</div>
      <div
        id="grid"
        :style="{ '--thumb-scale': size / 100 }"
        @wheel="wheel"
        @scroll="scroll"
        role="group"
        :aria-label="t('thumbnails')"
        ref="grid"
        :hidden="!loaded"
        :class="{ splitting: editor.splitting, cutting: editor.splitting && editor.splitMode === 'cuts' }"
      >
        <template v-if="loaded">
          <PageThumbnail
            v-for="i in visible"
            :style="{ gridRow: row(i - 1) + 1 }"
            :key="generation + '-' + i"
            :index="i - 1"
            :original="docs.inspection ? i - 1 : (order?.[i - 1]?.index ?? i - 1)"
            :selected="selected.has(i - 1)"
            :readonly="!!docs.inspection"
            @select="select(i - 1, $event)"
            @zoom="zoom(i - 1)"
          />
        </template>
      </div>
    </div>
    <dialog id="moveDialog" aria-labelledby="moveTitle">
      <form id="moveForm">
        <div class="row">
          <strong id="moveTitle">{{ t('move') }}</strong>
          <button type="button" id="closeMove">{{ t('cancel') }}</button>
        </div>
        <div class="fields">
          <label>
            {{ t('position') }}
            <input id="movePosition" type="number" min="1" required />
          </label>
        </div>
        <small id="moveHint"></small>
        <button class="main">{{ t('moveConfirm') }}</button>
      </form>
    </dialog>
  </div>
  <dialog
    id="viewer"
    ref="viewer"
    @close="closeViewer"
    @keydown.left.prevent="zoom(current - 1)"
    @keydown.right.prevent="zoom(current + 1)"
    aria-labelledby="viewerTitle"
  >
    <div class="row">
      <strong id="viewerTitle">{{ t('viewerTitle', { page: current + 1, total }) }}</strong>
      <ZoomBar
        id="viewerZoom"
        v-model="magnification"
        :min="100"
        :max="400"
        :step="25"
        :label="t('imageScale')"
      />
      <button id="closeViewer" autofocus @click="viewer?.close()">{{ t('close') }}</button>
    </div>
    <div
      id="large"
      :style="{ '--view-transform': 'translate(' + x + 'px,' + y + 'px) scale(' + magnification / 100 + ')' }"
      :class="{ magnified: magnification > 100 }"
      @wheel="wheel"
      @pointerdown="startPan"
      @pointermove="movePan"
      @lostpointercapture="endPan"
      @dblclick="reset"
      :data-loading="t('loading')"
      :data-error="t('thumbFail')"
      ref="large"
    ></div>
    <div class="row">
      <button id="prev" :disabled="!current" @click="zoom(current - 1)">{{ t('previous') }}</button>
      <button
        id="pick"
        :hidden="!!docs.inspection || editor.splitting"
        :disabled="invalid"
        @click="toggle(current)"
      >
        {{ selected.has(current) ? t('deselect') : t('pick') }}
      </button>
      <button id="next" :disabled="current === total - 1" @click="zoom(current + 1)">{{ t('next') }}</button>
    </div>
  </dialog>
</template>
