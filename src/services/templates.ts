import { t } from '@/locales'
import { defaultStamp, type Stamp } from '@/core/pdf/watermark'

// 兼容旧版模板。只读取已知样式字段，绝不持久化文件、图像或文档内容。
const key = 'pagecut.stamp.v1'
export function saveTemplate(settings: Stamp) {
  const { text, font, color, size, opacity, layout, angle } = settings
  localStorage.setItem(key, JSON.stringify({ text, font, color, size, opacity, layout, angle }))
}
export function restoreTemplate(): Stamp {
  const data = JSON.parse(localStorage.getItem(key) || 'null')
  if (!data) throw Error(t('noTemplate'))
  const defaults = defaultStamp()
  for (const [key, value] of Object.entries(defaults)) {
    if (typeof data[key] !== typeof value) throw Error(t('templateError'))
  }
  const { text, font, color, size, opacity, layout, angle } = data
  return { text, font, color, size, opacity, layout, angle }
}
export function deleteTemplate() {
  localStorage.removeItem(key)
}
