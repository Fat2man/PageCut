import { t } from '@/locales'
// Decode through the browser to honour EXIF orientation, including WebP sources.
export async function imageCanvas(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
    return canvas
  } finally {
    bitmap.close()
  }
}

export function canvasBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob && blob.type === type) resolve(blob)
        else reject(Error(t('canvasFail')))
      },
      type,
      quality
    )
  )
}

export function makeCanvas(width: number, height: number) {
  if (!(width > 0 && height > 0) || width > 32767 || height > 32767 || width * height > 40000000)
    throw Error(t('tooLarge'))
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  return canvas
}
