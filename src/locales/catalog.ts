import type { StaticKey } from './index'
import type { BatchId, Launch } from '@/services/tools'

export const batchLabels: Record<BatchId, StaticKey> = {
  extract: 'extract',
  split: 'batchSplit',
  watermark: 'batchStamp',
  images: 'batchImages',
  compress: 'batchCompress',
  rename: 'batchRename'
}
export const batchActions = { ...batchLabels, contract: 'contract' } as const
export type BatchAction = keyof typeof batchActions
export const batchHints: Record<BatchAction, StaticKey> = {
  contract: 'contractHint',
  extract: 'batchExtractHint',
  split: 'batchSplitHint',
  watermark: 'batchStampHint',
  images: 'batchImagesHint',
  compress: 'batchCompressHint',
  rename: 'batchRenameHint'
}

// 只允许打包时内置的图标，用户数据不参与 HTML 拼接。
export const catalog = [
  [
    'extractTab',
    'extract',
    'extractHint',
    'jade',
    '<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M7 2h9a2 2 0 0 1 2 2v6M9 14h12m-4-4 4 4-4 4"/>'
  ],
  [
    'merge',
    'merge',
    'mergeHint',
    'blue',
    '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><path d="M6.5 15v1a2 2 0 0 0 2 2H12m5.5-3v1a2 2 0 0 1-2 2H12m0-3v7"/>'
  ],
  [
    'splitTab',
    'split',
    'splitHint',
    'orange',
    '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 12M8 16 21 4"/>'
  ],
  [
    'organize',
    'organize',
    'organizeHint',
    'iris',
    '<rect x="3" y="3" width="7" height="8" rx="1.4"/><rect x="14" y="3" width="7" height="8" rx="1.4"/><path d="M3 17h18m-15-3-3 3 3 3m12-6 3 3-3 3"/>'
  ],
  [
    'imageChoose',
    'compose',
    'composeHint',
    'blue',
    '<rect x="2.5" y="2.5" width="16" height="16" rx="3"/><path d="m3 15 5-5 4 4 2-2 4 4M22 7v12a3 3 0 0 1-3 3H7"/><circle cx="13.5" cy="7.5" r="1.4"/>'
  ],
  [
    'toImages',
    'images',
    'imagesHint',
    'jade',
    '<path d="M9 21H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l5 5v2M12 2v6h6"/><rect x="9" y="11" width="13" height="11" rx="2"/><path d="m10 20 4-5 3 4 2-2 3 3"/>'
  ],
  [
    'toStamp',
    'stamp',
    'stampHint',
    'iris',
    '<path d="M12 2C10 5 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 14 5 12 2ZM8 15a4 4 0 0 0 4 4"/>'
  ],
  [
    'batchButton',
    'batch',
    'batchHint',
    'orange',
    '<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>'
  ]
] as const satisfies readonly (readonly [Launch, StaticKey, StaticKey, string, string])[]
