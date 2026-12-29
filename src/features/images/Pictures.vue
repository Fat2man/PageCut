<script setup lang="ts">
import { t } from '@/locales'
import { computed, ref, shallowRef, reactive, onBeforeUnmount } from 'vue'
import Receipts from '@/features/office/Receipts.vue'
import CardLayout from './CardLayout.vue'
import type { Layout } from '@/core/image/compose'
import { tools } from '@/services/tools'
import { message } from '@/core/task/manager'
import { saveBlob, toBuffer } from '@/services/download'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore()

interface Photo {
  file: File
  url: string
}
const receipts = ref(false)
const card = ref(false)
const photos = shallowRef<Photo[]>([])
const layout = reactive<Layout>({ paper: 'A4', direction: 'auto', fit: 'contain', perPage: 1, margin: 10 })
const native = computed(() => layout.paper === 'native')
const count = computed(() => Math.ceil(photos.value.length / (native.value ? 1 : layout.perPage)))
const input = ref<HTMLInputElement>()
const from = ref(-1),
  target = ref(-1)
function choose() {
  input.value?.click()
}
function clear() {
  for (const item of photos.value) URL.revokeObjectURL(item.url)
  photos.value = []
  ui.photos = false
  ui.notify()
}
onBeforeUnmount(clear)
function remove(index: number) {
  URL.revokeObjectURL(photos.value[index].url)
  photos.value = photos.value.filter((_, i) => i !== index)
  if (!photos.value.length) clear()
}
function move(i: number, j: number) {
  target.value = from.value = -1
  if (i < 0 || j < 0 || j >= photos.value.length) return
  const items = photos.value.slice()
  items.splice(j, 0, ...items.splice(i, 1))
  photos.value = items
}
function sort() {
  photos.value = [...photos.value].sort((a, b) =>
    a.file.name.localeCompare(b.file.name, ui.language, { numeric: true })
  )
}
async function add(files: File[]) {
  if (tasks.busy || !files.length) return
  const failed: string[] = []
  await tasks.run('photos', async (ctx) => {
    const items = photos.value.slice()
    for (const [i, file] of files.entries()) {
      try {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error()
        const image = await createImageBitmap(file)
        image.close()
        items.push({ file, url: URL.createObjectURL(file) })
      } catch {
        failed.push(file.name)
      }
      ctx.progress(i + 1, files.length)
    }
    photos.value = items
    ui.photos = items.length > 0
    ui.notify(failed.length ? t('addFail', { items: failed.join(t('separator')) }) : '', !!failed.length)
  })
}
function pick() {
  add([...(input.value!.files ?? [])])
  input.value!.value = ''
}
function drop(e: DragEvent, index: number) {
  if (from.value < 0) return
  e.stopPropagation()
  move(from.value, index)
}
async function create(open: boolean) {
  if (tasks.busy) return
  try {
    const bytes = await tasks.run('compose', (ctx) =>
      tools.compose.execute(
        photos.value.map((p) => p.file),
        { ...layout },
        ctx
      )
    )
    const file = new File([toBuffer(bytes)], t('composed'), { type: 'application/pdf' })
    if (open) {
      if (await docs.add([file], true)) clear()
    } else {
      saveBlob(file, file.name)
      ui.notify(t('photoReady', { count: count.value }))
    }
  } catch (err) {
    ui.notify(message(err), true)
  }
}
defineExpose({ choose, add, clear })
</script>

<template>
  <input
    id="images"
    ref="input"
    @change="pick"
    type="file"
    multiple
    accept="image/png,image/jpeg,image/webp"
    hidden
  />
  <Receipts v-if="receipts" :files="photos.map((p) => p.file)" @close="receipts = false" />
  <CardLayout v-if="card" :files="photos.map((p) => p.file)" @close="card = false" />
  <section
    id="pictures"
    :hidden="!ui.photos"
    :inert="tasks.busy"
    @dragover.prevent
    @drop.prevent="add(Array.from($event.dataTransfer?.files ?? []))"
    class="panel"
  >
    <div class="row">
      <strong id="photoCount">{{ t('photoCount', { images: photos.length, count }) }}</strong>
      <div class="bar">
        <button id="receiptLayout" @click="receipts = true">{{ t('officeReceipts') }}</button>
        <button id="cardLayout" :disabled="photos.length !== 2" :title="t('cardNeed')" @click="card = true">
          {{ t('cardTitle') }}
        </button>
        <button id="morePhotos" @click="choose">{{ t('moreImages') }}</button>
        <button id="leavePhotos" @click="clear">{{ t('returnHome') }}</button>
      </div>
    </div>
    <div class="fields">
      <label>
        {{ t('paper') }}
        <select id="paper" v-model="layout.paper">
          <option>A4</option>
          <option>A3</option>
          <option value="native">{{ t('original') }}</option>
        </select>
      </label>
      <label>
        {{ t('orientation') }}
        <select id="direction" v-model="layout.direction" :disabled="native">
          <option value="auto">{{ t('auto') }}</option>
          <option value="portrait">{{ t('portrait') }}</option>
          <option value="landscape">{{ t('landscape') }}</option>
        </select>
      </label>
      <label>
        {{ t('perPage') }}
        <select id="perSheet" v-model.number="layout.perPage" :disabled="native">
          <option v-for="n in [1, 2, 4, 6, 9]" :key="n" :value="n">
            {{ t('imagesPerSheet', { count: n }) }}
          </option>
        </select>
      </label>
      <label>
        {{ t('margin') }}
        <input id="margin" v-model.number="layout.margin" type="number" min="0" max="50" />
      </label>
      <label>
        {{ t('fit') }}
        <select id="fit" v-model="layout.fit" :disabled="native">
          <option value="contain">{{ t('contain') }}</option>
          <option value="cover">{{ t('cover') }}</option>
        </select>
      </label>
    </div>
    <small>{{ t('photoHelp') }}</small>
    <ol id="photos">
      <li
        v-for="(item, i) in photos"
        :key="item.url"
        draggable="true"
        :class="{ target: target === i }"
        @dragstart="from = i"
        @dragend="from = target = -1"
        @dragover.prevent="target = from < 0 ? -1 : i"
        @dragleave="target = -1"
        @drop.prevent="drop($event, i)"
      >
        <img draggable="false" :src="item.url" alt="" />
        <span>{{ i + 1 }}. {{ item.file.name }}</span>
        <div class="row">
          <button :disabled="!i" @click="move(i, i - 1)">{{ t('earlier') }}</button>
          <button :disabled="i === photos.length - 1" @click="move(i, i + 1)">{{ t('later') }}</button>
          <button @click="remove(i)">{{ t('remove') }}</button>
        </div>
      </li>
    </ol>
    <div class="row">
      <button id="photoSort" @click="sort">{{ t('sort') }}</button>
      <div class="bar">
        <button id="photoOpen" @click="create(true)">{{ t('continue') }}</button>
        <button id="photoSave" @click="create(false)" class="main">{{ t('downloadPdf') }}</button>
      </div>
    </div>
  </section>
</template>
