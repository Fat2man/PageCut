import { Archive } from '@/services/archive'

export type PackMode = 'single' | 'count' | 'size'
export interface PackPolicy {
  mode: PackMode
  limit: number
}
export type PackageState = 'packReady' | 'packStarted' | 'packReleased'
export interface BatchPackage {
  id: number
  name: string
  entries: Map<string, Uint8Array>
  names: string[]
  bytes: number
  oversized: boolean
  sealed: boolean
  state: PackageState
  revoke?: () => void
}
const MiB = 1024 * 1024
const encoder = new TextEncoder()

// STORE records from ZipPassThrough: local header, descriptor, central header,
// two UTF-8 names. The 22 byte end record is counted once per part.
export function packageEntryBytes(name: string, data: Uint8Array) {
  return 92 + 2 * encoder.encode(name).length + data.byteLength
}
export class BatchPackages {
  readonly parts: BatchPackage[] = []
  resident = 0
  constructor(
    readonly policy: PackPolicy,
    private prefix: string
  ) {
    if (policy.mode !== 'single' && (!Number.isSafeInteger(policy.limit) || policy.limit < 1))
      throw RangeError('Invalid package limit')
  }
  get paused() {
    return this.resident >= 128 * MiB
  }
  seal() {
    const last = this.parts.at(-1)
    if (last) last.sealed = true
  }
  append(files: Map<string, Uint8Array>) {
    const ids = new Set<number>()
    const maxBytes = this.policy.mode === 'size' ? this.policy.limit * MiB : Infinity
    const maxFiles = this.policy.mode === 'count' ? this.policy.limit : Infinity
    for (const [name, data] of files) {
      const size = packageEntryBytes(name, data)
      let part = this.parts.at(-1)
      if (part && !part.sealed && part.bytes + size > maxBytes) part.sealed = true
      if (!part || part.sealed) {
        const id = this.parts.length + 1
        part = {
          id,
          name: this.prefix + '_' + String(id).padStart(3, '0') + '.zip',
          entries: new Map(),
          names: [],
          bytes: 22,
          oversized: size + 22 > maxBytes,
          sealed: false,
          state: 'packReady'
        }
        this.parts.push(part)
      }
      part.entries.set(name, data)
      part.names.push(name)
      part.bytes += size
      this.resident += data.byteLength
      ids.add(part.id)
      if (part.names.length >= maxFiles || part.bytes >= maxBytes) part.sealed = true
    }
    return [...ids]
  }
  download(part: BatchPackage, save: (blob: Blob, name: string) => () => void) {
    if (!part.sealed || part.state === 'packReleased') return
    const archive = new Archive()
    try {
      for (const [name, data] of part.entries) archive.add(name, data)
      const revoke = save(archive.finish(), part.name)
      part.revoke?.()
      part.revoke = revoke
      part.state = 'packStarted'
    } catch (error) {
      archive.cancel()
      throw error
    }
  }
  release(part: BatchPackage) {
    if (part.state !== 'packStarted') return
    part.revoke?.()
    part.revoke = undefined
    for (const data of part.entries.values()) this.resident -= data.byteLength
    part.entries.clear()
    part.state = 'packReleased'
  }
}
