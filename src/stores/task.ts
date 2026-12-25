import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { TaskManager, initialTask } from '@/core/task/manager'

export const useTaskStore = defineStore('tasks', () => {
  const state = shallowRef(initialTask())
  const manager = new TaskManager((value) => {
    state.value = value
  })
  const busy = computed(() => ['running', 'stopping'].includes(state.value.phase))
  return { state, busy, run: manager.run.bind(manager), cancel: () => manager.cancel() }
})
