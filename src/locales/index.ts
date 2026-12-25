import { zhCN } from './zh-CN'
import { enUS } from './en-US'

export const languages = { 'zh-CN': zhCN, 'en-US': enUS } as const
export type Locale = keyof typeof languages
export type MessageKey = keyof typeof zhCN
type Fields<S extends string> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Fields<Rest>
  : never
export type StaticKey = { [K in MessageKey]: Fields<(typeof zhCN)[K]> extends never ? K : never }[MessageKey]
type Params<K extends MessageKey> =
  Fields<(typeof zhCN)[K]> extends never ? [] : [Record<Fields<(typeof zhCN)[K]>, string | number>]

// Core modules can format messages without importing Vue, storage or the DOM.
// The browser entry supplies the reactive preference before mounting the single workspace.
let current: () => Locale = () => 'zh-CN'
export function bindLocale(read: () => Locale) {
  current = read
}
export function t<K extends MessageKey>(key: K, ...args: Params<K>): string {
  const values: Record<string, string | number> | undefined = args[0]
  return languages[current()][key].replace(/\{(\w+)\}/g, (token, field: string) =>
    String(values?.[field] ?? token)
  )
}

export function detectLocale(saved: string | null, browser: string): Locale {
  if (saved === 'en-US' || saved === 'zh-CN') return saved
  return /^zh(?:-|$)/i.test(browser) ? 'zh-CN' : 'en-US'
}
