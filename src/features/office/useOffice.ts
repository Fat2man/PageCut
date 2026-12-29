import { shallowReactive, computed } from 'vue'
import { useDocuments } from '@/stores/documents'
import { useTaskStore } from '@/stores/task'
import { t, type StaticKey } from '@/locales'
import { parseRange, fullRange } from '@/core/pdf/selection'
import { message, type TaskContext } from '@/core/task/manager'
import { pdfBlob, saveBlob } from '@/services/download'
import { safeStem } from '@/services/naming'

export function useOffice(title: StaticKey) {
  const entry = useDocuments().active
  const tasks = useTaskStore()
  const pages = computed(() => parseRange(state.range, entry.total))
  const state = shallowReactive({
    title: t(title),
    range: entry.range.trim() || fullRange(entry.total),
    error: '',
    notice: '',
    get indices(): number[] {
      return pages.value.indices
    },
    get rangeError(): string {
      return pages.value.error
    },
    async run<T>(work: (ctx: TaskContext) => Promise<T>, done: (value: T) => void) {
      if (tasks.busy) return
      state.error = state.notice = ''
      try {
        done(await tasks.run(state.title, work))
      } catch (error) {
        if (tasks.state.phase !== 'cancelled') state.error = message(error)
      }
    },
    download(data: Uint8Array | Blob, suffix: string) {
      saveBlob(
        data instanceof Blob ? data : pdfBlob(data),
        safeStem(entry.name.replace(/\.pdf$/i, '')) + '_' + suffix
      )
      state.notice = t('officeSaved')
    }
  })
  return { state, entry }
}
export type OfficeState = ReturnType<typeof useOffice>['state']
