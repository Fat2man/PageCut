<script setup lang="ts">
import { t } from '@/locales'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
const tasks = useTaskStore()
const ui = useSettings()
defineProps<{ error?: string }>()
</script>
<template>
  <div id="status" role="status" :class="{ error: error || ui.error }">
    <template v-if="tasks.busy && tasks.state.name === 'compose'">
      {{ t('arranging', { done: tasks.state.completed, total: tasks.state.total }) }}
    </template>
    <template v-else>{{ error || ui.status }}</template>
  </div>
</template>
