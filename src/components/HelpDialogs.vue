<script setup lang="ts">
import { useSettings } from '@/stores/settings'
import { vModal } from '@/app/modal'
const ui = useSettings()
const emit = defineEmits<{ reset: [] }>()
const terms = document.querySelector<HTMLTemplateElement>('#notices')?.content.textContent
function close() {
  ui.dialog = null
}
</script>

<template>
  <dialog id="keyHelp" v-if="ui.dialog === 'keys'" v-modal @cancel="close" aria-labelledby="keyTitle">
    <div class="row">
      <h2 id="keyTitle">快捷键与操作</h2>
      <button id="closeKeys" @click="close">关闭</button>
    </div>
    <dl>
      <dt>工作台打开文件</dt>
      <dd>
        <kbd>Ctrl</kbd>
        +
        <kbd>O</kbd>
      </dd>
      <dt>连续选页</dt>
      <dd>
        <kbd>Shift</kbd>
        + 单击
      </dd>
      <dt>放大页面</dt>
      <dd>双击缩略图</dd>
      <dt>大图翻页</dt>
      <dd>
        <kbd>←</kbd>
        <kbd>→</kbd>
      </dd>
      <dt>聚焦手柄后移动页面</dt>
      <dd>
        <kbd>Alt</kbd>
        +
        <kbd>←</kbd>
        /
        <kbd>→</kbd>
      </dd>
      <dt>移至开头或末尾</dt>
      <dd>
        <kbd>Alt</kbd>
        +
        <kbd>Home</kbd>
        /
        <kbd>End</kbd>
      </dd>
      <dt>取消拖动或关闭弹窗</dt>
      <dd><kbd>Esc</kbd></dd>
    </dl>
  </dialog>
  <dialog id="leave" v-if="ui.dialog === 'leave'" v-modal @cancel="close" aria-labelledby="leaveTitle">
    <h2 id="leaveTitle">返回工作台？</h2>
    <p>当前文件和编辑记录将被清空。请先下载需要保留的结果。</p>
    <form method="dialog" class="bar">
      <button value="stay" @click.prevent="close">继续编辑</button>
      <button class="main" value="home" @click.prevent="emit('reset')">返回工作台</button>
    </form>
  </dialog>
  <dialog id="info" v-if="ui.dialog === 'help' || ui.dialog === 'license'" v-modal @cancel="close">
    <div class="row">
      <strong>PageCut</strong>
      <button id="close" @click="close">关闭 ×</button>
    </div>
    <div id="tips" v-show="ui.dialog === 'help'">
      <h2>如何提取页面？</h2>
      <ol>
        <li>选择 PDF，确认文件名和总页数。</li>
        <li>输入 50-80，即可选中第 50 到 80 页，共 31 页。页码按文件中的实际顺序计算，封面算第 1 页。</li>
        <li>点击下载，浏览器会保存新文件，原文件保持不变。</li>
      </ol>
      使用「奇数页」「偶数页」「反选」「倒序」可快速调整选区。删除、旋转或移动后可撤销，点击「下载整份
      PDF」保存全部编辑结果。点击缩略图可选择或取消页面，按住 Shift
      点击可连续选择。点击放大镜查看大图，用左右方向键翻页。多段按输入顺序合并，重复页只保留一次。
      <h2>如何调整页面顺序？</h2>
      在单份 PDF
      的「提取页面」中拖动缩略图，按橙色插入线放下。触屏请拖右下角的六点手柄。选中多页后可勾选「成组移动已选页」。手柄获得焦点后可按
      Alt + 左右方向键前后移动，或按 Alt + Home / End 移至首尾。排序后下载整份 PDF
      可保留所有页面，下载选页仅导出勾选内容。
      <h2>如何拆分 PDF？</h2>
      选择一份 PDF 后切换到「拆分
      PDF」。从原文件全部页面开始拆分，提取页码独立保留。自定义区间用分号分文件，如
      1-3;4,6。可从清单单独下载，也可打包为 ZIP。
      <h2>如何合并 PDF？</h2>
      同时选择多份 PDF，或在选页时点击「添加
      PDF」。拖动序号或点击箭头排序，为每份文件选页，预览合并结果后下载。交叉合并适用于分别扫描的正反面。
      <br />
      <h2>如何转换图片、加水印或批量处理？</h2>
      首页可直接选择图片转 PDF、PDF
      转图片、添加水印或批量处理。已打开文档时可在编辑区选择对应操作。批量结果请在关闭窗口前下载。
      <br />
      <br />
      暂不支持加密文件。书签、交互表单和数字签名可能无法保留。请勿用作敏感信息脱敏工具。
    </div>
    <pre id="terms" v-show="ui.dialog === 'license'">{{ terms }}</pre>
  </dialog>
</template>
