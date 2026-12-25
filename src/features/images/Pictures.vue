<script setup lang="ts">
import { computed, ref, shallowRef, reactive, onBeforeUnmount } from 'vue'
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
    a.file.name.localeCompare(b.file.name, 'zh-CN', { numeric: true })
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
    ui.notify(failed.length ? '无法添加：' + failed.join('、') : '', !!failed.length)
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
    const file = new File([toBuffer(bytes)], '图片合成.pdf', { type: 'application/pdf' })
    if (open) {
      if (await docs.add([file], true)) clear()
    } else {
      saveBlob(file, file.name)
      ui.notify('已生成 ' + count.value + ' 页 PDF。')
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
  <section
    id="pictures"
    :hidden="!ui.photos"
    :inert="tasks.busy"
    @dragover.prevent
    @drop.prevent="add(Array.from($event.dataTransfer?.files ?? []))"
    class="panel"
  >
    <div class="row">
      <strong id="photoCount">{{ photos.length }} 张图片 · 共 {{ count }} 页</strong>
      <div class="bar">
        <button id="morePhotos" @click="choose">添加图片</button>
        <button id="leavePhotos" @click="clear">返回首页</button>
      </div>
    </div>
    <div class="fields">
      <label>
        纸张
        <select id="paper" v-model="layout.paper">
          <option>A4</option>
          <option>A3</option>
          <option value="native">原图尺寸</option>
        </select>
      </label>
      <label>
        方向
        <select id="direction" v-model="layout.direction" :disabled="native">
          <option value="auto">自动</option>
          <option value="portrait">纵向</option>
          <option value="landscape">横向</option>
        </select>
      </label>
      <label>
        每页图片
        <select id="perSheet" v-model.number="layout.perPage" :disabled="native">
          <option value="1">1 张</option>
          <option value="2">2 张</option>
          <option value="4">4 张</option>
          <option value="6">6 张</option>
          <option value="9">9 张</option>
        </select>
      </label>
      <label>
        四周边距（毫米）
        <input id="margin" v-model.number="layout.margin" type="number" min="0" max="50" />
      </label>
      <label>
        适应方式
        <select id="fit" v-model="layout.fit" :disabled="native">
          <option value="contain">完整显示</option>
          <option value="cover">填满并裁剪</option>
        </select>
      </label>
    </div>
    <small>可拖入 PNG、JPG、WebP，拖动图片调整顺序。原图尺寸按每像素 1 磅单张排版。</small>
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
          <button :disabled="!i" @click="move(i, i - 1)">前移</button>
          <button :disabled="i === photos.length - 1" @click="move(i, i + 1)">后移</button>
          <button @click="remove(i)">移除</button>
        </div>
      </li>
    </ol>
    <div class="row">
      <button id="photoSort" @click="sort">按文件名排序</button>
      <div class="bar">
        <button id="photoOpen" @click="create(true)">生成后继续编辑</button>
        <button id="photoSave" @click="create(false)" class="main">下载 PDF</button>
      </div>
    </div>
  </section>
</template>
