<script setup lang="ts">
import { computed, ref, reactive, shallowRef, watch, onBeforeUnmount } from 'vue'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { imageCanvas } from '@/core/image/canvas'
import { pageBox } from '@/core/pdf/watermark'
import { signatureRect } from '@/core/pdf/sign'
import OfficeDialog from './OfficeDialog.vue'
import SignaturePad from './SignaturePad.vue'
import SheetPreview from './SheetPreview.vue'
import { useOffice } from './useOffice'
const { state, entry } = useOffice('officeSign')
const mode = ref('draw'),
  index = ref(0)
const place = reactive({ x: 75, y: 82, size: 25 })
const artwork = shallowRef<HTMLCanvasElement>()
const src = computed(() => artwork.value?.toDataURL())
let request = 0
function change(canvas?: HTMLCanvasElement) {
  request++
  state.error = state.notice = ''
  artwork.value = canvas
}
watch(mode, () => change())
watch(
  () => state.range,
  () => {
    index.value = state.indices[0] ?? 0
    state.notice = ''
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  request++
  artwork.value = undefined
})
async function load(e: Event) {
  change()
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const id = request
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error()
    const canvas = await imageCanvas(file)
    if (id === request) change(canvas)
  } catch {
    if (id === request) state.error = t('inkFileError')
  }
}
const style = computed(() => {
  if (!artwork.value) return {}
  const box = pageBox(entry.source.getPage(index.value))
  const r = signatureRect(box, artwork.value, place)
  return {
    left: (r.left / box.width) * 100 + '%',
    top: (r.top / box.height) * 100 + '%',
    width: (r.width / box.width) * 100 + '%',
    height: (r.height / box.height) * 100 + '%'
  }
})
const clamp = (n: number) => Math.max(0, Math.min(100, n))
function move(e: PointerEvent) {
  const target = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') target.setPointerCapture(e.pointerId)
  if (!target.hasPointerCapture(e.pointerId)) return
  const b = target.getBoundingClientRect()
  place.x = clamp(((e.clientX - b.left) / b.width) * 100)
  place.y = clamp(((e.clientY - b.top) / b.height) * 100)
}
function key(e: KeyboardEvent) {
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  place.x = clamp(place.x + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'))
  place.y = clamp(place.y + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'))
}
function save() {
  if (!artwork.value) return
  state.run(
    (ctx) => tools.signPages.execute(entry.source, state.indices, artwork.value!, { ...place }, ctx),
    (bytes) => state.download(bytes, 'signed.pdf')
  )
}
</script>
<template>
  <OfficeDialog :state="state" :disabled="!artwork" @save="save">
    <template #fields>
      <label>
        {{ t('preview') }}
        <select v-model="index">
          <option v-for="i in state.indices" :value="i" :key="i">{{ t('textPage', { page: i + 1 }) }}</option>
        </select>
      </label>
      <label>
        {{ t('inkType') }}
        <select id="signatureMode" v-model="mode">
          <option value="draw">{{ t('inkDraw') }}</option>
          <option value="image">{{ t('inkImage') }}</option>
        </select>
      </label>
    </template>
    <small>{{ t('inkInfo') }}</small>
    <div class="signLayout">
      <div>
        <SignaturePad v-if="mode === 'draw'" @change="change" />
        <label v-else>
          {{ t('inkImage') }}
          <input type="file" accept="image/png,image/jpeg,image/webp" id="signImage" @change="load" />
        </label>
        <label>
          {{ t('inkWidth') }} · {{ place.size }}
          <input id="signSize" type="range" min="5" max="90" v-model.number="place.size" />
        </label>
        <small>{{ t('inkMove') }}</small>
      </div>
      <SheetPreview v-if="state.indices.length" :index="index">
        <div
          id="signatureArea"
          tabindex="0"
          role="group"
          :aria-label="t('inkMove')"
          @keydown="key"
          @pointerdown="move"
          @pointermove="move"
        >
          <img v-if="src" :src="src" :style="style" draggable="false" alt="" />
        </div>
      </SheetPreview>
    </div>
  </OfficeDialog>
</template>
<style scoped>
.signLayout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
  gap: 16px;
  margin-top: 16px;
}
label {
  display: block;
  margin-top: 8px;
}
.signLayout input {
  display: block;
  width: 100%;
  accent-color: var(--green);
}
#signatureArea {
  position: absolute;
  inset: 0;
  cursor: crosshair;
  touch-action: none;
}
#signatureArea img {
  position: absolute;
  pointer-events: none;
}
@media (max-width: 610px) {
  .signLayout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
