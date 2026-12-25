<script setup lang="ts">
import { ref } from 'vue'
import type { Launch } from '@/services/tools'
import { catalog } from '@/locales/zh-CN'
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
  <section id="start" :inert="tasks.busy" aria-label="工作台">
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
        <h1>本地 PDF 工具箱</h1>
        <p>将 PDF 或图片拖放到这里，开始处理文件。</p>
        <div class="openActions">
          <button id="choose" aria-keyshortcuts="Control+o Meta+o">
            <svg viewBox="0 0 24 24">
              <path d="M3 18V6q0-2 2-2h5l3 3h6q2 0 2 2v2M3 18l2-7h17l-2 8a2 2 0 0 1-2 1H5q-2 0-2-2Z" />
            </svg>
            打开文件
          </button>
          <button id="demo" @click.stop="docs.add([null])">
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path d="m10 8 6 4-6 4z" fill="currentColor" stroke="none" />
            </svg>
            试用示例
          </button>
        </div>
      </div>
    </div>
    <div class="catalogHead">
      <h2>全部工具</h2>
      <div id="views" role="group" aria-label="工具布局">
        <button
          aria-label="网格视图"
          title="网格视图"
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
          aria-label="列表视图"
          title="列表视图"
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
          <strong>{{ title }}</strong>
          <small>{{ detail }}</small>
        </span>
        <svg class="toolArrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11" /></svg>
      </button>
    </div>
  </section>
</template>
