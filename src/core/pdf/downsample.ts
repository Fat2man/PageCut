import { JpegEmbedder, PDFName, PDFNumber, PDFRawStream, type PDFDocument } from 'pdf-lib'
import type { TaskContext } from '../task/manager'
import { canvasBlob, makeCanvas } from '../image/canvas'

const name = PDFName.of
// Leave masks, transfer functions, optional content, custom decoding and other
// image semantics untouched. A soft mask may itself look like a plain gray image.
const plainKeys = new Set(
  ['Type', 'Subtype', 'Width', 'Height', 'BitsPerComponent', 'ColorSpace', 'Filter', 'Length'].map(name)
)

async function inflate(bytes: Uint8Array, size: number, ctx: TaskContext) {
  const source = new Blob([bytes.slice()]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader = source.getReader()
  const result = new Uint8Array(size)
  let offset = 0
  try {
    while (true) {
      ctx.checkpoint()
      const { done, value } = await reader.read()
      if (done) return offset === size ? result : undefined
      if (value.length > size - offset) return
      result.set(value, offset)
      offset += value.length
    }
  } finally {
    await reader.cancel()
  }
}

async function decode(stream: PDFRawStream, width: number, height: number, ctx: TaskContext) {
  const filter = stream.dict.lookup(name('Filter'))
  const color = stream.dict.lookup(name('ColorSpace'))
  const gray = color === name('DeviceGray')
  if (!gray && color !== name('DeviceRGB')) return
  const bytes = stream.contents
  if (filter === name('DCTDecode')) {
    const jpeg = bytes.slice()
    const info = await JpegEmbedder.for(jpeg)
    if (
      info.width !== width ||
      info.height !== height ||
      info.bitsPerComponent !== 8 ||
      name(info.colorSpace) !== color
    )
      return
    // An embedded EXIF orientation can be applied by the browser but ignored
    // by a PDF reader. Skip APP1 and use the PDF's device colors for decoding.
    const header = new DataView(jpeg.buffer)
    for (let i = 2; i + 3 < jpeg.length && jpeg[i] === 255;) {
      const marker = jpeg[i + 1]
      if (marker === 0xda) break
      if (marker === 0xe1) return
      i += 2 + header.getUint16(i + 2)
    }
    return createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' })
  }
  if (filter && filter !== name('FlateDecode')) return
  const expected = width * height * (gray ? 1 : 3)
  const pixels = filter ? await inflate(bytes, expected, ctx) : bytes
  if (!pixels || pixels.length !== expected) return
  const image = new ImageData(width, height)
  const data = image.data
  for (let p = 0, i = 0; i < data.length; i += 4) {
    data[i] = pixels[p++]
    data[i + 1] = gray ? data[i] : pixels[p++]
    data[i + 2] = gray ? data[i] : pixels[p++]
    data[i + 3] = 255
  }
  return createImageBitmap(image)
}

async function shrink(stream: PDFRawStream, edge: number, quality: number, ctx: TaskContext) {
  const { dict } = stream
  if (dict.keys().some((key) => !plainKeys.has(key))) return
  if (dict.lookup(name('BitsPerComponent'), PDFNumber).asNumber() !== 8) return
  const width = dict.lookup(name('Width'), PDFNumber).asNumber()
  const height = dict.lookup(name('Height'), PDFNumber).asNumber()
  if (
    ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 32767) ||
    width * height > 20_000_000 ||
    stream.contents.length > 64 * 1024 * 1024
  )
    return
  const bitmap = await decode(stream, width, height, ctx)
  if (!bitmap) return
  const scale = Math.min(1, edge / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  let canvas: HTMLCanvasElement | undefined
  try {
    ctx.checkpoint()
    if (bitmap.width !== width || bitmap.height !== height) return
    canvas = makeCanvas(w, h)
    const draw = canvas.getContext('2d')!
    draw.imageSmoothingQuality = 'high'
    draw.drawImage(bitmap, 0, 0, w, h)
    const blob = await canvasBlob(canvas, 'image/jpeg', quality)
    if (blob.size >= stream.contents.length) return
    return dict.context.stream(new Uint8Array(await blob.arrayBuffer()), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: w,
      Height: h,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'DCTDecode'
    })
  } finally {
    bitmap.close()
    if (canvas) canvas.width = canvas.height = 0
  }
}

export async function downsample(pdf: PDFDocument, edge: number, quality: number, ctx: TaskContext) {
  const images = pdf.context
    .enumerateIndirectObjects()
    .filter(
      ([, object]) => object instanceof PDFRawStream && object.dict.lookup(name('Subtype')) === name('Image')
    )
  const masks = new Set(
    images.flatMap(([, image]) => {
      const dict = (image as PDFRawStream).dict
      return [dict.get(name('Mask')), dict.get(name('SMask'))]
    })
  )
  let count = 0
  for (const [index, [ref, stream]] of images.entries()) {
    await ctx.yield()
    if (stream instanceof PDFRawStream && !masks.has(ref)) {
      try {
        const replacement = await shrink(stream, edge, quality, ctx)
        ctx.checkpoint()
        if (replacement) {
          pdf.context.assign(ref, replacement)
          count++
        }
      } catch {
        // Unsupported or damaged images keep their original stream.
        ctx.checkpoint()
      }
    }
    ctx.progress(index + 1, images.length)
  }
  return count
}
