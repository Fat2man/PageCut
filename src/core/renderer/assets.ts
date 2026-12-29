import { t } from '@/locales'

let assets: Record<string, string> | undefined
export async function unpack(name: string) {
  const packed = (assets ??= JSON.parse(document.getElementById('assets')!.textContent!) as Record<
    string,
    string
  >)
  if (!Object.hasOwn(packed, name)) throw Error(t('resource'))
  const bytes = Uint8Array.from(atob(packed[name]), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
export async function assetURL(name: string) {
  return URL.createObjectURL(new Blob([await unpack(name)], { type: 'text/javascript' }))
}
