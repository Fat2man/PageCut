import type { BatchId, Launch } from '@/services/tools'

export const batchLabels: Record<BatchId, string> = {
  extract: '提取页面',
  split: '固定页数拆分',
  watermark: '添加文字水印',
  images: '转图片',
  compress: '无损压缩尝试',
  rename: '批量重命名'
}
export const batchHints: Record<BatchId, string> = {
  extract: '每份文件各生成一份 PDF。统一页码越界时只跳过该文件。',
  split: '每份文件从第一页起按固定页数拆分，末份保留剩余页。',
  watermark: '保留全部页面，指定页添加 20% 不透明度、倾斜 30° 的平铺文字水印。',
  images: '按所选范围逐页导出，分辨率 144 DPI。',
  compress: '尝试压缩 PDF 对象流，不降低图片分辨率。若体积未减小则保留输入文件。',
  rename: '按列表顺序添加三位序号，填写统一前缀可替换原文件名。'
}

// 只允许打包时内置的图标，用户数据不参与 HTML 拼接。
export const catalog = [
  [
    'extractTab',
    '提取页面',
    '选取指定页面，另存为 PDF',
    'jade',
    '<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M7 2h9a2 2 0 0 1 2 2v6M9 14h12m-4-4 4 4-4 4"/>'
  ],
  [
    'merge',
    '合并 PDF',
    '合并多份文件，自由排列顺序',
    'blue',
    '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><path d="M6.5 15v1a2 2 0 0 0 2 2H12m5.5-3v1a2 2 0 0 1-2 2H12m0-3v7"/>'
  ],
  [
    'splitTab',
    '拆分 PDF',
    '按页数、范围或书签拆分',
    'orange',
    '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 12M8 16 21 4"/>'
  ],
  [
    'organize',
    '整理页面',
    '拖拽排序、旋转或删除页面',
    'iris',
    '<rect x="3" y="3" width="7" height="8" rx="1.4"/><rect x="14" y="3" width="7" height="8" rx="1.4"/><path d="M3 17h18m-15-3-3 3 3 3m12-6 3 3-3 3"/>'
  ],
  [
    'imageChoose',
    '图片转 PDF',
    '多图排版，生成一份 PDF',
    'blue',
    '<rect x="2.5" y="2.5" width="16" height="16" rx="3"/><path d="m3 15 5-5 4 4 2-2 4 4M22 7v12a3 3 0 0 1-3 3H7"/><circle cx="13.5" cy="7.5" r="1.4"/>'
  ],
  [
    'toImages',
    'PDF 转图片',
    '导出高清图片或拼接长图',
    'jade',
    '<path d="M9 21H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l5 5v2M12 2v6h6"/><rect x="9" y="11" width="13" height="11" rx="2"/><path d="m10 20 4-5 3 4 2-2 3 3"/>'
  ],
  [
    'toStamp',
    '添加水印',
    '添加文字或图片，实时预览',
    'iris',
    '<path d="M12 2C10 5 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 14 5 12 2ZM8 15a4 4 0 0 0 4 4"/>'
  ],
  [
    'batchButton',
    '批量处理',
    '多份文件统一处理，打包下载',
    'orange',
    '<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>'
  ]
] as const satisfies readonly (readonly [Launch, string, string, string, string])[]
