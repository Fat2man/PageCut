<script setup lang="ts">
import { ref, computed } from 'vue'
import { t } from '@/locales'
import { documentBytes } from '@/core/pdf/document'
import { processPassword } from '@/services/password'
import OfficeDialog from './OfficeDialog.vue'
import { useOffice } from './useOffice'
const { state, entry } = useOffice('officeProtect')
const password = ref(''),
  confirm = ref('')
const valid = computed(
  () => !!password.value.trim() && new TextEncoder().encode(password.value).length <= 127
)
function save() {
  if (!valid.value || password.value !== confirm.value) return
  const input = password.value
  password.value = confirm.value = ''
  state.run(
    async (ctx) => processPassword('protect', await documentBytes(entry), input, ctx.signal),
    (bytes) => state.download(bytes, 'protected.pdf')
  )
}
</script>
<template>
  <OfficeDialog
    :state="state"
    no-range
    :disabled="!valid || password !== confirm"
    :action="t('protectSave')"
    @save="save"
  >
    <small>{{ t('protectHint') }}</small>
    <div class="fields">
      <label>
        {{ t('pdfSecret') }}
        <input type="password" id="pdfPassword" autocomplete="new-password" v-model="password" />
      </label>
      <label>
        {{ t('pdfRepeat') }}
        <input
          type="password"
          id="pdfConfirm"
          autocomplete="new-password"
          v-model="confirm"
          @keydown.enter="!$event.isComposing && save()"
        />
      </label>
    </div>
    <small v-if="password && !valid" class="feedback error">{{ t('protectLimit') }}</small>
    <small v-else-if="confirm && password !== confirm" class="feedback error">{{ t('protectMatch') }}</small>
  </OfficeDialog>
</template>
