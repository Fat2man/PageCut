import { t } from '@/locales'
import { assetURL } from '@/core/renderer/assets'

type Reply = { output: Uint8Array } | { error: 'unlockWrong' | 'unlockDenied' | 'passwordFailure' }
export async function processPassword(
  mode: 'protect' | 'unlock',
  bytes: Uint8Array,
  password: string,
  signal?: AbortSignal
) {
  const url = await assetURL('password.js')
  let worker: Worker | undefined
  const stop = () => worker?.terminate()
  let cancel: (() => void) | undefined
  try {
    signal?.throwIfAborted()
    const thread = (worker = new Worker(url))
    return await new Promise<Uint8Array>((resolve, reject) => {
      cancel = () => reject(signal?.reason)
      signal?.addEventListener('abort', cancel, { once: true })
      thread.onmessage = ({ data }: MessageEvent<Reply>) => {
        if ('error' in data) reject(Error(t(data.error)))
        else resolve(data.output)
      }
      thread.onerror = (e) => {
        e.preventDefault()
        reject(Error(t('passwordFailure')))
      }
      thread.postMessage({ mode, bytes, password }, [bytes.buffer])
    })
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel)
    stop()
    URL.revokeObjectURL(url)
  }
}
