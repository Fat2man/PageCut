import { Zip, ZipPassThrough } from 'fflate'
import { toBuffer } from './download'

// 只在所有文件写入成功后生成 ZIP 目录，取消时不下载半成品。
export class Archive {
  private chunks: BlobPart[] = []
  private zip = new Zip((error, chunk) => {
    if (error) throw error
    this.chunks.push(toBuffer(chunk))
  })
  add(name: string, bytes: Uint8Array) {
    const file = new ZipPassThrough(name)
    this.zip.add(file)
    file.push(bytes, true)
  }
  finish() {
    this.zip.end()
    return new Blob(this.chunks, { type: 'application/zip' })
  }
  cancel() {
    this.zip.terminate()
    this.chunks = []
  }
}
