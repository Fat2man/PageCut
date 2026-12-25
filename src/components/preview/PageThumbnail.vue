<script setup lang="ts">
import { t } from '@/locales'
defineProps<{ index: number; original: number; selected: boolean; readonly: boolean }>()
const emit = defineEmits<{ select: [event: MouseEvent]; zoom: [] }>()
</script>

<template>
  <div class="tile" :data-index="index">
    <button
      class="thumb"
      :aria-label="t('pageNo', { page: index + 1 })"
      :aria-pressed="readonly ? undefined : selected"
      @click="emit('select', $event)"
    >
      <span class="sheet" :data-loading="t('loading')" :data-error="t('thumbFail')"></span>
      <span class="number" :data-cut="t('cut')">{{ index + 1 }}</span>
      <span v-if="original !== index" class="originalPage">{{ t('orig', { page: original + 1 }) }}</span>
    </button>
    <button
      class="pageGrip"
      :title="t('grip', { page: index + 1 })"
      :aria-label="t('movePage', { page: index + 1 })"
      type="button"
      aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+Home Alt+End"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 5h.1M9 12h.1M9 19h.1M15 5h.1M15 12h.1M15 19h.1" />
      </svg>
    </button>
    <button
      class="zoom"
      :hidden="readonly"
      :title="t('zoom', { page: index + 1 })"
      :aria-label="t('zoom', { page: index + 1 })"
      @click="emit('zoom')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10" cy="10" r="7" />
        <path d="m15 15 6 6M7 10h6m-3-3v6" />
      </svg>
    </button>
  </div>
</template>
