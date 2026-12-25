import { watch } from 'vue'
import type { Pinia } from 'pinia'
import { bindLocale, detectLocale, t } from '@/locales'
import { useSettings } from '@/stores/settings'
import { useDocuments } from '@/stores/documents'
import { parseRange } from '@/core/pdf/selection'

const key = 'pagecut.language'
export function installLanguage(pinia: Pinia) {
  const ui = useSettings(pinia)
  let saved = null
  try {
    saved = localStorage.getItem(key)
  } catch {
    /* Storage can be blocked on file:// */
  }
  ui.language = detectLocale(saved, navigator.language)
  bindLocale(() => ui.language)
  watch(
    () => ui.language,
    (locale, previous) => {
      document.documentElement.lang = locale
      document.title = 'PageCut · ' + t('homeTitle')
      document.querySelector('meta[name="description"]')?.setAttribute('content', t('description'))
      if (!previous) return
      try {
        localStorage.setItem(key, locale)
      } catch {
        /* Keep the in-memory preference. */
      }
      // Revalidate cached errors in place. Never recreate the active document or the Worker.
      ui.notify()
      for (const entry of useDocuments(pinia).entries) {
        if (entry.error) entry.error = parseRange(entry.range, entry.total).error
      }
    },
    { immediate: true, flush: 'sync' }
  )
}
