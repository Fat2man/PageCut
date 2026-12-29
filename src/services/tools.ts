import { composeCard } from '@/core/image/card'
import { signPages } from '@/core/pdf/sign'
import { optimizePDF } from '@/core/pdf/compress'
import { cropPages } from '@/core/pdf/crop'
import { findBlanks } from '@/core/pdf/blanks'
import { extractText } from '@/core/pdf/text'
import { numberPages } from '@/core/pdf/numbers'
import { extract, mergePDF } from '@/core/pdf/merge'
import { applyEdit } from '@/core/pdf/history'
import { splitPlan } from '@/core/pdf/split'
import { compose } from '@/core/image/compose'
import { exportImages } from '@/core/image/export'
import { stampedPDF } from '@/core/pdf/watermark'
import { documentBytes } from '@/core/pdf/document'

import { compress } from '@/core/pdf/compress'

// 保留每个执行器的具体签名。单文件和多文件工具不能互换输入。
export const tools = {
  composeCard: { execute: composeCard, batch: false, workflow: false },
  signPages: { execute: signPages, batch: false, workflow: false },
  optimizePDF: { execute: optimizePDF, batch: false, workflow: false },
  cropPages: { execute: cropPages, batch: false, workflow: false },
  findBlanks: { execute: findBlanks, batch: false, workflow: false },
  extractText: { execute: extractText, batch: false, workflow: false },
  numberPages: { execute: numberPages, batch: false, workflow: false },
  extract: { execute: extract, batch: true, workflow: true },
  merge: { execute: mergePDF, batch: false, workflow: false },
  organize: { execute: applyEdit, batch: false, workflow: false },
  split: { execute: splitPlan, batch: true, workflow: false },
  compose: { execute: compose, batch: false, workflow: false },
  images: { execute: exportImages, batch: true, workflow: false },
  watermark: { execute: stampedPDF, batch: true, workflow: true },
  compress: { execute: compress, batch: true, workflow: true },
  rename: { execute: documentBytes, batch: true, workflow: false }
} as const
export type ToolId = keyof typeof tools
export type BatchId = { [K in ToolId]: (typeof tools)[K]['batch'] extends true ? K : never }[ToolId]

export type WorkflowId = { [K in ToolId]: (typeof tools)[K]['workflow'] extends true ? K : never }[ToolId]
// 入口标识保持与旧版自动化测试一致，执行层无需依赖本地化资源或组件。
export const launchers = {
  extractTab: 'extract',
  merge: 'merge',
  splitTab: 'split',
  organize: 'organize',
  imageChoose: 'compose',
  toImages: 'images',
  toStamp: 'watermark',
  batchButton: 'batch'
} as const satisfies Record<string, ToolId | 'batch'>
export type Launch = keyof typeof launchers
