import { PDF } from '@libpdf/core'

// A fresh isolated worker handles one request. Do not send library errors or
// input data to the UI on failure.
self.onmessage = async ({
  data
}: {
  data: { mode: 'protect' | 'unlock'; password: string; bytes: Uint8Array }
}) => {
  try {
    const { mode, password, bytes } = data
    if (!password) throw Error()
    const pdf = await PDF.load(bytes, mode === 'unlock' ? { credentials: password } : {})
    if (mode === 'unlock') {
      if (!pdf.isEncrypted || !pdf.isAuthenticated) {
        self.postMessage({ error: 'unlockWrong' })
        return
      }
      if (!pdf.hasOwnerAccess() && !pdf.getPermissions().modify) {
        self.postMessage({ error: 'unlockDenied' })
        return
      }
      pdf.removeProtection()
    } else {
      pdf.setProtection({ userPassword: password, algorithm: 'AES-256' })
    }
    const output = await pdf.save()
    self.postMessage({ output }, { transfer: [output.buffer] })
  } catch {
    self.postMessage({ error: 'passwordFailure' })
  }
}
