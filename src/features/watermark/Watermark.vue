<script setup lang="ts">
import { ref, reactive, shallowRef, watch } from 'vue'
import { vModal } from '@/app/modal'
import { tools } from '@/services/tools'
import { saveBlob, pdfBlob } from '@/services/download'
import { safeStem } from '@/services/naming'
import { saveTemplate, restoreTemplate, deleteTemplate } from '@/services/templates'
import { defaultStamp, stampLayer, pageBox, type Stamp } from '@/core/pdf/watermark'
import { imageCanvas, makeCanvas } from '@/core/image/canvas'
import { renderPage } from '@/core/image/export'
import { selection, fullRange } from '@/core/pdf/selection'
import { message } from '@/core/task/manager'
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
const settings = reactive(defaultStamp())
const kind = ref('text'),
  image = shallowRef<File>()
const view = ref<HTMLElement>(),
  hint = ref(''),
  feedback = ref(''),
  error = ref(false)
const snapshot = shallowRef<{ settings: Stamp; indices: number[] }>()
let cached: { index: number; canvas: HTMLCanvasElement } | undefined

function chooseImage(e: Event) {
  image.value = (e.target as HTMLInputElement).files?.[0]
}
function notify(text: string, failed = false) {
  feedback.value = text
  error.value = failed
}

// 预览失效时先禁用保存。只有最后一次成功绘制的参数快照可以用于导出。
watch(
  [range, kind, image, settings],
  (_, __, cleanup) => {
    let stale = false
    snapshot.value = undefined
    const timer = setTimeout(async () => {
      try {
        const indices = selection(range.value, entry.total)
        const options: Stamp = { ...settings }
        if (
          options.size < 6 ||
          options.size > 200 ||
          options.opacity < 1 ||
          options.opacity > 100 ||
          Math.abs(options.angle) > 180 ||
          ![options.size, options.opacity, options.angle].every(Number.isInteger)
        )
          throw Error('请检查字号、角度与不透明度。')
        if (kind.value === 'image') {
          if (!image.value) throw Error('请选择水印图片。')
          options.image = await imageCanvas(image.value)
        } else if (!options.text.trim()) throw Error('请输入水印文字。')
        const index = indices[0]
        const box = pageBox(entry.source.getPage(index))
        const base =
          cached?.index === index
            ? cached.canvas
            : await renderPage(await rendered(), index, 720 / Math.max(box.width, box.height))
        if (stale) return
        cached = { index, canvas: base }
        const layer = stampLayer(box, options)
        const canvas = makeCanvas(base.width, base.height)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(base, 0, 0)
        ctx.drawImage(layer, 0, 0, base.width, base.height)
        view.value!.replaceChildren(canvas)
        hint.value =
          '预览第 ' +
          (index + 1) +
          ' 页 · 已选 ' +
          indices.length +
          ' 页添加水印，导出保留全部 ' +
          entry.total +
          ' 页。'
        snapshot.value = { settings: options, indices }
        notify('')
      } catch (e) {
        if (stale) return
        view.value?.replaceChildren()
        hint.value = ''
        notify(message(e), true)
      }
    }, 120)
    cleanup(() => {
      stale = true
      clearTimeout(timer)
    })
  },
  { immediate: true }
)
function templateAction(action: string) {
  try {
    if (action === 'save') {
      saveTemplate(settings)
      notify('已保存文字模板。')
    }
    if (action === 'restore') {
      Object.assign(settings, restoreTemplate())
      kind.value = 'text'
    }
    if (action === 'delete') {
      deleteTemplate()
      notify('已删除模板。')
    }
  } catch (e) {
    notify(message(e), true)
  }
}
async function save() {
  const current = snapshot.value
  if (!current || tasks.busy) return
  try {
    const bytes = await tasks.run('watermark', (ctx) =>
      tools.watermark.execute(entry.source, current.indices, current.settings, ctx.signal)
    )
    saveBlob(pdfBlob(bytes), safeStem(entry.name.replace(/\.pdf$/i, '')) + '_水印.pdf')
    notify('已生成带水印的 PDF。')
  } catch (e) {
    notify(message(e), true)
  }
}
</script>

<template>
  <dialog
    class="toolDialog"
    id="stamp"
    v-modal
    @cancel.prevent="!tasks.busy && (ui.dialog = null)"
    :inert="tasks.busy"
    aria-labelledby="stampHeading"
  >
    <div class="row">
      <h2 id="stampHeading">添加水印</h2>
      <button id="closeStamp" @click="ui.dialog = null">关闭</button>
    </div>
    <div class="stampBody">
      <div>
        <div class="fields" id="stampFields">
          <label>
            应用页码
            <input id="stampRange" v-model="range" />
          </label>
          <label>
            类型
            <select id="stampKind" v-model="kind">
              <option value="text">文字水印</option>
              <option value="image">图片水印</option>
            </select>
          </label>
          <label class="textField" v-show="kind === 'text'">
            水印文字
            <input id="stampText" v-model="settings.text" maxlength="100" />
          </label>
          <label class="textField" v-show="kind === 'text'">
            字体
            <select id="stampFont" v-model="settings.font">
              <option value="sans-serif">黑体</option>
              <option value="serif">宋体</option>
              <option value="monospace">等宽</option>
            </select>
          </label>
          <label class="textField" v-show="kind === 'text'">
            颜色
            <input type="color" id="stampColor" v-model="settings.color" />
          </label>
          <label id="imageField" :hidden="kind !== 'image'">
            图片文件
            <input
              id="stampImage"
              @change="chooseImage"
              type="file"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
          <label>
            排布
            <select id="stampLayout" v-model="settings.layout">
              <option value="tile">平铺</option>
              <option value="center">居中</option>
              <option value="bottom">右下角</option>
            </select>
          </label>
          <label>
            <span id="sizeLabel">{{ kind === 'text' ? '字号（磅）' : '图片大小（6–200）' }}</span>
            <input type="number" id="stampSize" v-model.number="settings.size" min="6" max="200" />
          </label>
          <label>
            不透明度（%）
            <input type="number" id="stampOpacity" v-model.number="settings.opacity" min="1" max="100" />
          </label>
          <label>
            角度（°）
            <input type="number" id="stampAngle" v-model.number="settings.angle" min="-180" max="180" />
          </label>
        </div>
        <div class="bar">
          <button id="rememberStamp" :disabled="kind !== 'text'" @click="templateAction('save')">
            保存文字模板
          </button>
          <button id="restoreStamp" @click="templateAction('restore')">读取模板</button>
          <button id="forgetStamp" @click="templateAction('delete')">删除模板</button>
        </div>
        <small>模板只保存在本浏览器，包含水印文字和样式。水印不能替代脱敏。</small>
      </div>
      <div id="stampView" ref="view"></div>
    </div>
    <small id="stampHint">{{ hint }}</small>
    <div class="feedback" id="stampStatus" :class="{ error }" role="status">{{ feedback }}</div>
    <div class="bar">
      <button id="stampSave" @click="save" :disabled="!snapshot || tasks.busy" class="main">
        下载带水印的 PDF
      </button>
    </div>
  </dialog>
</template>
