<script setup lang="ts">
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
  const names = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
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
      <small>拖动序号调整顺序。每份文件可单独输入页码，如 1, 3-5。</small>
      <button id="sort" @click="sort">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 4v16m-3-3 3 3 3-3M11 6h10M11 12h7M11 18h4" />
        </svg>
        按文件名排序
      </button>
    </div>
    <ol id="files" aria-label="合并文件顺序">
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
          title="拖动排序"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 5h.1M7 12h.1M7 19h.1M14 5h.1M14 12h.1M14 19h.1" />
          </svg>
          <span>{{ String(i + 1).padStart(2, '0') }}</span>
        </div>
        <div>
          <strong class="filename">{{ entry.name }}</strong>
          <small class="details">共 {{ entry.total }} 页 · 已选 {{ entry.indices.length }} 页</small>
        </div>
        <div class="pageField">
          <input
            :value="entry.range"
            @input="change(entry, $event)"
            :aria-label="'第 ' + (i + 1) + ' 份 PDF 页码'"
            :aria-invalid="!entry.indices.length"
            autocomplete="off"
            placeholder="输入页码"
          />
          <small class="issue">{{ entry.error || (entry.indices.length ? '' : '请至少选择一页。') }}</small>
        </div>
        <div class="actions">
          <button
            class="view"
            :aria-pressed="!docs.inspection && docs.active.id === entry.id"
            @click="view(entry)"
          >
            预览选页
          </button>
          <button class="up" :disabled="!i" @click="move(i, i - 1)" title="上移" aria-label="上移">
            <svg viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7" /></svg>
          </button>
          <button
            class="down"
            :disabled="i === docs.entries.length - 1"
            @click="move(i, i + 1)"
            title="下移"
            aria-label="下移"
          >
            <svg viewBox="0 0 24 24"><path d="M12 4v16m-7-7 7 7 7-7" /></svg>
          </button>
          <button
            class="remove"
            @click="docs.arrange(docs.entries.filter((item) => item.id !== entry.id))"
            title="移除"
            aria-label="移除"
          >
            <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
          </button>
        </div>
      </li>
    </ol>
    <div class="row" id="mergeActions">
      <div class="options">
        <label for="mode">合并方式</label>
        <select id="mode" v-model="docs.mode" @change="docs.inspection = null">
          <option value="sequence">按文件顺序</option>
          <option value="blank">文件间插入空白页</option>
          <option value="alternate">正反面交叉</option>
          <option value="reverseBack">正反面交叉（背面倒序）</option>
        </select>
      </div>
      <div class="actions">
        <button id="inspect" @click="view()" :disabled="!docs.summary.count">预览合并结果</button>
        <button class="main" id="mergeSave" @click="docs.output('merge')" :disabled="!docs.summary.count">
          合并下载
        </button>
      </div>
    </div>
    <small id="modeHint" :hidden="!['alternate', 'reverseBack'].includes(docs.mode)">
      第一份为正面，第二份为背面。两份页数相同，或正面多一页。
    </small>
    <div id="modeError" role="alert">{{ docs.summary.error }}</div>
  </div>
</template>
