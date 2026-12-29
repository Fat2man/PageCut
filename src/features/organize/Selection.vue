<script setup lang="ts">
import { t } from '@/locales'
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import { useEditor } from '@/stores/editor'

const docs = useDocuments(),
  ui = useSettings(),
  editor = useEditor()
const input = ref<HTMLInputElement>()
const count = computed(() => docs.active.indices.length)
onMounted(() => input.value?.focus({ preventScroll: true }))
function change(e: Event) {
  editor.anchor = null
  docs.select(docs.active, (e.target as HTMLInputElement).value)
}
const tasks = useTaskStore()
function shortcut(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    e.altKey ||
    tasks.busy ||
    editor.splitting ||
    ui.dialog ||
    document.querySelector('dialog[open]') ||
    document.body.classList.contains('moving')
  )
    return
  if (
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable || e.target.closest('input,select,textarea'))
  )
    return
  const key = e.key.toLowerCase()
  const command = e.ctrlKey || e.metaKey
  if (command && (key === 'z' || key === 'y')) {
    e.preventDefault()
    const redo = key === 'y' || e.shiftKey
    if (!e.repeat && (redo ? docs.active.future : docs.active.history).length)
      docs.edit(redo ? 'redo' : 'undo')
  } else if (command && !e.shiftKey && key === 'a') {
    e.preventDefault()
    editor.anchor = null
    docs.quick('all')
  } else if (!command && !e.shiftKey && key === 'delete' && count.value && !e.repeat) {
    e.preventDefault()
    docs.edit('delete')
  }
}
onMounted(() => window.addEventListener('keydown', shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut))
</script>

<template>
  <form id="form" @submit.prevent="docs.output('selection')">
    <label for="range">
      {{ t('range') }}
      <span id="selectedCount">{{ t('selected', { count, total: docs.active.total }) }}</span>
    </label>
    <input
      id="range"
      ref="input"
      :value="docs.active.range"
      @input="change"
      :placeholder="t('rangeExample')"
      autocomplete="off"
      aria-describedby="hint"
    />
    <small id="hint">{{ t('rangeHint') }}</small>
    <button class="main" id="save" :disabled="!count">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
      <span id="saveLabel">
        {{ count ? (count === 1 ? t('onePdf') : t('selectedPdf', { count })) : t('downloadPdf') }}
      </span>
    </button>
    <div id="editPages" class="bar">
      <button type="button" id="turnLeft" :disabled="!count" @click="docs.edit(-90)">
        <svg viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" /></svg>
        {{ t('left') }}
      </button>
      <button type="button" id="turnRight" :disabled="!count" @click="docs.edit(90)">
        <svg viewBox="0 0 24 24"><path d="M21 4v6h-6M21 10a9 9 0 1 0-2 8" /></svg>
        {{ t('right') }}
      </button>
      <button
        type="button"
        id="removePages"
        style="grid-column: 1/-1"
        :disabled="!count"
        @click="docs.edit('delete')"
      >
        <svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></svg>
        {{ t('removePages') }}
      </button>
      <button
        type="button"
        id="undoEdit"
        aria-keyshortcuts="Control+z Meta+z"
        :disabled="!docs.active.history.length"
        @click="docs.edit('undo')"
      >
        <svg viewBox="0 0 24 24"><path d="m8 5-5 5 5 5M3 10h11a6 6 0 0 1 0 12h-2" /></svg>
        {{ t('undo') }}
      </button>
      <button
        type="button"
        id="redoEdit"
        aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z"
        :disabled="!docs.active.future.length"
        @click="docs.edit('redo')"
      >
        <svg viewBox="0 0 24 24"><path d="m16 5 5 5-5 5M21 10H10a6 6 0 0 0 0 12h2" /></svg>
        {{ t('redo') }}
      </button>
      <button type="button" id="toImages" @click="ui.dialog = 'toImages'">
        <svg viewBox="0 0 24 24">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="15" cy="9" r="2" />
          <path d="m3 17 6-6 10 10" />
        </svg>
        {{ t('images') }}
      </button>
      <button type="button" id="toStamp" @click="ui.dialog = 'toStamp'">
        <svg viewBox="0 0 24 24"><path d="M12 2C10 5 5 11 5 15a7 7 0 0 0 14 0C19 11 14 5 12 2Z" /></svg>
        {{ t('stamp') }}
      </button>
      <button type="button" id="officeNumbers" @click="ui.dialog = 'officeNumbers'">
        {{ t('officeNumbers') }}
      </button>
      <button type="button" id="officeTextExtract" @click="ui.dialog = 'officeTextExtract'">
        {{ t('officeTextExtract') }}
      </button>
      <button type="button" id="officeBlanks" @click="ui.dialog = 'officeBlanks'">
        {{ t('officeBlanks') }}
      </button>
      <button type="button" id="officeCrop" @click="ui.dialog = 'officeCrop'">{{ t('officeCrop') }}</button>
      <button type="button" id="officeOptimize" @click="ui.dialog = 'officeOptimize'">
        {{ t('officeOptimize') }}
      </button>
      <button type="button" id="officeSign" @click="ui.dialog = 'officeSign'">{{ t('officeSign') }}</button>
      <button type="button" id="officeReceipts" @click="ui.dialog = 'officeReceipts'">
        {{ t('officeReceipts') }}
      </button>
      <button type="button" id="officeProtect" @click="ui.dialog = 'officeProtect'">
        {{ t('officeProtect') }}
      </button>
      <button
        v-if="docs.active.unlocked && !docs.active.history.length"
        type="button"
        id="downloadUnlocked"
        style="grid-column: 1/-1"
        @click="docs.output('whole')"
      >
        {{ t('unlockDownload') }}
      </button>
      <button type="button" id="whole" :hidden="!docs.active.history.length" @click="docs.output('whole')">
        {{ t('whole') }}
      </button>
    </div>
  </form>
</template>
