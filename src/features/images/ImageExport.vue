<script setup lang="ts">
import TaskProgress from '@/components/TaskProgress.vue'
import { t } from '@/locales'
import { ref } from 'vue'
import { vModal } from '@/app/modal'
import { selection, fullRange } from '@/core/pdf/selection'
import { tools } from '@/services/tools'
import { Archive } from '@/services/archive'
import { safeStem } from '@/services/naming'
import { saveBlob } from '@/services/download'
import { message } from '@/core/task/manager'
import type { ImageOptions } from '@/core/image/export'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import { usePreviewDocument } from '@/composables/usePreviewDocument'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore()
const { rendered } = usePreviewDocument()

const entry = docs.active
const range = ref(entry.range.trim() || fullRange(entry.total))
const format = ref<ImageOptions['format']>('png'),
  dpi = ref(144),
  quality = ref(90),
  layout = ref('pages')
const feedback = ref(''),
  error = ref(false)
async function run(copy: boolean) {
  if (tasks.busy) return
  let started = false
  error.value = false
  feedback.value = ''
  try {
    const pages = selection(range.value, entry.total)
    if (copy && (pages.length !== 1 || format.value !== 'png')) throw Error(t('copyHint'))
    if (format.value !== 'png' && !(quality.value >= 1 && quality.value <= 100))
      throw Error(t('qualityError'))
    const prefix = safeStem(entry.name.replace(/\.pdf$/i, ''))
    const long = layout.value === 'long'
    started = true
    await tasks.run('imageExport', async (ctx) => {
      ctx.step(t('images'))
      ctx.progress(0, pages.length)
      const archive = pages.length > 1 && !long ? new Archive() : null
      try {
        await tools.images.execute(
          await rendered(),
          pages,
          {
            format: format.value,
            quality: quality.value / 100,
            scale: dpi.value / 72,
            long,
            signal: ctx.signal,
            progress: (n) => ctx.progress(n, pages.length)
          },
          async (suffix, blob) => {
            const name = prefix + '_' + suffix
            if (copy) {
              try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
              } catch {
                throw Error(t('copyFail'))
              }
            } else if (archive) archive.add(name, new Uint8Array(await blob.arrayBuffer()))
            else saveBlob(blob, name)
          }
        )
        ctx.checkpoint()
        if (archive) saveBlob(archive.finish(), prefix + t('imagesZip'))
      } catch (e) {
        archive?.cancel()
        throw e
      }
    })
    feedback.value = copy ? t('copied') : t('exported')
  } catch (e) {
    error.value = !started || tasks.state.phase !== 'cancelled'
    feedback.value = error.value ? message(e) : t('stopped')
  }
}
</script>

<template>
  <dialog
    class="toolDialog"
    id="imageExport"
    v-modal
    @cancel.prevent="!tasks.busy && (ui.dialog = null)"
    aria-labelledby="exportTitle"
  >
    <div class="row">
      <h2 id="exportTitle">{{ t('images') }}</h2>
      <button id="closeImages" :disabled="tasks.busy" @click="ui.dialog = null">{{ t('close') }}</button>
    </div>
    <div class="fields" :inert="tasks.busy">
      <label>
        {{ t('imageRange') }}
        <input id="imageRange" v-model="range" />
      </label>
      <label>
        {{ t('format') }}
        <select id="imageFormat" v-model="format">
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label>
        {{ t('resolution') }}
        <select id="imageDpi" v-model.number="dpi">
          <option>72</option>
          <option>144</option>
          <option>200</option>
          <option>300</option>
        </select>
      </label>
      <label>
        {{ t('quality') }}
        <input
          id="imageQuality"
          v-model.number="quality"
          :disabled="format === 'png'"
          type="number"
          min="1"
          max="100"
        />
      </label>
      <label>
        {{ t('output') }}
        <select id="imageLayout" v-model="layout">
          <option value="pages">{{ t('separate') }}</option>
          <option value="long">{{ t('long') }}</option>
        </select>
      </label>
    </div>
    <small>{{ t('exportHelp') }}</small>
    <TaskProgress v-if="tasks.busy" :file="entry.name" stop-id="stopImages" />
    <div id="imageStatus" :class="{ error }" class="feedback" role="status">{{ feedback }}</div>
    <div class="bar">
      <button id="copyImage" @click="run(true)" :disabled="tasks.busy">{{ t('copy') }}</button>
      <button id="exportImage" @click="run(false)" :disabled="tasks.busy" class="main">
        {{ t('exportImages') }}
      </button>
    </div>
  </dialog>
</template>
