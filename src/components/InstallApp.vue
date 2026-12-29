<script setup lang="ts">
import { ref, shallowRef, onBeforeUnmount, onMounted } from 'vue'
import { t } from '@/locales'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const props = defineProps<{ idle: boolean }>()
const enabled =
  location.protocol !== 'file:' &&
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  !!document.querySelector('link[rel=manifest]')
const prompt = shallowRef<InstallPrompt>()
const installed = ref(matchMedia('(display-mode: standalone)').matches)
const instructions = ref(false),
  cached = ref(false),
  failed = ref(false)
const waiting = shallowRef<ServiceWorker>()
const changed = ref(false),
  applying = ref(false)
let registration: ServiceWorkerRegistration | undefined
let previous: ServiceWorker | null
const controller = new AbortController()
const { signal } = controller

function found() {
  const worker = registration?.installing
  if (!worker) return
  const check = () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) waiting.value = worker
    if (worker.state === 'redundant') {
      if (!registration?.active) failed.value = true
      if (waiting.value === worker) {
        waiting.value = undefined
        applying.value = false
      }
    }
  }
  worker.addEventListener('statechange', check, { signal })
  check()
}
function checkUpdate() {
  if (navigator.onLine && registration && !registration.installing)
    registration.update().catch(() => {
      /* A network failure must not disable offline editing. */
    })
}
async function install() {
  const event = prompt.value
  if (!event) {
    instructions.value = !instructions.value
    return
  }
  prompt.value = undefined
  try {
    await event.prompt()
    if ((await event.userChoice).outcome === 'accepted') installed.value = true
  } catch {
    instructions.value = true
  }
}
function upgrade() {
  if (!props.idle) return
  if (changed.value) location.reload()
  else if (waiting.value) {
    applying.value = true
    waiting.value.postMessage('activate-pagecut')
  }
}

onMounted(async () => {
  if (!enabled) return
  previous = navigator.serviceWorker.controller
  window.addEventListener(
    'beforeinstallprompt',
    (event) => {
      event.preventDefault()
      prompt.value = event as InstallPrompt
      instructions.value = false
    },
    { signal }
  )
  window.addEventListener(
    'appinstalled',
    () => {
      installed.value = true
      instructions.value = false
      prompt.value = undefined
    },
    { signal }
  )
  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      if (previous && navigator.serviceWorker.controller !== previous) {
        changed.value = true
        waiting.value = undefined
        // A different tab may activate the new worker. Never reload this tab automatically.
        if (applying.value && props.idle) location.reload()
        applying.value = false
      }
      previous = navigator.serviceWorker.controller
    },
    { signal }
  )
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
    if (signal.aborted) return
    registration.addEventListener('updatefound', found, { signal })
    if (registration.waiting) waiting.value = registration.waiting
    found()
    window.addEventListener('online', checkUpdate, { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) checkUpdate()
      },
      { signal }
    )
    const timer = setInterval(checkUpdate, 60 * 60 * 1000)
    signal.addEventListener('abort', () => clearInterval(timer))
    await navigator.serviceWorker.ready
    if (!signal.aborted) {
      failed.value = false
      cached.value = true
    }
  } catch {
    failed.value = true
  }
})
onBeforeUnmount(() => controller.abort())
</script>
<template>
  <aside v-if="enabled" id="pwaPanel" class="bar" aria-live="polite">
    <span id="cacheState">
      {{ failed ? t('cacheFailed') : cached ? t('offlineReady') : t('preparingOffline') }}
    </span>
    <button v-if="!installed" id="installApp" @click="install">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M13 4H3v14h18v-5M7 21h10M18 2v9m-4-4 4 4 4-4" />
      </svg>
      {{ t('installApp') }}
    </button>
    <template v-if="waiting || changed">
      <span>{{ idle ? t('newVersion') : t('updateWhenIdle') }}</span>
      <button id="applyUpdate" :disabled="!idle || applying" @click="upgrade">{{ t('applyUpdate') }}</button>
    </template>
    <span v-if="instructions" id="installHint">{{ t('installHint') }}</span>
  </aside>
</template>
<style scoped>
#pwaPanel {
  width: var(--shell);
  margin: 12px auto 0;
  justify-content: flex-end;
  gap: 10px;
  font-size: 13px;
  color: var(--muted);
}
#pwaPanel button {
  padding: 5px 10px;
  font-size: 13px;
}
#applyUpdate {
  background: var(--solid);
  color: white;
}
#installHint {
  flex-basis: 100%;
  text-align: right;
}
</style>
