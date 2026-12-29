<script setup lang="ts">
import { watch, ref } from 'vue'
import { usePreviewDocument } from '@/composables/usePreviewDocument'
import { renderFit } from '@/core/image/export'
import { message } from '@/core/task/manager'
const props = defineProps<{ index: number }>()
const { rendered } = usePreviewDocument()
const host = ref<HTMLElement>(),
  error = ref(''),
  ready = ref(false)
watch(
  () => props.index,
  async (index, _, cleanup) => {
    const controller = new AbortController()
    let canvas: HTMLCanvasElement | undefined
    cleanup(() => {
      controller.abort()
      if (canvas) {
        canvas.remove()
        canvas.width = canvas.height = 0
      }
    })
    ready.value = false
    error.value = ''
    try {
      canvas = await renderFit(await rendered(), index, 1000, controller.signal)
      if (controller.signal.aborted) {
        canvas.width = canvas.height = 0
        return
      }
      host.value?.replaceChildren(canvas)
      ready.value = true
    } catch (e) {
      if (!controller.signal.aborted) error.value = message(e)
    }
  },
  { immediate: true }
)
</script>
<template>
  <div class="officeSheet">
    <div class="paper">
      <div ref="host" />
      <slot v-if="ready" />
    </div>
    <p class="feedback error" v-if="error">{{ error }}</p>
  </div>
</template>
<style scoped>
.officeSheet {
  display: grid;
  place-items: center;
  background: var(--soft);
  padding: 10px;
  border-radius: 10px;
  overflow: hidden;
}
.paper {
  position: relative;
  max-width: 100%;
  box-shadow: 0 2px 10px #0002;
}
.paper :deep(canvas) {
  max-width: 100%;
  max-height: 45dvh;
  display: block;
}
</style>
