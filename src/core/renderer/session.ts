import { unpack, assetURL } from './assets'
import type { PDFDocumentProxy } from 'pdfjs-dist'
type Session = { promise: Promise<PDFDocumentProxy>; destroy(): Promise<void> }
type Renderer = (data: Uint8Array) => Session
let renderer: Promise<Renderer> | undefined

async function loadRenderer(): Promise<Renderer> {
  const url = await assetURL('pdf.min.mjs')
  let pdf: typeof import('pdfjs-dist')
  try {
    pdf = await import(/* @vite-ignore */ url)
  } finally {
    URL.revokeObjectURL(url)
  }
  const workerURL = await assetURL('pdf.worker.min.mjs')
  class BinaryDataFactory {
    fetch({ filename }: { filename: string }) {
      return unpack(filename)
    }
  }
  // Supply the port directly: file:// documents cannot import PDF.js's nested blob wrapper.
  return (data) => {
    const port = new Worker(workerURL)
    let worker: InstanceType<typeof pdf.PDFWorker>
    let task: ReturnType<typeof pdf.getDocument>
    try {
      worker = pdf.PDFWorker.create({ port })
      task = pdf.getDocument({ data, worker, BinaryDataFactory, useWorkerFetch: false })
    } catch (error) {
      port.terminate()
      throw error
    }
    const failure = new Promise<never>((_, reject) => port.addEventListener('error', reject, { once: true }))
    return {
      promise: Promise.race([task.promise, failure]),
      async destroy() {
        try {
          await task.destroy()
        } finally {
          worker.destroy()
          port.terminate()
        }
      }
    }
  }
}

export async function openSession(data: Uint8Array) {
  renderer ??= loadRenderer().catch((error) => {
    renderer = undefined
    throw error
  })
  return (await renderer)(data)
}

export async function withRenderer<T>(data: Uint8Array, run: (doc: PDFDocumentProxy) => Promise<T>) {
  const session = await openSession(data)
  try {
    return await run(await session.promise)
  } finally {
    await session.destroy()
  }
}
