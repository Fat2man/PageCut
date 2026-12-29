<script setup lang="ts">
import { watchEffect, onUnmounted, ref, watch } from 'vue'
import { useSettings } from '@/stores/settings'
import { t } from '@/locales'
const ui = useSettings()
const key = 'pagecut.theme'
try {
  const saved = localStorage.getItem(key)
  if (saved === 'light' || saved === 'dark' || saved === 'system') ui.theme = saved
} catch {
  /* Sandboxed file URLs can block storage. */
}
const query = matchMedia('(prefers-color-scheme: dark)')
const dark = ref(query.matches)
function update() {
  dark.value = query.matches
}
query.addEventListener('change', update)
onUnmounted(() => query.removeEventListener('change', update))
watchEffect(() => {
  document.documentElement.dataset.theme = ui.theme === 'system' ? (dark.value ? 'dark' : 'light') : ui.theme
})
watch(
  () => ui.theme,
  (value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* Session preference still applies. */
    }
  }
)
</script>
<template>
  <label class="themePicker" :title="t('theme') + ' · ' + t(ui.theme)">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path v-if="ui.theme === 'dark'" d="M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z" />
      <g v-else-if="ui.theme === 'light'">
        <circle cx="12" cy="12" r="5" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1" />
      </g>
      <g v-else>
        <rect x="2" y="4" width="20" height="13" rx="2" />
        <path d="M12 17v3m-4 0h8" />
      </g>
    </svg>
    <select id="theme" v-model="ui.theme" :aria-label="t('theme')">
      <option value="system">{{ t('system') }}</option>
      <option value="light">{{ t('light') }}</option>
      <option value="dark">{{ t('dark') }}</option>
    </select>
  </label>
</template>
