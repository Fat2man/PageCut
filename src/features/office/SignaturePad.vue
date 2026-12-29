<script setup lang="ts">
import { ref } from 'vue'
import { t } from '@/locales'
import { makeCanvas } from '@/core/image/canvas'

const emit = defineEmits<{ change: [ink: HTMLCanvasElement | undefined] }>()
const pad = ref<HTMLCanvasElement>()
let stroke: { pointer: number; x: number; y: number } | undefined

function point(event: PointerEvent) {
  const canvas = pad.value!
  const rect = canvas.getBoundingClientRect()
  return {
    pointer: event.pointerId,
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height
  }
}

function start(event: PointerEvent) {
  if (stroke || event.button !== 0 || !event.isPrimary) return
  pad.value!.setPointerCapture(event.pointerId)
  stroke = point(event)
  draw(event)
}

function draw(event: PointerEvent) {
  if (!stroke || stroke.pointer !== event.pointerId) return
  const ctx = pad.value!.getContext('2d', { willReadFrequently: true })!
  const next = point(event)
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#152941'
  ctx.beginPath()
  ctx.moveTo(stroke.x, stroke.y)
  ctx.lineTo(next.x, next.y)
  ctx.stroke()
  stroke = next
}

function finish(event: PointerEvent) {
  if (stroke?.pointer !== event.pointerId) return
  if (event.type === 'pointerup') draw(event)
  stroke = undefined
  const canvas = pad.value!
  const { width, height } = canvas
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
  let left = width,
    top = height,
    right = 0,
    bottom = 0
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue
    const pixel = (i - 3) / 4
    const x = pixel % width,
      y = Math.floor(pixel / width)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + 1)
    bottom = Math.max(bottom, y + 1)
  }
  if (!right) return
  const ink = makeCanvas(right - left, bottom - top)
  ink.getContext('2d')!.drawImage(canvas, -left, -top)
  emit('change', ink)
}

function clear() {
  stroke = undefined
  const canvas = pad.value!
  canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
  emit('change', undefined)
}
</script>

<template>
  <div class="ink">
    <div class="row">
      <span>{{ t('inkDraw') }}</span>
      <button id="clearInk" type="button" @click="clear">{{ t('inkClear') }}</button>
    </div>
    <canvas
      id="signaturePad"
      ref="pad"
      width="1440"
      height="440"
      :aria-label="t('inkDraw')"
      @pointerdown.prevent="start"
      @pointermove="draw"
      @pointerup="finish"
      @pointercancel="finish"
      @lostpointercapture="finish"
    />
  </div>
</template>

<style scoped>
.ink .row {
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 14px;
}
#signaturePad {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
  outline: 1px solid var(--edge);
  background: var(--paper);
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}
</style>
