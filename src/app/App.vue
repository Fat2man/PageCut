<script setup lang="ts">
import { t } from '@/locales'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { providePreviewDocument } from '@/composables/usePreviewDocument'
import InstallApp from '@/components/InstallApp.vue'
import ThemePicker from '@/components/ThemePicker.vue'
import Workspace from '@/views/Workspace.vue'
import Editor from '@/views/Editor.vue'
import Pictures from '@/features/images/Pictures.vue'
import HelpDialogs from '@/components/HelpDialogs.vue'
import StatusMessage from '@/components/StatusMessage.vue'
import Batch from '@/features/batch/Batch.vue'
import ImageExport from '@/features/images/ImageExport.vue'
import Numbers from '@/features/office/Numbers.vue'
import TextExtract from '@/features/office/TextExtract.vue'
import Blanks from '@/features/office/Blanks.vue'
import Crop from '@/features/office/Crop.vue'
import Optimize from '@/features/office/Optimize.vue'
import Sign from '@/features/office/Sign.vue'
import Receipts from '@/features/office/Receipts.vue'
import Unlock from '@/features/office/Unlock.vue'
import Protect from '@/features/office/Protect.vue'
import Watermark from '@/features/watermark/Watermark.vue'
import logo from '@/assets/logo.svg?raw'
import { launchers, type Launch } from '@/services/tools'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import { useEditor } from '@/stores/editor'

providePreviewDocument()
const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore(),
  editor = useEditor()

const file = ref<HTMLInputElement>()
const unlock = ref<InstanceType<typeof Unlock>>()
const pictures = ref<InstanceType<typeof Pictures>>()
const home = computed(() => !ui.photos && !docs.entries.length)
const title = computed(() =>
  home.value
    ? t('homeTitle')
    : ui.photos
      ? t('compose')
      : docs.merging
        ? t('merge')
        : editor.splitting
          ? t('split')
          : t('extractTitle')
)
let requested: Launch | undefined
function choose(tool?: Launch) {
  if (tasks.busy) return
  if (tool && launchers[tool] === 'compose') return pictures.value?.choose()
  requested = tool
  const input = file.value!
  input.multiple = !tool || tool === 'batchButton' || tool === 'merge'
  input.accept =
    !tool && home.value ? '.pdf,application/pdf,image/png,image/jpeg,image/webp' : '.pdf,application/pdf'
  input.click()
}
function clearPicker() {
  requested = undefined
  if (file.value) {
    file.value.value = ''
    file.value.multiple = true
  }
}
async function open(files: File[], tool?: Launch) {
  if (!files.length || tasks.busy) return
  if (!tool && home.value && files.some((f) => f.type.startsWith('image/'))) {
    if (files.every((f) => f.type.startsWith('image/'))) return pictures.value?.add(files)
    return ui.notify(t('mixedFiles'), true)
  }
  if (!(await docs.add(files, false, unlock.value?.ask))) return
  editor.splitting = tool === 'splitTab'
  editor.expanded = true
  if (tool === 'merge' && !docs.merging) ui.notify(t('mergeMore'))
  if (tool === 'organize') ui.notify(t('organizeIntro'))
  if (tool === 'toStamp' || tool === 'toImages' || tool === 'batchButton') ui.dialog = tool
}
function picked() {
  const files = Array.from(file.value!.files ?? [])
  const tool = requested
  clearPicker()
  open(files, tool)
}
function reset() {
  if (tasks.busy) return
  ui.dialog = null
  pictures.value?.clear()
  docs.reset()
  editor.reset()
  clearPicker()
}
function goHome() {
  if (!tasks.busy && !home.value) ui.dialog = 'leave'
  else document.getElementById('choose')?.focus()
}
function keyboard(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o' && home.value && !ui.dialog && !tasks.busy) {
    e.preventDefault()
    choose()
  }
}
function prevent(e: DragEvent) {
  e.preventDefault()
}
onMounted(() => {
  window.addEventListener('keydown', keyboard)
  window.addEventListener('drop', prevent)
  window.addEventListener('dragover', prevent)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('drop', prevent)
  window.removeEventListener('dragover', prevent)
})
</script>

<template>
  <a class="skip" href="#workspace">{{ t('skip') }}</a>
  <header>
    <div class="topbar">
      <div class="brand">
        <span style="display: contents" v-html="logo"></span>
        PageCut
      </div>
      <nav :aria-label="t('breadcrumb')">
        <span class="divider"></span>
        <button id="home" @click="goHome">
          <svg viewBox="0 0 24 24">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          {{ t('workspace') }}
        </button>
        <h1 id="title">{{ title }}</h1>
      </nav>
      <div class="utilities">
        <span class="local">
          <i></i>
          {{ t('local') }}
        </span>
        <span class="divider"></span>
        <ThemePicker />
        <label class="languagePicker">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <ellipse cx="12" cy="12" rx="4" ry="9" />
            <path d="M3 12h18" />
          </svg>
          <select id="language" v-model="ui.language" :aria-label="t('language')" :disabled="tasks.busy">
            <option lang="en" value="en-US">English</option>
            <option lang="zh-CN" value="zh-CN">简体中文</option>
          </select>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
        </label>
        <button id="keys" @click="ui.dialog = 'keys'" :aria-label="t('keys')" :title="t('keys')">
          <svg viewBox="0 0 24 24">
            <rect x="2" y="5" width="20" height="14" rx="3" />
            <path d="M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8" />
          </svg>
        </button>
        <button id="help" @click="ui.dialog = 'help'">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01" />
          </svg>
          {{ t('help') }}
        </button>
      </div>
    </div>
  </header>
  <InstallApp :idle="home && !tasks.busy && !ui.dialog"/>
  <main id="workspace" :class="{ editing: !home }" tabindex="-1">
    <input
      hidden
      type="file"
      multiple
      accept=".pdf,application/pdf"
      id="file"
      ref="file"
      @cancel="clearPicker"
      @change="picked"
    />
    <Workspace v-if="home" @choose="choose" @files="open" />
    <Pictures ref="pictures" />
    <Editor v-if="docs.entries.length" @add="choose()" @reset="reset" @files="open" />
    <StatusMessage v-else />
  </main>
  <footer>
    <div class="footbar">
      <span>
        <svg viewBox="0 0 24 24">
          <rect x="5" y="10" width="14" height="11" rx="3" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </svg>
        {{ t('privacy') }}
      </span>
      <button id="license" @click="ui.dialog = 'license'">{{ t('license') }}</button>
    </div>
  </footer>
  <HelpDialogs @reset="reset" />
  <Batch v-if="ui.dialog === 'batchButton'" />
  <ImageExport v-if="ui.dialog === 'toImages'" />
  <Numbers v-if="ui.dialog === 'officeNumbers'" />
  <TextExtract v-if="ui.dialog === 'officeTextExtract'" />
  <Blanks v-if="ui.dialog === 'officeBlanks'" />
  <Crop v-if="ui.dialog === 'officeCrop'" />
  <Optimize v-if="ui.dialog === 'officeOptimize'" />
  <Sign v-if="ui.dialog === 'officeSign'" />
  <Receipts v-if="ui.dialog === 'officeReceipts'" />
  <Unlock ref="unlock" />
  <Protect v-if="ui.dialog === 'officeProtect'" />
  <Watermark v-if="ui.dialog === 'toStamp'" />
</template>
