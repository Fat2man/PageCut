<script setup lang="ts">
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
  error.value = false
  try {
    const pages = selection(range.value, entry.total)
    if (copy && (pages.length !== 1 || format.value !== 'png'))
      throw Error('复制时请选择一页并使用 PNG 格式。')
    if (format.value !== 'png' && !(quality.value >= 1 && quality.value <= 100))
      throw Error('图片质量须在 1 至 100 之间。')
    const prefix = safeStem(entry.name.replace(/\.pdf$/i, ''))
    const long = layout.value === 'long'
    await tasks.run('imageExport', async (ctx) => {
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
                throw Error('浏览器不允许复制图片，请使用导出图片。')
              }
            } else if (archive) archive.add(name, new Uint8Array(await blob.arrayBuffer()))
            else saveBlob(blob, name)
          }
        )
        if (archive) saveBlob(archive.finish(), prefix + '_图片.zip')
      } catch (e) {
        archive?.cancel()
        throw e
      }
    })
    feedback.value = copy ? '已复制到剪贴板。' : '导出完成，请查看浏览器下载记录。'
  } catch (e) {
    feedback.value = message(e)
    error.value = true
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
      <h2 id="exportTitle">PDF 转图片</h2>
      <button id="closeImages" :disabled="tasks.busy" @click="ui.dialog = null">关闭</button>
    </div>
    <div class="fields" :inert="tasks.busy">
      <label>
        导出页码
        <input id="imageRange" v-model="range" />
      </label>
      <label>
        图片格式
        <select id="imageFormat" v-model="format">
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label>
        分辨率
        <select id="imageDpi" v-model.number="dpi">
          <option>72</option>
          <option>144</option>
          <option>200</option>
          <option>300</option>
        </select>
      </label>
      <label>
        质量（%）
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
        导出方式
        <select id="imageLayout" v-model="layout">
          <option value="pages">每页一张</option>
          <option value="long">纵向拼接长图</option>
        </select>
      </label>
    </div>
    <small>按页码顺序导出。多张图片将打包为 ZIP，PNG 使用无损编码。复制仅支持单页 PNG。</small>
    <div id="imageStatus" :class="{ error }" class="feedback" role="status">
      {{ tasks.busy ? '正在转换 ' + tasks.state.completed + ' / ' + tasks.state.total : feedback }}
    </div>
    <div class="bar">
      <button id="copyImage" @click="run(true)" :disabled="tasks.busy">复制单页</button>
      <button id="exportImage" @click="run(false)" :disabled="tasks.busy" class="main">导出图片</button>
    </div>
  </dialog>
</template>
