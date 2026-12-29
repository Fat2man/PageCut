<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { t } from '@/locales'
import { vModal } from '@/app/modal'
import { useSettings } from '@/stores/settings'
import { useDocuments } from '@/stores/documents'
import { useTaskStore } from '@/stores/task'
import { fullRange, parseRange } from '@/core/pdf/selection'
import { message } from '@/core/task/manager'
import { tools } from '@/services/tools'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { withRenderer } from '@/core/renderer/session'
import { renderFit } from '@/core/image/export'
import { saveBlob, pdfBlob } from '@/services/download'
import TaskProgress from '@/components/TaskProgress.vue'
const props = defineProps<{ files?: File[] }>()
const emit = defineEmits<{ close: [] }>()
const entry = useDocuments().active,
  tasks = useTaskStore(),
  ui = useSettings()
const { rendered } = usePreviewDocument()
const range = ref(props.files ? '' : entry.range.trim() || fullRange(entry.total))
const pages = computed(() => parseRange(range.value, entry?.total ?? 0))
const perPage = ref<2 | 4 | 6>(2),
  margin = ref(10)
const count = computed(() => props.files?.length ?? pages.value.indices.length)
const sheets = computed(() => Math.ceil(count.value / perPage.value))
const index = ref(0),
  error = ref(''),
  view = ref<HTMLElement>()
const bytes = shallowRef<Uint8Array>()
const badMargin = computed(() => !Number.isFinite(margin.value) || margin.value < 0 || margin.value > 50)
function close() {
  if (tasks.busy) return
  if (props.files) emit('close')
  else ui.dialog = null
}
watch([range, perPage, margin], () => {
  bytes.value = undefined
  error.value = ''
})
async function build() {
  bytes.value = undefined
  error.value = ''
  index.value = 0
  try {
    bytes.value = await tasks.run('receipts', async (ctx) =>
      tools.compose.execute(
        props.files ?? { doc: await rendered(), indices: pages.value.indices },
        { paper: 'A4', direction: 'portrait', fit: 'contain', margin: margin.value, perPage: perPage.value },
        ctx
      )
    )
  } catch (e) {
    if (tasks.state.phase !== 'cancelled') error.value = message(e)
  }
}
watch(
  [bytes, index],
  async ([data, page], _, cleanup) => {
    if (!data) return
    const controller = new AbortController()
    let canvas: HTMLCanvasElement | undefined
    cleanup(() => {
      controller.abort()
      if (canvas) {
        canvas.remove()
        canvas.width = canvas.height = 0
      }
    })
    try {
      canvas = await withRenderer(data.slice(), (doc) => renderFit(doc, page, 1200, controller.signal))
      if (controller.signal.aborted) {
        canvas.width = canvas.height = 0
        return
      }
      view.value?.replaceChildren(canvas)
    } catch (e) {
      if (!controller.signal.aborted) error.value = message(e)
    }
  },
  { flush: 'post' }
)
function save() {
  if (bytes.value) saveBlob(pdfBlob(bytes.value), 'PageCut-receipts.pdf')
}
async function printSheets() {
  const data = bytes.value
  if (!data || tasks.busy) return
  const host = document.createElement('div')
  host.id = 'receiptPrintSheets'
  error.value = ''
  try {
    await tasks.run('print', (ctx) =>
      withRenderer(data.slice(), async (doc) => {
        for (let page = 0; page < doc.numPages; page++) {
          ctx.checkpoint()
          host.append(await renderFit(doc, page, 1800, ctx.signal))
          ctx.progress(page + 1, doc.numPages)
        }
      })
    )
    document.body.append(host)
    window.print()
  } catch (e) {
    if (tasks.state.phase !== 'cancelled') error.value = message(e)
  } finally {
    host.remove()
    host.querySelectorAll('canvas').forEach((c) => {
      c.width = c.height = 0
    })
  }
}
</script>
<template>
  <dialog class="toolDialog receipts" v-modal aria-labelledby="receiptTitle" @cancel.prevent="close">
    <div class="row">
      <h2 id="receiptTitle">{{ t('officeReceipts') }}</h2>
      <button :disabled="tasks.busy" @click="close">{{ t('close') }}</button>
    </div>
    <div :inert="tasks.busy">
      <small>{{ t('receiptInfo') }} {{ files ? '' : t('receiptRaster') }}</small>
      <div class="fields">
        <label v-if="!files">
          {{ t('range') }}
          <input v-model="range" id="receiptRange" />
        </label>
        <label>
          {{ t('perPage') }}
          <select id="receiptCount" v-model.number="perPage">
            <option v-for="n in [2, 4, 6]" :value="n" :key="n">{{ n }}</option>
          </select>
        </label>
        <label>
          {{ t('margin') }}
          <input id="receiptMargin" v-model.number="margin" min="0" max="50" type="number" />
        </label>
      </div>
      <div class="row">
        <span>{{ t('receiptSummary', { count, sheets }) }}</span>
        <button id="receiptBuild" @click="build" :disabled="!count || badMargin">
          {{ t('receiptBuild') }}
        </button>
      </div>
      <p v-if="error || badMargin || pages.error" role="alert" class="feedback error">
        {{ error || pages.error || t('marginError') }}
      </p>
      <template v-if="bytes">
        <div class="fields">
          <label>
            {{ t('preview') }}
            <select v-model="index">
              <option v-for="n in sheets" :key="n" :value="n - 1">{{ t('textPage', { page: n }) }}</option>
            </select>
          </label>
        </div>
        <div ref="view" id="receiptPreview" />
        <small v-if="sheets > 24">{{ t('receiptLimit') }}</small>
        <div class="bar">
          <button id="receiptSave" @click="save">{{ t('downloadPdf') }}</button>
          <button id="receiptPrint" class="main" :disabled="sheets > 24" @click="printSheets">
            {{ t('receiptPrint') }}
          </button>
        </div>
      </template>
    </div>
    <TaskProgress v-if="tasks.busy" stop-id="receiptStop" />
  </dialog>
</template>
<style scoped>
.receipts .row {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
#receiptPreview {
  display: grid;
  place-items: center;
  background: var(--soft);
  padding: 10px;
}
#receiptPreview :deep(canvas) {
  max-width: 100%;
  max-height: 45dvh;
  box-shadow: 0 1px 8px #0002;
}
</style>
<style>
#receiptPrintSheets {
  display: none;
}
@media print {
  @page {
    size: A4 portrait;
    margin: 0;
  }
  body:has(#receiptPrintSheets) {
    display: block !important;
    margin: 0 !important;
    padding: 0 !important;
    background: white !important;
  }
  body:has(#receiptPrintSheets) > :not(#receiptPrintSheets),
  body:has(#receiptPrintSheets) dialog,
  body:has(#receiptPrintSheets) dialog::backdrop {
    display: none !important;
  }
  #receiptPrintSheets {
    display: block;
  }
  #receiptPrintSheets canvas {
    display: block;
    width: 210mm;
    height: 296.9mm;
    break-after: page;
  }
  #receiptPrintSheets canvas:last-child {
    break-after: auto;
  }
}
</style>
