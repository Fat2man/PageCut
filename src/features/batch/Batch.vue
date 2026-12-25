<script setup lang="ts">
import { t } from '@/locales'
import { computed, ref, reactive, shallowReactive, shallowRef, watch } from 'vue'
import { runQueue } from '@/core/task/queue'
import { vModal } from '@/app/modal'
import { Archive } from '@/services/archive'
import { saveBlob } from '@/services/download'
import { batchLabels, batchHints } from '@/locales/catalog'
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
  text: t('defaultStamp'),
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
  jobs.value = docs.entries.map(() => shallowReactive({ status: t('pending') }))
  finished.value = false
  feedback.value = t('fileCount', { count: jobs.value.length })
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
  if (finished.value) feedback.value = t('paramsChanged')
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
            job.action = t(batchLabels[config.action])
            job.status = t('running')
            job.failed = false
            feedback.value = t('progress', { done: event.index + 1, total: jobs.value.length })
          } else if (event.phase === 'done') {
            job.files = event.value.files
            job.status = t('done', {
              detail:
                event.value.detail ||
                (job.files.size === 1 ? t('singleOutput') : t('numOutputs', { count: job.files.size }))
            })
          } else {
            job.status = event.phase === 'cancelled' ? t('stopped') : message(event.error)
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
    (tasks.state.phase === 'cancelled' ? t('stoppedNote') : '') +
    t('summary', {
      success: succeeded.value,
      failed: failed.value,
      pending: jobs.value.length - succeeded.value - failed.value
    })
}
function report() {
  const data = jobs.value.map((job, i) => ({
    [t('reportFile')]: docs.entries[i].name,
    [t('reportTask')]: job.action,
    [t('reportResult')]: job.status,
    [t('reportOutput')]: job.files ? [...job.files.keys()] : []
  }))
  saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), t('reportName'))
}
function download() {
  try {
    const archive = new Archive()
    for (const { files } of jobs.value) if (files) for (const [name, bytes] of files) archive.add(name, bytes)
    saveBlob(archive.finish(), t('batchZip'))
  } catch {
    feedback.value = t('zipFail')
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
      <h2 id="batchHeading">{{ t('batch') }}</h2>
      <button id="closeBatch" @click="ui.dialog = null" :disabled="tasks.busy">{{ t('close') }}</button>
    </div>
    <div class="fields" id="batchFields" :inert="tasks.busy">
      <label>
        {{ t('task') }}
        <select id="batchAction" v-model="options.action">
          <option v-for="(label, id) in batchLabels" :key="id" :value="id">{{ t(label) }}</option>
        </select>
      </label>
      <label id="batchScope" :hidden="!hasRange">
        {{ t('scope') }}
        <select id="batchRule" v-model="options.rule">
          <option value="last">{{ t('lastPage') }}</option>
          <option value="first">{{ t('firstPage') }}</option>
          <option value="all">{{ t('allPages') }}</option>
          <option value="odd">{{ t('odd') }}</option>
          <option value="even">{{ t('even') }}</option>
          <option value="current">{{ t('currentPages') }}</option>
          <option value="range">{{ t('specified') }}</option>
        </select>
      </label>
      <label id="batchRangeLabel" :hidden="!hasRange || options.rule !== 'range'">
        {{ t('batchRange') }}
        <input id="batchRange" v-model="options.range" :placeholder="t('batchExample')" />
      </label>
      <label id="batchSizeLabel" :hidden="options.action !== 'split'">
        {{ t('partSize') }}
        <input type="number" id="batchSize" v-model.number="options.size" min="1" />
      </label>
      <label id="batchTextLabel" :hidden="options.action !== 'watermark'">
        {{ t('batchText') }}
        <input id="batchText" v-model="options.text" maxlength="100" />
      </label>
      <label id="batchFormatLabel" :hidden="options.action !== 'images'">
        {{ t('format') }}
        <select id="batchFormat" v-model="options.format">
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label>
        {{ t('batchPrefix') }}
        <input id="batchPrefix" v-model="options.prefix" maxlength="48" :placeholder="t('keepNames')" />
      </label>
    </div>
    <small id="batchHint">{{ t(batchHints[options.action]) }} {{ docs.issues }}</small>
    <ol id="batchList">
      <li v-for="(job, i) in jobs" :key="i" :class="{ failed: job.failed }">
        <span>{{ docs.entries[i].name }}</span>
        <span>{{ job.status }}</span>
      </li>
    </ol>
    <progress id="batchProgress" :value="succeeded + failed" :max="jobs.length"></progress>
    <div id="batchStatus" :class="{ error: failed > 0 }" role="status" class="feedback">{{ feedback }}</div>
    <div class="bar">
      <button id="batchReport" @click="report" :disabled="!finished || tasks.busy">{{ t('report') }}</button>
      <button id="retryBatch" @click="run(true)" :hidden="!failed" :disabled="tasks.busy">
        {{ t('retry') }}
      </button>
      <button id="stopBatch" @click="tasks.cancel()" :hidden="!tasks.busy">{{ t('stop') }}</button>
      <button id="runBatch" @click="run()" :disabled="tasks.busy">{{ t('start') }}</button>
      <button id="batchSave" @click="download" :disabled="!succeeded || tasks.busy" class="main">
        {{ t('zip') }}
      </button>
    </div>
    <small>{{ t('batchNote') }}</small>
  </dialog>
</template>
