<script setup lang="ts">
import { ref } from 'vue'
import { t } from '@/locales'
import type { BatchPackage } from './packages'
defineProps<{ parts: BatchPackage[]; resident: number }>()
const emit = defineEmits<{ download: [part: BatchPackage]; release: [part: BatchPackage] }>()
const confirm = ref(0)
const size = (bytes: number) =>
  bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KiB' : (bytes / 1048576).toFixed(2) + ' MiB'
function confirmSaved(part: BatchPackage) {
  emit('release', part)
  confirm.value = 0
}
</script>
<template>
  <section class="packages" v-if="parts.length">
    <strong>{{ t('resident', { size: size(resident) }) }}</strong>
    <div class="packRows">
      <div v-for="part in parts" :key="part.id" class="packageRow">
        <div>
          <strong>{{ part.name }}</strong>
          <small>
            {{ t('packSummary', { count: part.names.length, size: size(part.bytes) }) }} ·
            {{ part.sealed ? t(part.state) : t('packBuilding') }}
          </small>
          <small v-if="part.oversized" class="warning">{{ t('packOversized') }}</small>
        </div>
        <div class="bar">
          <button
            class="packDownload"
            :disabled="!part.sealed || part.state === 'packReleased'"
            @click="emit('download', part)"
          >
            {{ t('download') }}
          </button>
          <button class="packRelease" :disabled="part.state !== 'packStarted'" @click="confirm = part.id">
            {{ t('release') }}
          </button>
        </div>
        <div v-if="confirm === part.id" class="confirm">
          {{ t('confirmRelease') }}
          <div class="bar">
            <button @click="confirm = 0">{{ t('cancel') }}</button>
            <button class="packConfirm" @click="confirmSaved(part)">
              {{ t('savedRelease') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.packages {
  padding: 12px;
  margin: 12px 0;
  font-size: 14px;
  box-shadow: none;
  border-radius: 10px;
}
.packRows {
  max-height: 27vh;
  overflow: auto;
}
.packageRow {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--line);
  padding: 10px 0;
}
.packageRow strong {
  overflow-wrap: anywhere;
}
.packageRow .bar {
  margin: 0;
}
.confirm {
  width: 100%;
  background: var(--soft);
  padding: 8px;
  border-radius: 8px;
}
.warning {
  color: var(--danger);
}
</style>
