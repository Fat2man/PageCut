import type { Locale } from '@/locales'
import { defineStore } from 'pinia'

export type Dialog =
  | 'officeProtect'
  | 'officeReceipts'
  | 'officeSign'
  | 'officeOptimize'
  | 'officeCrop'
  | 'officeBlanks'
  | 'officeTextExtract'
  | 'officeNumbers'
  | 'keys'
  | 'leave'
  | 'license'
  | 'help'
  | 'toImages'
  | 'toStamp'
  | 'batchButton'
export const useSettings = defineStore('settings', {
  state: () => ({
    theme: 'system' as 'light' | 'dark' | 'system',
    language: 'en-US' as Locale,
    layout: 'grid' as 'grid' | 'list',
    dialog: null as Dialog | null,
    photos: false,
    status: '',
    error: false
  }),
  actions: {
    notify(text = '', failed = false) {
      this.status = text
      this.error = failed
    }
  }
})
