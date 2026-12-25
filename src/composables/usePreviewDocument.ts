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
  if (!ready) throw Error('预览服务尚未初始化。')
  async function rendered() {
    const request = ready!.value
    if (!request) throw Error('当前文件无法渲染，请更换文件或浏览器。')
    const result = await request
    if (request !== ready!.value) throw Error('预览已切换。')
    return result
  }
  return { ready, rendered }
}
