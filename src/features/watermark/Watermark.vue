<script setup lang="ts">
import { t } from '@/locales'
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
          throw Error(t('stampInvalid'))
        if (kind.value === 'image') {
          if (!image.value) throw Error(t('chooseStamp'))
          options.image = await imageCanvas(image.value)
        } else if (!options.text.trim()) throw Error(t('enterStamp'))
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
        hint.value = t('stampPreview', { page: index + 1, count: indices.length, total: entry.total })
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
      notify(t('saved'))
    }
    if (action === 'restore') {
      Object.assign(settings, restoreTemplate())
      kind.value = 'text'
    }
    if (action === 'delete') {
      deleteTemplate()
      notify(t('deleted'))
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
    saveBlob(pdfBlob(bytes), safeStem(entry.name.replace(/\.pdf$/i, '')) + t('stampFile'))
    notify(t('stampReady'))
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
      <h2 id="stampHeading">{{ t('stamp') }}</h2>
      <button id="closeStamp" @click="ui.dialog = null">{{ t('close') }}</button>
    </div>
    <div class="stampBody">
      <div>
        <div class="fields" id="stampFields">
          <label>
            {{ t('stampRange') }}
            <input id="stampRange" v-model="range" />
          </label>
          <label>
            {{ t('type') }}
            <select id="stampKind" v-model="kind">
              <option value="text">{{ t('textStamp') }}</option>
              <option value="image">{{ t('imageStamp') }}</option>
            </select>
          </label>
          <label class="textField" v-show="kind === 'text'">
            {{ t('stampText') }}
            <input id="stampText" v-model="settings.text" maxlength="100" />
          </label>
          <label class="textField" v-show="kind === 'text'">
            {{ t('font') }}
            <select id="stampFont" v-model="settings.font">
              <option value="sans-serif">{{ t('sans') }}</option>
              <option value="serif">{{ t('serif') }}</option>
              <option value="monospace">{{ t('mono') }}</option>
            </select>
          </label>
          <label class="textField" v-show="kind === 'text'">
            {{ t('color') }}
            <input type="color" id="stampColor" v-model="settings.color" />
          </label>
          <label id="imageField" :hidden="kind !== 'image'">
            {{ t('imageFile') }}
            <span :title="image?.name">{{ image?.name || t('chooseImage') }}</span>
            <input
              id="stampImage"
              :aria-label="t('chooseImage')"
              @change="chooseImage"
              type="file"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
          <label>
            {{ t('placement') }}
            <select id="stampLayout" v-model="settings.layout">
              <option value="tile">{{ t('tile') }}</option>
              <option value="center">{{ t('center') }}</option>
              <option value="bottom">{{ t('bottom') }}</option>
            </select>
          </label>
          <label>
            <span id="sizeLabel">{{ kind === 'text' ? t('fontSize') : t('imageSize') }}</span>
            <input type="number" id="stampSize" v-model.number="settings.size" min="6" max="200" />
          </label>
          <label>
            {{ t('opacity') }}
            <input type="number" id="stampOpacity" v-model.number="settings.opacity" min="1" max="100" />
          </label>
          <label>
            {{ t('angle') }}
            <input type="number" id="stampAngle" v-model.number="settings.angle" min="-180" max="180" />
          </label>
        </div>
        <div class="bar">
          <button id="rememberStamp" :disabled="kind !== 'text'" @click="templateAction('save')">
            {{ t('remember') }}
          </button>
          <button id="restoreStamp" @click="templateAction('restore')">{{ t('restore') }}</button>
          <button id="forgetStamp" @click="templateAction('delete')">{{ t('forget') }}</button>
        </div>
        <small>{{ t('presetHint') }}</small>
      </div>
      <div id="stampView" ref="view"></div>
    </div>
    <small id="stampHint">{{ hint }}</small>
    <div class="feedback" id="stampStatus" :class="{ error }" role="status">{{ feedback }}</div>
    <div class="bar">
      <button id="stampSave" @click="save" :disabled="!snapshot || tasks.busy" class="main">
        {{ t('stampSave') }}
      </button>
    </div>
  </dialog>
</template>
