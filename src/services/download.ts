export function toBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer instanceof ArrayBuffer &&
    !bytes.byteOffset &&
    bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : new Uint8Array(bytes).buffer
}

export const pdfBlob = (bytes: Uint8Array) => new Blob([toBuffer(bytes)], { type: 'application/pdf' })

export function saveBlob(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  const url = link.href
  const timer = setTimeout(() => URL.revokeObjectURL(url), 60000)
  return () => {
    clearTimeout(timer)
    URL.revokeObjectURL(url)
  }
}
