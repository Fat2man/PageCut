<script setup lang="ts">
import { ref, shallowRef, onBeforeUnmount } from 'vue'
import { t } from '@/locales'
import { message } from '@/core/task/manager'
import { vModal } from '@/app/modal'
import { toBuffer } from '@/services/download'
import { processPassword } from '@/services/password'
const file = shallowRef<File>()
const filled = ref(false)
const input = ref<HTMLInputElement>(),
  error = ref(''),
  busy = ref(false)
let complete: ((result: File | null) => void) | undefined
let controller: AbortController | undefined
function ask(source: File) {
  filled.value = false
  file.value = source
  error.value = ''
  return new Promise<File | null>((resolve) => {
    complete = resolve
  })
}
function finish(result: File | null) {
  controller?.abort()
  if (input.value) input.value.value = ''
  file.value = undefined
  busy.value = false
  complete?.(result)
  complete = undefined
}
async function unlock() {
  const source = file.value
  if (!source || !input.value?.value || busy.value) return
  const password = input.value.value
  input.value.value = ''
  filled.value = false
  busy.value = true
  error.value = ''
  const current = (controller = new AbortController())
  try {
    const bytes = await processPassword(
      'unlock',
      new Uint8Array(await source.arrayBuffer()),
      password,
      current.signal
    )
    if (!current.signal.aborted) finish(new File([toBuffer(bytes)], source.name, { type: 'application/pdf' }))
  } catch (e) {
    if (current.signal.aborted) return
    busy.value = false
    error.value = message(e)
    input.value?.focus()
  }
}
onBeforeUnmount(() => finish(null))
defineExpose({ ask })
</script>
<template>
  <dialog v-if="file" v-modal class="toolDialog" aria-labelledby="unlockTitle" @cancel.prevent="finish(null)">
    <h2 id="unlockTitle">{{ t('unlockTitle') }}</h2>
    <p style="overflow-wrap: anywhere">{{ file.name }}</p>
    <small>{{ t('unlockHint') }}</small>
    <div class="fields">
      <label>
        {{ t('pdfSecret') }}
        <input
          autofocus
          type="password"
          autocomplete="off"
          ref="input"
          id="unlockPassword"
          :readonly="busy"
          @input="filled = !!input?.value"
          @keydown.enter="!$event.isComposing && unlock()"
        />
      </label>
    </div>
    <p v-if="error" id="unlockError" role="alert" class="feedback error">{{ error }}</p>
    <div class="bar">
      <button @click="finish(null)">{{ t('cancel') }}</button>
      <button class="main" id="unlockSubmit" :disabled="busy || !filled" @click="unlock">
        {{ t('unlockOpen') }}
      </button>
    </div>
  </dialog>
</template>
