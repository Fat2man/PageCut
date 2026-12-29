<script setup lang="ts">
import { ref, computed } from 'vue'
import { t } from '@/locales'
import { tools } from '@/services/tools'
import { numberLabel } from '@/core/pdf/numbers'
import OfficeDialog from './OfficeDialog.vue'
import { useOffice } from './useOffice'
const { state, entry } = useOffice('officeNumbers')
const start = ref(1),
  skip = ref(false),
  format = ref('total'),
  position = ref('bottom-center')
const positions = {
  'top-left': 'numTL',
  'top-center': 'numTC',
  'top-right': 'numTR',
  'bottom-left': 'numBL',
  'bottom-center': 'numBC',
  'bottom-right': 'numBR'
} as const
const indices = computed(() => state.indices.filter((i) => !skip.value || i !== 0))
const last = computed(() => start.value + indices.value.length - 1)
const valid = computed(
  () => indices.value.length > 0 && Number.isInteger(start.value) && start.value >= 1 && start.value <= 999999
)
function save() {
  state.run(
    (ctx) =>
      tools.numberPages.execute(entry.source, indices.value, start.value, position.value, format.value, ctx),
    (bytes) => state.download(bytes, 'numbered.pdf')
  )
}
</script>
<template>
  <OfficeDialog :state="state" :disabled="!valid" @save="save">
    <template #fields>
      <label>
        {{ t('numberStart') }}
        <input id="numberStart" type="number" v-model.number="start" min="1" max="999999" />
      </label>
      <label>
        {{ t('numberPosition') }}
        <select id="numberPosition" v-model="position">
          <option v-for="(key, pos) in positions" :key="pos" :value="pos">{{ t(key) }}</option>
        </select>
      </label>
      <label>
        {{ t('numberFormat') }}
        <select id="numberFormat" v-model="format">
          <option value="plain">1</option>
          <option value="total">1 / 10</option>
          <option value="dash">- 1 -</option>
        </select>
      </label>
    </template>
    <label>
      <input type="checkbox" v-model="skip" id="numberSkip" />
      {{ t('numberSkip') }}
    </label>
    <small>{{ t('numberHint') }}</small>
    <p v-if="valid" class="feedback">
      {{
        t('numberCount', {
          count: indices.length,
          first: numberLabel(start, last, format),
          last: numberLabel(last, last, format)
        })
      }}
    </p>
    <small v-else-if="!state.rangeError" class="feedback error">{{ t('numberInvalid') }}</small>
  </OfficeDialog>
</template>
