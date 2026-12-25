import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { SplitMode } from '@/core/pdf/split'

export interface Navigation {
  index: number
  focus?: boolean
  top: number
  height: number
  scroll: number
  windowY: number
}
export const useEditor = defineStore('editor', () => {
  const splitting = ref(false),
    expanded = ref(true),
    grouped = ref(false)
  const splitMode = ref<SplitMode>('each')
  const marks = shallowRef<number[]>([])
  const navigation = shallowRef<Navigation | null>(null)
  const restorePage = ref<number>()
  const locator = shallowRef<{ page: number } | null>(null)
  const anchor = ref<number | null>(null)
  const cutRequest = shallowRef<{ page: number } | null>(null)
  function locate(page: number) {
    locator.value = { page }
  }
  function reset() {
    splitting.value = grouped.value = false
    expanded.value = true
    splitMode.value = 'each'
    marks.value = []
    restorePage.value = undefined
    locator.value = navigation.value = cutRequest.value = anchor.value = null
  }
  return {
    splitting,
    expanded,
    grouped,
    splitMode,
    marks,
    restorePage,
    navigation,
    locator,
    anchor,
    cutRequest,
    locate,
    reset
  }
})
