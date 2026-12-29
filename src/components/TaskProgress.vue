<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { t } from '@/locales'
import { useTaskStore } from '@/stores/task'

defineProps<{ file?: string; progressId?: string; stopId: string }>()
const tasks = useTaskStore()
const now = ref(performance.now())
const elapsed = computed(() => {
  const ms = Math.max(0, now.value - tasks.state.startedAt)
  return (ms / 1000).toFixed(1)
})
const timer = setInterval(() => {
  now.value = performance.now()
}, 100)
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <section class="taskProgress">
    <div class="row">
      <strong role="status">{{ tasks.state.phase === 'stopping' ? t('stopping') : tasks.state.step }}</strong>
      <span>{{ t('elapsed', { seconds: elapsed }) }}</span>
    </div>
    <div v-if="file" class="taskFile">{{ file }}</div>
    <progress
      :id="progressId"
      :aria-label="t('task')"
      :value="tasks.state.completed"
      :max="tasks.state.total || 1"
    ></progress>
    <div class="bar">
      <span>{{ t('processed', { done: tasks.state.completed, total: tasks.state.total }) }}</span>
      <button :id="stopId" :disabled="tasks.state.phase === 'stopping'" @click="tasks.cancel()">
        {{ t('stop') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.taskProgress {
  position: sticky;
  bottom: 0;
  z-index: 1;
  background: var(--soft);
  padding: 12px 14px;
  margin: 12px 0;
  border-radius: 10px;
  color: var(--green);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.taskProgress .row,
.taskProgress .bar {
  justify-content: space-between;
  flex-wrap: wrap;
  margin: 0;
}
.taskFile {
  margin-top: 4px;
  color: var(--muted);
}
.taskProgress progress {
  width: 100%;
  accent-color: #106b58;
  margin: 6px 0;
}
</style>
