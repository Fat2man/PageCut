<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { tools } from '@/services/tools'
import { t } from '@/locales'
import { withRenderer } from '@/core/renderer/session'
import { renderFit } from '@/core/image/export'
import { message } from '@/core/task/manager'
import OfficeDialog from './OfficeDialog.vue'
import SheetPreview from './SheetPreview.vue'
import { useOffice } from './useOffice'
const { state, entry } = useOffice('officeOptimize')
const quality = ref<'high' | 'balanced' | 'small'>('balanced')
const page = ref(0)
const result = shallowRef<Awaited<ReturnType<typeof tools.optimizePDF.execute>>>()
const host = ref<HTMLElement>()
const size = (n: number) => n.toLocaleString() + ' B'
watch(quality, () => {
  result.value = undefined
  state.error = state.notice = ''
})
function run() {
  result.value = undefined
  state.run(
    (ctx) => tools.optimizePDF.execute(entry, quality.value, ctx),
    (output) => {
      result.value = output
    }
  )
}
watch(
  [result, page],
  async ([output, index], _, cleanup) => {
    if (!output) return
    const controller = new AbortController()
    let canvas: HTMLCanvasElement | undefined
    cleanup(() => {
      controller.abort()
      if (canvas) {
        canvas.remove()
        canvas.width = canvas.height = 0
      }
    })
    state.error = ''
    try {
      canvas = await withRenderer(output.bytes.slice(), (doc) =>
        renderFit(doc, index, 1000, controller.signal)
      )
      if (controller.signal.aborted) {
        canvas.width = canvas.height = 0
        return
      }
      host.value?.replaceChildren(canvas)
    } catch (e) {
      if (!controller.signal.aborted) state.error = message(e)
    }
  },
  { flush: 'post' }
)
</script>
<template>
  <OfficeDialog
    :state="state"
    no-range
    :disabled="!result"
    :action="result && !result.smaller ? t('optOriginal') : t('officeExport')"
    @save="result && state.download(result.bytes, 'optimized.pdf')"
  >
    <small>{{ t('optExplain') }}</small>
    <div class="fields">
      <label>
        {{ t('optQuality') }}
        <select v-model="quality" id="optimizeQuality">
          <option value="high">{{ t('optFine') }}</option>
          <option value="balanced">{{ t('optBalanced') }}</option>
          <option value="small">{{ t('optSmall') }}</option>
        </select>
      </label>
      <label>
        {{ t('optReview') }}
        <select v-model="page">
          <option v-for="n in entry.total" :key="n" :value="n - 1">{{ t('textPage', { page: n }) }}</option>
        </select>
      </label>
      <button id="optimizeRun" style="align-self: end" @click="run">{{ t('optRun') }}</button>
    </div>
    <template v-if="result">
      <p class="feedback" role="status">
        {{
          result.smaller
            ? t('optStats', {
                count: result.count,
                percent: (100 * (1 - result.bytes.length / result.before)).toFixed(1)
              })
            : t('optKeep')
        }}
      </p>
      <div id="compareImages">
        <div>
          {{ t('optBefore') }} · {{ size(result.before) }}
          <SheetPreview :index="page" />
        </div>
        <div>
          {{ t('optAfter') }} · {{ size(result.bytes.length) }}
          <div ref="host" class="after" />
        </div>
      </div>
    </template>
  </OfficeDialog>
</template>
<style scoped>
#compareImages {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  text-align: center;
  font-size: 14px;
}
.after {
  display: grid;
  place-items: center;
  padding: 10px;
  background: var(--soft);
  border-radius: 10px;
}
.after :deep(canvas) {
  max-width: 100%;
  max-height: 45dvh;
  box-shadow: 0 2px 10px #0002;
}
@media (max-width: 500px) {
  #compareImages {
    grid-template-columns: 1fr;
  }
}
</style>
