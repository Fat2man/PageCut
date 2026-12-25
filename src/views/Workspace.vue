<script setup lang="ts">
import { t } from '@/locales'
import { ref } from 'vue'
import type { Launch } from '@/services/tools'
import { catalog } from '@/locales/catalog'
import folder from '@/assets/folder.svg?raw'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore()
const over = ref(false)
const emit = defineEmits<{ choose: [tool?: Launch]; files: [items: File[]] }>()
function drop(e: DragEvent) {
  over.value = false
  if (e.dataTransfer && !tasks.busy) emit('files', [...e.dataTransfer.files])
}
</script>

<template>
  <section id="start" :inert="tasks.busy" :aria-label="t('workspace')">
    <div
      id="drop"
      :class="{ over }"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="drop"
      @click="emit('choose')"
    >
      <div class="blueprint" aria-hidden="true"></div>
      <span style="display: contents" v-html="folder"></span>
      <div class="welcome">
        <h1>{{ t('homeTitle') }}</h1>
        <p>{{ t('drop') }}</p>
        <div class="openActions">
          <button id="choose" aria-keyshortcuts="Control+o Meta+o">
            <svg viewBox="0 0 24 24">
              <path d="M3 18V6q0-2 2-2h5l3 3h6q2 0 2 2v2M3 18l2-7h17l-2 8a2 2 0 0 1-2 1H5q-2 0-2-2Z" />
            </svg>
            {{ t('open') }}
          </button>
          <button id="demo" @click.stop="docs.add([null])">
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path d="m10 8 6 4-6 4z" fill="currentColor" stroke="none" />
            </svg>
            {{ t('demo') }}
          </button>
        </div>
      </div>
    </div>
    <div class="catalogHead">
      <h2>{{ t('allTools') }}</h2>
      <div id="views" role="group" :aria-label="t('layout')">
        <button
          :aria-label="t('grid')"
          :title="t('grid')"
          data-layout="grid"
          :aria-pressed="ui.layout === 'grid'"
          @click="ui.layout = 'grid'"
        >
          <svg viewBox="0 0 24 24">
            <rect x="4" y="4" width="6" height="6" rx="1" />
            <rect x="14" y="4" width="6" height="6" rx="1" />
            <rect x="4" y="14" width="6" height="6" rx="1" />
            <rect x="14" y="14" width="6" height="6" rx="1" />
          </svg>
        </button>
        <button
          :aria-label="t('list')"
          :title="t('list')"
          data-layout="list"
          :aria-pressed="ui.layout === 'list'"
          @click="ui.layout = 'list'"
        >
          <svg viewBox="0 0 24 24"><path d="M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11" /></svg>
        </button>
      </div>
    </div>
    <div id="catalog" :class="{ asList: ui.layout === 'list' }">
      <button
        v-for="[action, title, detail, color, icon] in catalog"
        :key="action"
        class="tool"
        :class="color"
        :id="action === 'imageChoose' ? action : undefined"
        :data-open="action"
        @click="emit('choose', action)"
      >
        <span class="toolIcon"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="icon"></svg></span>
        <span class="toolLabel">
          <strong>{{ t(title) }}</strong>
          <small>{{ t(detail) }}</small>
        </span>
        <svg class="toolArrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11" /></svg>
      </button>
    </div>
  </section>
</template>
