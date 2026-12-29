<script setup lang="ts">
import { ref, watch } from 'vue'
import { t } from '@/locales'
import { useTaskStore } from '@/stores/task'
import { useDocuments } from '@/stores/documents'
import { message } from '@/core/task/manager'
import { renderPage } from '@/core/image/export'
import { withRenderer } from '@/core/renderer/session'
import { batchFile, batchName, type BatchOptions } from '@/features/batch/execute'
import { deleteContract, loadContract, saveContract } from './contract'

const props = defineProps<{ options: BatchOptions }>()
const emit = defineEmits<{ restore: [settings: { text: string; prefix: string }] }>()
const tasks = useTaskStore()
const entry = useDocuments().entries[0]
const original = (entry.history.at(-1)?.pages.at(-1)?.index ?? entry.total - 1) + 1
const image = ref('')
const notice = ref('')
const error = ref(false)
watch(
  () => [props.options.text, props.options.prefix],
  () => {
    image.value = ''
    notice.value = ''
    error.value = false
  },
  { flush: 'sync' }
)

function preset(action: 'save' | 'load' | 'delete') {
  error.value = false
  try {
    if (action === 'save') {
      saveContract(props.options.text, props.options.prefix)
      notice.value = t('contractSaved')
    } else if (action === 'load') {
      emit('restore', loadContract())
      notice.value = t('contractLoaded')
    } else {
      deleteContract()
      notice.value = t('deleted')
    }
  } catch (e) {
    error.value = true
    notice.value = e instanceof DOMException ? t('storageError') : message(e)
  }
}

async function preview() {
  if (tasks.busy) return
  image.value = notice.value = ''
  error.value = false
  const config = { ...props.options, text: props.options.text.trim() }
  try {
    image.value = await tasks.run('previewContract', async (ctx) => {
      ctx.progress(0, 1)
      const { files } = await batchFile(entry, 0, config, ctx)
      ctx.step(t('preview'))
      const bytes = files.values().next().value!
      return withRenderer(bytes, async (doc) => {
        const page = await doc.getPage(1)
        const box = page.getViewport({ scale: 1 })
        const canvas = await renderPage(doc, 0, 540 / Math.max(box.width, box.height), ctx.signal)
        try {
          ctx.progress(1, 1)
          return canvas.toDataURL()
        } finally {
          canvas.width = canvas.height = 0
        }
      })
    })
  } catch (e) {
    error.value = tasks.state.phase !== 'cancelled'
    notice.value = error.value ? message(e) : t('stopped')
  }
}
</script>

<template>
  <div class="contractPreset">
    <div class="bar" :inert="tasks.busy">
      <button id="previewContract" @click="preview">{{ t('previewContract') }}</button>
      <button id="saveContract" @click="preset('save')">{{ t('saveContract') }}</button>
      <button id="loadContract" @click="preset('load')">{{ t('restore') }}</button>
      <button id="deleteContract" @click="preset('delete')">{{ t('forget') }}</button>
    </div>
    <small>{{ t('contractStorage') }}</small>
    <div class="feedback" :class="{ error }" role="status">{{ notice }}</div>
    <figure v-if="image">
      <img :src="image" :alt="t('previewContract')" />
      <figcaption>
        {{ entry.name }} · {{ t('pageNo', { page: entry.total }) }}
        <span v-if="original !== entry.total">({{ t('orig', { page: original }) }})</span>
        →
        {{ batchName(entry, 0, options.prefix) }}.pdf · {{ t('pageNo', { page: 1 }) }}
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.contractPreset figure {
  display: flex;
  gap: 16px;
  align-items: center;
  margin: 12px 0;
  padding: 12px;
  background: var(--soft);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.contractPreset img {
  max-height: 205px;
  max-width: 48%;
  box-shadow: 0 1px 5px #18372d26;
}
</style>
