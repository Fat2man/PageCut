import { t } from '@/locales'
import * as PDFLib from 'pdf-lib'
import { makeCanvas, canvasBlob } from '../image/canvas'
export interface Stamp {
  text: string
  font: string
  color: string
  size: number
  opacity: number
  layout: 'tile' | 'bottom' | 'center'
  angle: number
  image?: HTMLCanvasElement
}
export function defaultStamp(): Stamp {
  return {
    text: t('defaultStamp'),
    font: 'sans-serif',
    color: '#344a58',
    size: 28,
    opacity: 20,
    layout: 'tile',
    angle: -30
  }
}

// The layer uses the page's visible orientation. Only the watermark becomes
// a PNG; the original PDF text and drawings stay in their original form.
export function pageBox(page: PDFLib.PDFPage) {
  const box = page.getCropBox()
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  const sideways = angle === 90 || angle === 270
  return {
    width: sideways ? box.height : box.width,
    height: sideways ? box.width : box.height,
    x: box.x + (angle === 90 || angle === 180 ? box.width : 0),
    y: box.y + (angle >= 180 ? box.height : 0),
    rotate: PDFLib.degrees(angle)
  }
}

export function stampLayer({ width, height }: { width: number; height: number }, settings: Stamp) {
  const { text, font, color, size, opacity, layout, angle, image } = settings
  const scale = Math.min(3, 2000 / Math.max(width, height))
  const canvas = makeCanvas(width * scale, height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.globalAlpha = opacity / 100
  ctx.fillStyle = color
  ctx.font = '600 ' + size + 'px ' + font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const w = image ? size * 4 : ctx.measureText(text).width
  const h = image ? (w * image.height) / image.width : size * 1.2
  const radians = (angle * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians)),
    sin = Math.abs(Math.sin(radians))
  const extentW = w * cos + h * sin,
    extentH = w * sin + h * cos
  const fit = Math.min(1, (width * 0.9) / extentW, (height * 0.9) / extentH)
  function draw(x: number, y: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(radians)
    ctx.scale(fit, fit)
    if (image) ctx.drawImage(image, -w / 2, -h / 2, w, h)
    else ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  if (layout === 'tile') {
    const cols = Math.max(1, Math.min(40, Math.floor(width / (extentW * fit + 30))))
    const rows = Math.max(1, Math.min(60, Math.floor(height / (extentH * fit + 35))))
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) draw(((col + 0.5) * width) / cols, ((row + 0.5) * height) / rows)
  } else if (layout === 'bottom')
    draw(width * 0.96 - (extentW * fit) / 2, height * 0.96 - (extentH * fit) / 2)
  else draw(width / 2, height / 2)
  return canvas
}

export async function stampedPDF(
  source: PDFLib.PDFDocument,
  indices: number[],
  settings: Stamp,
  signal?: AbortSignal
) {
  const result = await PDFLib.PDFDocument.create()
  const pages = await result.copyPages(source, source.getPageIndices())
  const selected = new Set(indices)
  const layers = new Map<string, PDFLib.PDFImage>()
  for (const [i, page] of pages.entries()) {
    signal?.throwIfAborted()
    result.addPage(page)
    if (!selected.has(i)) continue
    const box = pageBox(page)
    const key = box.width + 'x' + box.height
    if (!layers.has(key)) {
      const layer = stampLayer(box, settings)
      try {
        const blob = await canvasBlob(layer)
        signal?.throwIfAborted()
        layers.set(key, await result.embedPng(await blob.arrayBuffer()))
      } finally {
        layer.width = layer.height = 0
      }
    }
    page.drawImage(layers.get(key)!, box)
  }
  return result.save()
}
