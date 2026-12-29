<script setup lang="ts">
import { t } from '@/locales'
defineProps<{ min: number; max: number; step: number; label: string }>()
const scale = defineModel<number>({ required: true })
</script>
<template>
  <div class="zoomBar" role="group" :aria-label="label">
    <button
      type="button"
      :aria-label="t('zoomOut')"
      :disabled="scale <= min"
      @click="scale = Math.max(min, scale - step)"
    >
      −
    </button>
    <input
      type="range"
      :aria-label="label"
      :min="min"
      :max="max"
      :step="step"
      v-model.number="scale"
      @keydown.left.stop
      @keydown.right.stop
    />
    <button
      type="button"
      :aria-label="t('zoomIn')"
      :disabled="scale >= max"
      @click="scale = Math.min(max, scale + step)"
    >
      +
    </button>
    <output>{{ scale }}%</output>
    <button type="button" :title="t('fitWindow')" @click="scale = 100">{{ t('fitView') }}</button>
  </div>
</template>
<style scoped>
.zoomBar {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  font-size: 13px;
  color: var(--muted);
}
.zoomBar input {
  accent-color: var(--green);
  width: clamp(56px, 7vw, 115px);
  padding: 0;
  border: none;
}
.zoomBar button {
  padding: 4px 7px;
  min-width: 26px;
  color: var(--control);
  font-weight: 600;
}
.zoomBar output {
  min-width: 40px;
  text-align: center;
  user-select: none;
}
</style>
