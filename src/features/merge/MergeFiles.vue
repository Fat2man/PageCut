<script setup lang="ts">
import { t } from '@/locales'
import { useSettings } from '@/stores/settings'
import { ref } from 'vue'
import type { DocumentEntry } from '@/core/pdf/document'
import { useDocuments } from '@/stores/documents'
import { useEditor } from '@/stores/editor'

const docs = useDocuments(),
  editor = useEditor()
const dragging = ref(-1),
  target = ref(-1)
function move(i: number, j: number) {
  dragging.value = target.value = -1
  if (i < 0 || j < 0 || i === j || j >= docs.entries.length) return
  const next = [...docs.entries]
  next.splice(j, 0, ...next.splice(i, 1))
  docs.arrange(next)
}
function start(e: DragEvent, i: number) {
  dragging.value = i
  e.dataTransfer?.setData('application/x-pagecut-order', String(i))
}
function drop(e: DragEvent, i: number) {
  if (dragging.value < 0) return
  e.stopPropagation()
  move(dragging.value, i)
}
function change(entry: DocumentEntry, e: Event) {
  editor.anchor = null
  docs.select(entry, (e.target as HTMLInputElement).value)
}
function sort() {
  const names = new Intl.Collator(useSettings().language, { numeric: true, sensitivity: 'base' })
  docs.arrange([...docs.entries].sort((a, b) => names.compare(a.name, b.name)))
}
async function view(entry?: DocumentEntry) {
  if (entry) docs.activate(entry)
  else await docs.output('inspect')
  editor.expanded = true
  document.getElementById('tools')?.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <div id="merge">
    <div class="row" id="mergeBar">
      <small>{{ t('fileOrderHelp') }}</small>
      <button id="sort" @click="sort">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 4v16m-3-3 3 3 3-3M11 6h10M11 12h7M11 18h4" />
        </svg>
        {{ t('sort') }}
      </button>
    </div>
    <ol id="files" :aria-label="t('fileOrder')">
      <li
        v-for="(entry, i) in docs.entries"
        :key="entry.id"
        class="entry"
        :class="{ active: !docs.inspection && docs.active.id === entry.id, target: target === i }"
        @dragover.prevent="target = dragging >= 0 ? i : -1"
        @dragleave="target = -1"
        @drop.prevent="drop($event, i)"
      >
        <div
          class="grip"
          draggable="true"
          @dragstart="start($event, i)"
          @dragend="dragging = target = -1"
          :title="t('drag')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 5h.1M7 12h.1M7 19h.1M14 5h.1M14 12h.1M14 19h.1" />
          </svg>
          <span>{{ String(i + 1).padStart(2, '0') }}</span>
        </div>
        <div>
          <strong class="filename">{{ entry.name }}</strong>
          <small class="details">
            {{ t('filePages', { total: entry.total, count: entry.indices.length }) }}
          </small>
        </div>
        <div class="pageField">
          <input
            :value="entry.range"
            @input="change(entry, $event)"
            :aria-label="t('fileRange', { index: i + 1 })"
            :aria-invalid="!entry.indices.length"
            autocomplete="off"
            :placeholder="t('enterRange')"
          />
          <small class="issue">{{ entry.error || (entry.indices.length ? '' : t('needPage')) }}</small>
        </div>
        <div class="actions">
          <button
            class="view"
            :aria-pressed="!docs.inspection && docs.active.id === entry.id"
            @click="view(entry)"
          >
            {{ t('choosePages') }}
          </button>
          <button class="up" :disabled="!i" @click="move(i, i - 1)" :title="t('up')" :aria-label="t('up')">
            <svg viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7" /></svg>
          </button>
          <button
            class="down"
            :disabled="i === docs.entries.length - 1"
            @click="move(i, i + 1)"
            :title="t('down')"
            :aria-label="t('down')"
          >
            <svg viewBox="0 0 24 24"><path d="M12 4v16m-7-7 7 7 7-7" /></svg>
          </button>
          <button
            class="remove"
            @click="docs.arrange(docs.entries.filter((item) => item.id !== entry.id))"
            :title="t('remove')"
            :aria-label="t('remove')"
          >
            <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
          </button>
        </div>
      </li>
    </ol>
    <div class="row" id="mergeActions">
      <div class="options">
        <label for="mode">{{ t('mergeMode') }}</label>
        <select id="mode" v-model="docs.mode" @change="docs.inspection = null">
          <option value="sequence">{{ t('sequence') }}</option>
          <option value="blank">{{ t('blank') }}</option>
          <option value="alternate">{{ t('alternate') }}</option>
          <option value="reverseBack">{{ t('reverseBack') }}</option>
        </select>
      </div>
      <div class="actions">
        <button id="inspect" @click="view()" :disabled="!docs.summary.count">{{ t('inspect') }}</button>
        <button class="main" id="mergeSave" @click="docs.output('merge')" :disabled="!docs.summary.count">
          {{ t('mergeSave') }}
        </button>
      </div>
    </div>
    <small id="modeHint" :hidden="!['alternate', 'reverseBack'].includes(docs.mode)">
      {{ t('alternateHelp') }}
    </small>
    <div id="modeError" role="alert">{{ docs.summary.error }}</div>
  </div>
</template>
