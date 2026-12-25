<script setup lang="ts">
import { t } from '@/locales'
import { computed, ref } from 'vue'
import PagePreview from '@/components/preview/PagePreview.vue'
import MergeFiles from '@/features/merge/MergeFiles.vue'
import Selection from '@/features/organize/Selection.vue'
import Split from '@/features/split/Split.vue'
import StatusMessage from '@/components/StatusMessage.vue'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import { useEditor } from '@/stores/editor'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore(),
  editor = useEditor()

const emit = defineEmits<{ add: []; reset: []; files: [items: File[]] }>()
const over = ref(false)
const count = computed(() =>
  !docs.merging
    ? docs.active.total === 1
      ? t('totalPage')
      : t('totalPages', { count: docs.active.total })
    : docs.summary.count
      ? t('mergedTotal', { count: docs.summary.count })
      : t('checkMerge')
)
function drop(e: DragEvent) {
  over.value = false
  if (!tasks.busy && e.dataTransfer?.files.length) emit('files', [...e.dataTransfer.files])
}
function switchTask(split: boolean) {
  editor.splitting = split
  editor.anchor = null
  ui.notify()
  if (!split) editor.locate(docs.active.indices[0] ?? 0)
}
</script>

<template>
  <section
    id="edit"
    :inert="tasks.busy"
    :aria-busy="tasks.busy"
    :class="{ over }"
    @dragover.prevent="over = !!$event.dataTransfer?.types.includes('Files')"
    @dragleave="over = false"
    @drop.prevent="drop"
  >
    <div class="row" id="fileHeader">
      <div class="fileMeta">
        <span class="fileType">PDF</span>
        <div>
          <strong id="name">
            {{ docs.merging ? t('pdfCount', { count: docs.entries.length }) : docs.active.name }}
          </strong>
          <small id="count">{{ count }}</small>
        </div>
      </div>
      <div class="actions">
        <button id="add" @click="emit('add')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {{ t('add') }}
        </button>
        <button id="batchButton" @click="ui.dialog = 'batchButton'">{{ t('batch') }}</button>
        <button id="change" @click="emit('reset')">{{ docs.merging ? t('restart') : t('change') }}</button>
      </div>
    </div>
    <div id="issues" role="alert">{{ docs.issues }}</div>
    <MergeFiles v-if="docs.merging" />
    <div v-else class="inspector" role="region" :aria-label="t('pageActions')">
      <div id="tasks" role="group" :aria-label="t('singleActions')">
        <button id="extractTab" :aria-pressed="!editor.splitting" @click="switchTask(false)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="3" width="13" height="16" rx="2" />
            <path d="M8 8h5M8 12h3M9 22h9a2 2 0 0 0 2-2V7" />
          </svg>
          {{ t('extract') }}
        </button>
        <button id="splitTab" :aria-pressed="editor.splitting" @click="switchTask(true)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="6" cy="6" r="3" />
            <circle cx="6" cy="18" r="3" />
            <path d="m8 8 12 12M8 16 20 4" />
          </svg>
          {{ t('split') }}
        </button>
      </div>
      <Split :key="docs.active.id" :hidden="!editor.splitting" />
      <Selection :hidden="editor.splitting" />
      <StatusMessage :error="!editor.splitting ? docs.active.error : ''" />
    </div>
    <StatusMessage v-if="docs.merging" />
    <PagePreview />
  </section>
</template>
