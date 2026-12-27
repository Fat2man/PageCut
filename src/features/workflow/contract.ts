import { t } from '@/locales'

const key = 'pagecut.contract.v1'
const steps = ['extractLast', 'watermark', 'rename'] as const

// A single, versioned preset. Never serialize a batch job or a DocumentEntry.
function config(text: unknown, prefix: unknown) {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 100 ||
    typeof prefix !== 'string' ||
    prefix.length > 48
  )
    throw Error(t('templateError'))
  return { text: text.trim(), prefix: prefix.trim() }
}

export function saveContract(text: string, prefix: string) {
  if (!text.trim()) throw Error(t('enterStamp'))
  const preset = { version: 1, steps, ...config(text, prefix) }
  localStorage.setItem(key, JSON.stringify(preset))
}

export function loadContract() {
  const raw = localStorage.getItem(key)
  if (!raw) throw Error(t('noTemplate'))
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw Error(t('templateError'))
  }
  if (data?.version !== 1 || JSON.stringify(data.steps) !== JSON.stringify(steps))
    throw Error(t('templateError'))
  return config(data.text, data.prefix)
}

export function deleteContract() {
  localStorage.removeItem(key)
}
