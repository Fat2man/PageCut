<script setup lang="ts">
import { shallowRef, ref, reactive, watch } from 'vue'
import { vModal } from '@/app/modal'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { saveBlob, pdfBlob } from '@/services/download'
import { message } from '@/core/task/manager'
import { withRenderer } from '@/core/renderer/session'
import { renderFit } from '@/core/image/export'
const props = defineProps<{ files: File[] }>()
defineEmits<{ close: [] }>()
const boxes = reactive([
  { x: 62.2, y: 55, width: 85.6 },
  { x: 62.2, y: 160, width: 85.6 }
])
const purpose = ref(''),
  error = ref(''),
  view = ref<HTMLElement>()
const result = shallowRef<Uint8Array>()
const labels = { width: 'cardWidth', x: 'cardX', y: 'cardY' } as const
// Wait for the preceding render to release its PDF worker before decoding again.
let pending = Promise.resolve()
watch(
  [boxes, purpose],
  (_, __, cleanup) => {
    result.value = undefined
    error.value = ''
    let current: HTMLCanvasElement | undefined
    const controller = new AbortController()
    const timer = setTimeout(() => {
      pending = pending.then(async () => {
        const { signal } = controller
        if (signal.aborted) return
        try {
          const bytes = await tools.composeCard.execute(
            props.files,
            boxes.map((b) => ({ ...b })),
            purpose.value.trim()
          )
          if (signal.aborted) return
          const canvas = await withRenderer(bytes.slice(), (doc) => renderFit(doc, 0, 1200, signal))
          if (signal.aborted) {
            canvas.width = canvas.height = 0
            return
          }
          current = canvas
          view.value?.replaceChildren(canvas)
          result.value = bytes
        } catch (e) {
          if (!signal.aborted) error.value = message(e)
        }
      })
    }, 180)
    cleanup(() => {
      clearTimeout(timer)
      controller.abort()
      if (current) {
        current.remove()
        current.width = current.height = 0
      }
    })
  },
  { immediate: true }
)
function save() {
  if (result.value) saveBlob(pdfBlob(result.value), 'PageCut-ID.pdf')
}
</script>
<template>
  <dialog class="toolDialog cards" v-modal aria-labelledby="cardTitle" @cancel.prevent="$emit('close')">
    <div class="row">
      <h2 id="cardTitle">{{ t('cardTitle') }}</h2>
      <button @click="$emit('close')">{{ t('close') }}</button>
    </div>
    <small>{{ t('cardHelp') }}</small>
    <div class="cardLayout">
      <div>
        <div v-for="(box, i) in boxes" :key="i" class="side">
          <strong>{{ t(i ? 'cardBack' : 'cardFront') }}</strong>
          <div class="fields">
            <label v-for="(label, key) in labels" :key="key">
              {{ t(label) }}
              <input type="number" :id="label + i" min="0" step="0.1" v-model.number="box[key]" />
            </label>
          </div>
        </div>
        <div class="fields">
          <label>
            {{ t('cardPurpose') }}
            <input id="cardPurpose" v-model="purpose" maxlength="48" autocomplete="off" />
          </label>
        </div>
        <div role="status" v-if="!result" class="feedback" :class="{ error }">
          {{ error || t('cardWait') }}
        </div>
      </div>
      <div id="cardPreview" ref="view" :aria-label="t('preview')" />
    </div>
    <div class="bar">
      <button class="main" id="cardSave" :disabled="!result" @click="save">{{ t('downloadPdf') }}</button>
    </div>
  </dialog>
</template>
<style scoped>
.cards {
  width: min(850px, 95%);
}
.cards .row {
  justify-content: space-between;
}
.cardLayout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-top: 16px;
}
.side .fields {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 4px;
}
#cardPreview {
  display: grid;
  place-items: center;
  background: var(--soft);
  border-radius: 8px;
  min-width: 0;
  padding: 10px;
}
#cardPreview :deep(canvas) {
  max-width: 100%;
  max-height: 55dvh;
  box-shadow: 0 2px 10px #0002;
}
@media (max-width: 660px) {
  .cardLayout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
