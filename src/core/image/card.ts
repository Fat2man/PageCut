import { PDFDocument } from 'pdf-lib'
import { t } from '@/locales'
import { canvasBlob, imageCanvas } from './canvas'

// Millimetres measured from the sheet's upper-left corner.
export interface CardBox {
  x: number
  y: number
  width: number
}

function markPurpose(canvas: HTMLCanvasElement, text: string) {
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')!
  const angle = Math.atan2(height, width) * 0.6
  const size = Math.min(width, height) * 0.13
  ctx.font = 'bold ' + size + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const length = ctx.measureText(text).width
  const w = length * Math.cos(angle) + size * Math.sin(angle)
  const h = length * Math.sin(angle) + size * Math.cos(angle)
  const fit = Math.min(1, (0.88 * width) / w, (0.88 * height) / h)
  ctx.translate(width / 2, height / 2)
  ctx.rotate(-angle)
  ctx.scale(fit, fit)
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.1
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.fillStyle = 'rgba(23,47,70,0.65)'
  ctx.strokeText(text, 0, 0)
  ctx.fillText(text, 0, 0)
}

export async function composeCard(files: File[], boxes: CardBox[], purpose: string): Promise<Uint8Array> {
  if (files.length !== 2 || boxes.length !== 2) throw Error(t('cardInvalid'))
  const pt = 72 / 25.4
  const doc = await PDFDocument.create()
  const page = doc.addPage([210 * pt, 297 * pt])
  let first: (CardBox & { height: number }) | undefined
  for (const [index, file] of files.entries()) {
    const { x, y, width } = boxes[index]
    if (![x, y, width].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || x + width > 210)
      throw Error(t('cardInvalid'))
    const canvas = await imageCanvas(file).catch(() => {
      throw Error(t('cardInvalid'))
    })
    try {
      const height = (width * canvas.height) / canvas.width
      if (!(height > 0 && y + height <= 297)) throw Error(t('cardInvalid'))
      if (
        first &&
        x < first.x + first.width &&
        first.x < x + width &&
        y < first.y + first.height &&
        first.y < y + height
      )
        throw Error(t('cardInvalid'))
      first = { x, y, width, height }
      if (purpose.trim()) markPurpose(canvas, purpose.trim())
      const png = await canvasBlob(canvas)
      const image = await doc.embedPng(await png.arrayBuffer())
      page.drawImage(image, {
        x: x * pt,
        y: (297 - y - height) * pt,
        width: width * pt,
        height: height * pt
      })
    } finally {
      canvas.width = canvas.height = 0
    }
  }
  return doc.save()
}
