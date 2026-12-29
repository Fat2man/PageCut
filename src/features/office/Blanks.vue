<script setup lang="ts">
import { ref, watch } from 'vue'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { useDocuments } from '@/stores/documents'
import { useSettings } from '@/stores/settings'
import { formatPages } from '@/core/pdf/selection'
import OfficeDialog from './OfficeDialog.vue'
import SheetPreview from './SheetPreview.vue'
import { useOffice } from './useOffice'
const { state, entry } = useOffice('officeBlanks')
const { rendered } = usePreviewDocument(),
  docs = useDocuments(),
  ui = useSettings()
const candidates = ref<{ index: number; pixels: number }[]>([]),
  picked = ref<number[]>([]),
  preview = ref(0)
watch(
  () => state.range,
  () => {
    picked.value = []
    candidates.value = []
    state.error = state.notice = ''
  }
)
function scan() {
  state.run(
    async (ctx) => tools.findBlanks.execute(await rendered(), state.indices, ctx),
    (rows) => {
      candidates.value = rows
      picked.value = rows.filter((r) => !r.pixels).map((r) => r.index + 1)
      preview.value = rows[0]?.index ?? 0
      if (!rows.length) state.notice = t('blankNone')
    }
  )
}
function remove() {
  if (!picked.value.length || picked.value.length >= entry.total) return
  docs.select(entry, formatPages(picked.value.map((page) => page - 1)))
  ui.dialog = null
  docs.edit('delete')
}
</script>
<template>
  <OfficeDialog
    :state="state"
    :action="t('blankDelete', { count: picked.length })"
    :disabled="!picked.length || picked.length >= entry.total"
    @save="remove"
  >
    <template #fields>
      <button style="align-self: end" id="scanBlanks" :disabled="!state.indices.length" @click="scan">
        {{ t('scanBlanks') }}
      </button>
    </template>
    <small>{{ t('blankNote') }}</small>
    <div v-if="candidates.length" class="review">
      <div id="blankList">
        <div class="candidate" v-for="row in candidates" :key="row.index">
          <input
            type="checkbox"
            :value="row.index + 1"
            v-model="picked"
            :aria-label="t('textPage', { page: row.index + 1 })"
            @change="preview = row.index"
          />
          <button :aria-pressed="preview === row.index" @click="preview = row.index">
            {{ t('textPage', { page: row.index + 1 }) }}
            <small>{{ row.pixels ? t('blankSpeck', { count: row.pixels }) : t('blankPure') }}</small>
          </button>
        </div>
      </div>
      <SheetPreview id="blankPreview" :index="preview" />
    </div>
    <small class="feedback error" v-if="picked.length >= entry.total">{{ t('keepOne') }}</small>
  </OfficeDialog>
</template>
<style scoped>
.review {
  display: grid;
  grid-template-columns: minmax(160px, 2fr) 3fr;
  gap: 12px;
  margin-top: 14px;
}
#blankList {
  max-height: 45dvh;
  overflow: auto;
}
.candidate {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.candidate button {
  display: block;
  flex: 1;
  text-align: left;
}
.candidate button[aria-pressed='true'] {
  border-color: var(--green);
  background: var(--soft);
}
@media (max-width: 550px) {
  .review {
    grid-template-columns: 1fr;
  }
  #blankList {
    max-height: 20dvh;
  }
}
</style>
