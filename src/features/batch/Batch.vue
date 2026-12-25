<script setup lang="ts">
import { computed, ref, reactive, shallowReactive, shallowRef, watch } from 'vue'
import { runQueue } from '@/core/task/queue'
import { vModal } from '@/app/modal'
import { Archive } from '@/services/archive'
import { saveBlob } from '@/services/download'
import { batchLabels, batchHints } from '@/locales/zh-CN'
import { message } from '@/core/task/manager'
import { batchFile, type BatchOptions } from './execute'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'

const docs = useDocuments(),
  ui = useSettings(),
  tasks = useTaskStore()

interface Job {
  status: string
  action?: string
  failed?: boolean
  files?: Map<string, Uint8Array>
}
const options = reactive<BatchOptions>({
  action: 'extract',
  rule: 'last',
  range: '',
  size: 1,
  text: '仅供内部使用',
  format: 'png',
  prefix: ''
})
const jobs = shallowRef<Job[]>([])
const hasRange = computed(() => ['extract', 'images', 'watermark'].includes(options.action))
const succeeded = computed(() => jobs.value.filter((job) => job.files).length)
const failed = computed(() => jobs.value.filter((job) => job.failed).length)
const feedback = ref(''),
  finished = ref(false)
function reset() {
  jobs.value = docs.entries.map(() => shallowReactive({ status: '等待处理' }))
  finished.value = false
  feedback.value = '共 ' + jobs.value.length + ' 份文件'
}
watch(
  () => options.action,
  (value) => {
    options.rule = value === 'extract' ? 'last' : 'all'
    reset()
  },
  { immediate: true }
)
watch(options, () => {
  if (finished.value) feedback.value = '参数已修改。下载仍使用上次结果，点击开始处理可全部重新生成。'
})

async function run(retry = false) {
  if (tasks.busy) return
  if (!retry) reset()
  const config = { ...options, text: options.text.trim(), prefix: options.prefix.trim() }
  try {
    const indices = jobs.value.flatMap((job, i) => (retry && !job.failed ? [] : [i]))
    await tasks.run('batch', (ctx) =>
      runQueue(
        indices,
        ctx,
        (index) => batchFile(docs.entries[index], index, config, ctx),
        (event) => {
          const job = jobs.value[event.index]
          if (event.phase === 'running') {
            job.action = batchLabels[config.action]
            job.status = '处理中…'
            job.failed = false
            feedback.value = '正在处理 ' + (event.index + 1) + ' / ' + jobs.value.length
          } else if (event.phase === 'done') {
            job.files = event.value.files
            job.status = '完成 · ' + (event.value.detail || job.files.size + ' 份')
          } else {
            job.status = event.phase === 'cancelled' ? '已停止' : message(event.error)
            job.failed = true
          }
        }
      )
    )
  } catch (e) {
    if (tasks.state.phase !== 'cancelled') {
      feedback.value = message(e)
      return
    }
  }
  finished.value = true
  feedback.value =
    (tasks.state.phase === 'cancelled' ? '已停止。' : '') +
    '成功 ' +
    succeeded.value +
    ' 份，失败 ' +
    failed.value +
    ' 份，未处理 ' +
    (jobs.value.length - succeeded.value - failed.value) +
    ' 份。'
}
function report() {
  const data = jobs.value.map((job, i) => ({
    文件: docs.entries[i].name,
    任务: job.action,
    结果: job.status,
    输出: job.files ? [...job.files.keys()] : []
  }))
  saveBlob(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    'PageCut-批量处理报告.json'
  )
}
function download() {
  try {
    const archive = new Archive()
    for (const { files } of jobs.value) if (files) for (const [name, bytes] of files) archive.add(name, bytes)
    saveBlob(archive.finish(), 'PageCut-批量处理.zip')
  } catch {
    feedback.value = '打包失败，请尝试减少文件数量。'
  }
}
</script>

<template>
  <dialog
    id="batch"
    v-modal
    @cancel.prevent="!tasks.busy && (ui.dialog = null)"
    class="toolDialog"
    aria-labelledby="batchHeading"
  >
    <div class="row">
      <h2 id="batchHeading">批量处理</h2>
      <button id="closeBatch" @click="ui.dialog = null" :disabled="tasks.busy">关闭</button>
    </div>
    <div class="fields" id="batchFields" :inert="tasks.busy">
      <label>
        处理任务
        <select id="batchAction" v-model="options.action">
          <option v-for="(label, id) in batchLabels" :key="id" :value="id">{{ label }}</option>
        </select>
      </label>
      <label id="batchScope" :hidden="!hasRange">
        应用范围
        <select id="batchRule" v-model="options.rule">
          <option value="last">最后一页</option>
          <option value="first">第一页</option>
          <option value="all">全部页</option>
          <option value="odd">奇数页</option>
          <option value="even">偶数页</option>
          <option value="current">各文件所选页</option>
          <option value="range">指定页码</option>
        </select>
      </label>
      <label id="batchRangeLabel" :hidden="!hasRange || options.rule !== 'range'">
        统一页码
        <input id="batchRange" v-model="options.range" placeholder="如 1,3-5" />
      </label>
      <label id="batchSizeLabel" :hidden="options.action !== 'split'">
        每份页数
        <input type="number" id="batchSize" v-model.number="options.size" min="1" />
      </label>
      <label id="batchTextLabel" :hidden="options.action !== 'watermark'">
        平铺水印文字
        <input id="batchText" v-model="options.text" maxlength="100" />
      </label>
      <label id="batchFormatLabel" :hidden="options.action !== 'images'">
        图片格式
        <select id="batchFormat" v-model="options.format">
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label>
        统一前缀（可选）
        <input id="batchPrefix" v-model="options.prefix" maxlength="48" placeholder="默认保留原名" />
      </label>
    </div>
    <small id="batchHint">{{ batchHints[options.action] }} {{ docs.issues }}</small>
    <ol id="batchList">
      <li v-for="(job, i) in jobs" :key="i" :class="{ failed: job.failed }">
        <span>{{ docs.entries[i].name }}</span>
        <span>{{ job.status }}</span>
      </li>
    </ol>
    <progress id="batchProgress" :value="succeeded + failed" :max="jobs.length"></progress>
    <div id="batchStatus" :class="{ error: failed > 0 }" role="status" class="feedback">{{ feedback }}</div>
    <div class="bar">
      <button id="batchReport" @click="report" :disabled="!finished || tasks.busy">结果报告</button>
      <button id="retryBatch" @click="run(true)" :hidden="!failed" :disabled="tasks.busy">重试失败项</button>
      <button id="stopBatch" @click="tasks.cancel()" :hidden="!tasks.busy">停止处理</button>
      <button id="runBatch" @click="run()" :disabled="tasks.busy">开始处理</button>
      <button id="batchSave" @click="download" :disabled="!succeeded || tasks.busy" class="main">
        下载 ZIP
      </button>
    </div>
    <small>结果仅在当前窗口中保留，关闭前请下载。重试只重新处理失败的文件。</small>
  </dialog>
</template>
