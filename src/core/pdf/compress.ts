import { documentBytes, type DocumentEntry } from './document'

export async function compress(entry: DocumentEntry) {
  const bytes = await documentBytes(entry)
  const compact = await entry.source.save({ useObjectStreams: true })
  return compact.length < bytes.length
    ? { data: compact, detail: '减少 ' + Math.round((1 - compact.length / bytes.length) * 100) + '%' }
    : { data: bytes, detail: '保留原大小' }
}
