<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { autoCrops, type Crop } from '@/core/pdf/crop'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { useOffice } from './useOffice'
import OfficeDialog from './OfficeDialog.vue'
import SheetPreview from './SheetPreview.vue'
const { state, entry } = useOffice('officeCrop')
const { rendered } = usePreviewDocument()
const index = ref(0)
const empty = { left: 0, top: 0, right: 0, bottom: 0 }
const labels = { left: 'cropLeft', top: 'cropTop', right: 'cropRight', bottom: 'cropBottom' } as const
const manual = ref<Crop>({ ...empty }),
  detected = shallowRef<Map<number, Crop>>()
const crop = computed(() => detected.value?.get(index.value) ?? manual.value)
const valid = computed(() => {
  const c = crop.value
  return (
    Object.values(c).every((n) => Number.isFinite(n) && n >= 0) &&
    c.left + c.right <= 99 &&
    c.top + c.bottom <= 99
  )
})
watch(
  () => state.range,
  () => {
    index.value = state.indices[0] ?? 0
    detected.value = undefined
    state.error = state.notice = ''
  },
  { immediate: true }
)
function update(c: Crop) {
  manual.value = c
  detected.value = undefined
  state.error = state.notice = ''
}
function point(e: PointerEvent) {
  const b = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const pct = (n: number) => Math.min(100, Math.max(0, Math.round(1000 * n) / 10))
  return { x: pct((e.clientX - b.left) / b.width), y: pct((e.clientY - b.top) / b.height) }
}
let origin: ReturnType<typeof point> | undefined
function begin(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return
  const target = e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
  origin = point(e)
}
function move(e: PointerEvent) {
  if (!origin || !e.isPrimary) return
  const { x, y } = point(e)
  if (Math.abs(x - origin.x) < 1 || Math.abs(y - origin.y) < 1) return
  update({
    left: Math.min(x, origin.x),
    top: Math.min(y, origin.y),
    right: +(100 - Math.max(x, origin.x)).toFixed(1),
    bottom: +(100 - Math.max(y, origin.y)).toFixed(1)
  })
}
function detect() {
  state.run(
    async (ctx) => autoCrops(await rendered(), state.indices, ctx),
    (result) => {
      detected.value = result
    }
  )
}
function save() {
  const crops = detected.value ?? new Map(state.indices.map((i) => [i, manual.value]))
  state.run(
    (ctx) => tools.cropPages.execute(entry.source, crops, ctx),
    (bytes) => state.download(bytes, 'cropped.pdf')
  )
}
</script>
<template>
  <OfficeDialog :state="state" :disabled="!valid" @save="save">
    <template #fields>
      <label>
        {{ t('preview') }}
        <select v-model="index">
          <option v-for="i in state.indices" :key="i" :value="i">{{ t('textPage', { page: i + 1 }) }}</option>
        </select>
      </label>
      <button style="align-self: end" id="cropAuto" :disabled="!state.indices.length" @click="detect">
        {{ t('cropAuto') }}
      </button>
    </template>
    <p class="feedback error">{{ t('cropWarn') }}</p>
    <SheetPreview v-if="state.indices.length" :index="index">
      <div
        id="cropArea"
        @pointerdown="begin"
        @pointermove="move"
        @pointerup="origin = undefined"
        @lostpointercapture="origin = undefined"
      >
        <div
          v-if="valid"
          :style="{ inset: [crop.top, crop.right, crop.bottom, crop.left].map((n) => n + '%').join(' ') }"
        />
      </div>
    </SheetPreview>
    <small>{{ t(detected ? 'cropDetected' : 'cropHint') }}</small>
    <div class="fields">
      <label v-for="(label, key) in labels" :key="key">
        {{ t(label) }}
        <input
          type="number"
          min="0"
          max="99"
          step="0.1"
          :value="crop[key]"
          @input="update({ ...crop, [key]: ($event.target as HTMLInputElement).valueAsNumber })"
        />
      </label>
    </div>
    <small v-if="!valid" class="feedback error">{{ t('cropInvalid') }}</small>
    <template #actions>
      <button @click="update({ ...empty })">{{ t('cropReset') }}</button>
    </template>
  </OfficeDialog>
</template>
<style scoped>
#cropArea {
  position: absolute;
  inset: 0;
  touch-action: none;
  cursor: crosshair;
  overflow: hidden;
}
#cropArea div {
  position: absolute;
  border: 2px solid #09886d;
  box-shadow: 0 0 0 100vmax #0c192877;
  pointer-events: none;
}
</style>
