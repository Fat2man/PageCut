<script setup lang="ts">
import { shallowRef, ref, computed, watch } from 'vue'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import OfficeDialog from './OfficeDialog.vue'
import { useOffice } from './useOffice'
const { state } = useOffice('officeTextExtract')
const { rendered } = usePreviewDocument()
const result = shallowRef<Awaited<ReturnType<typeof tools.extractText.execute>>>([])
const selected = ref(1)
const current = computed(() => result.value.find((item) => item.page === selected.value)?.text || '')
const empty = computed(() => result.value.filter((item) => !item.text.trim()).map((item) => item.page))
const all = computed(() => result.value.map((item) => item.text).join('\n\f\n'))
watch(
  () => state.range,
  () => {
    result.value = []
    state.notice = state.error = ''
  }
)
function read() {
  state.run(
    async (ctx) => tools.extractText.execute(await rendered(), state.indices, ctx),
    (pages) => {
      result.value = pages
      selected.value = pages[0].page
    }
  )
}
async function copy(text: string) {
  state.error = state.notice = ''
  try {
    await navigator.clipboard.writeText(text)
    state.notice = t('textCopied')
  } catch {
    state.error = t('textManual')
  }
}
function save() {
  state.download(new Blob(['\uFEFF', all.value], { type: 'text/plain;charset=utf-8' }), 'text.txt')
}
</script>
<template>
  <OfficeDialog :state="state" :action="t('textSave')" :disabled="!all.trim()" @save="save">
    <template #fields>
      <button style="align-self: end" id="extractText" :disabled="!state.indices.length" @click="read">
        {{ t('readText') }}
      </button>
    </template>
    <small>{{ t('textHint') }}</small>
    <template v-if="result.length">
      <div class="fields">
        <label>
          {{ t('preview') }}
          <select id="textPage" v-model="selected">
            <option v-for="item in result" :key="item.page" :value="item.page">
              {{ t('textPage', { page: item.page }) }}
            </option>
          </select>
        </label>
      </div>
      <textarea id="textPreview" readonly :value="current" :aria-label="t('preview')" rows="10" dir="auto" />
      <small v-if="empty.length">{{ t('textOCR', { pages: empty.join(', ') }) }}</small>
    </template>
    <template #actions>
      <button :disabled="!current.trim()" @click="copy(current)">{{ t('textCopy') }}</button>
      <button :disabled="!all.trim()" @click="copy(all)">{{ t('textCopyAll') }}</button>
    </template>
  </OfficeDialog>
</template>
<style scoped>
textarea {
  width: 100%;
  resize: vertical;
  padding: 12px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  border: 1px solid var(--edge);
  border-radius: 8px;
}
</style>
