import type { ObjectDirective } from 'vue'

// 对话框由 v-if 管理，卸载时释放浏览器的模态焦点和背景锁。
export const vModal: ObjectDirective<HTMLDialogElement> = {
  mounted(dialog) {
    dialog.showModal()
  },
  beforeUnmount(dialog) {
    if (dialog.open) dialog.close()
  }
}
