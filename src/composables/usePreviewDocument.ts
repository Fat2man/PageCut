import { t } from '@/locales'
import { inject, provide, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'

// 预览是当前应用实例的临时资源，PDF.js 对象、Promise 和 Worker 不进入 Pinia 快照。
type DocumentSlot = ShallowRef<Promise<PDFDocumentProxy> | null>
const slot: InjectionKey<DocumentSlot> = Symbol('pagecut-preview')
export function providePreviewDocument() {
  provide(slot, shallowRef<Promise<PDFDocumentProxy> | null>(null))
}
export function usePreviewDocument() {
  const ready = inject(slot)
  if (!ready) throw Error(t('previewMissing'))
  async function rendered() {
    const request = ready!.value
    if (!request) throw Error(t('renderFailed'))
    const result = await request
    if (request !== ready!.value) throw Error(t('changed'))
    return result
  }
  return { ready, rendered }
}
