<script setup lang="ts">
import { vModal } from '@/app/modal'
import { t } from '@/locales'
import { useSettings } from '@/stores/settings'
import { useTaskStore } from '@/stores/task'
import TaskProgress from '@/components/TaskProgress.vue'
import type { OfficeState } from './useOffice'
defineProps<{ state: OfficeState; disabled?: boolean; action?: string; noRange?: boolean }>()
defineEmits<{ save: [] }>()
const ui = useSettings(),
  tasks = useTaskStore()
</script>
<template>
  <dialog
    class="toolDialog office"
    v-modal
    aria-labelledby="officeTitle"
    @cancel.prevent="!tasks.busy && (ui.dialog = null)"
  >
    <div class="row">
      <h2 id="officeTitle">{{ state.title }}</h2>
      <button :disabled="tasks.busy" @click="ui.dialog = null">{{ t('close') }}</button>
    </div>
    <div :inert="tasks.busy">
      <div v-if="!noRange" class="fields">
        <label>
          {{ t('range') }}
          <input id="officeRange" v-model="state.range" :placeholder="t('rangeExample')" />
        </label>
        <slot name="fields" />
      </div>
      <slot />
      <p v-if="state.error || (!noRange && state.rangeError)" role="alert" class="feedback error">
        {{ state.error || state.rangeError }}
      </p>
      <p v-else-if="state.notice" role="status" class="feedback">{{ state.notice }}</p>
      <div class="bar">
        <slot name="actions" />
        <button
          class="main"
          id="officeSave"
          :disabled="disabled || (!noRange && !state.indices.length)"
          @click="$emit('save')"
        >
          {{ action || t('officeExport') }}
        </button>
      </div>
    </div>
    <TaskProgress v-if="tasks.busy" stop-id="officeStop" />
  </dialog>
</template>
<style scoped>
.office {
  width: min(760px, 95%);
  max-height: 92dvh;
  overflow: auto;
}
.office .row {
  justify-content: space-between;
  gap: 10px;
}
.office .bar {
  flex-wrap: wrap;
}
.office :deep(label:has(> input[type='checkbox'])) {
  display: flex;
  align-items: center;
  gap: 8px;
}
.office :deep(input[type='checkbox']) {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 0;
  padding: 0;
  accent-color: var(--green);
}
</style>
