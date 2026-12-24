<p align="center">
  <img src="src/logo.svg" width="88" height="88" alt="">
</p>
<h1 align="center">PageCut</h1>
<p align="center">
  <strong>Your PDFs stay yours.</strong><br>
  你的 PDF，始终留在你的设备上。
</p>
<p align="center">
  <a href="https://fat2man.github.io/PageCut/"><strong>在线体验</strong></a>
  · <a href="https://github.com/Fat2man/PageCut/releases/latest/download/PageCut.html"><strong>下载离线版</strong></a>
  · <a href="https://github.com/Fat2man/PageCut/releases">版本记录</a>
  · <a href="#使用">使用说明</a>
  · <a href="https://github.com/Fat2man/PageCut/issues">反馈问题</a>
  · <a href="LICENSE">MIT 许可</a>
</p>

PageCut 是一款免费开源的中文 PDF 页面提取与合并工具。输入页码或点击缩略图，可以从一份 PDF 中提取页面，也可以把多份 PDF 的指定页面合并成新文件。在线版和离线版都无需安装或注册，PDF 只在浏览器本地处理，不会上传。

## 界面预览

| ① 选择 PDF 或试用示例 | ② 预览选页，确认导出页数 |
| :---: | :---: |
| [![首页，支持拖放、选择文件或试用示例](docs/preview.png)](docs/preview.png) | [![选页界面，从 200 页中提取第 50 至 80 页，共 31 页](docs/selection.png)](docs/selection.png) |

## 使用

使用桌面版 Chrome、Edge 或 Firefox，任选一种方式打开 PageCut。

- **在线使用** · [打开 PageCut](https://fat2man.github.io/PageCut/)，联网加载页面后即可断网处理文件。
- **离线使用** · [下载 PageCut.html](https://github.com/Fat2man/PageCut/releases/latest/download/PageCut.html)，保存后双击打开，无需联网。如果下载的是项目压缩包，请先解压，再打开 [dist/PageCut.html](dist/PageCut.html)。

### 提取页面

1. 拖入一个 PDF 或点击「选择 PDF 文件」。也可以先试用内置的 200 页示例。
2. 输入页码或点击缩略图。封面是第 1 页，按文件实际位置计数，可能与印刷页码不同。
3. 确认按钮上的页数并下载。浏览器会将选中的页面保存为一份新 PDF，原文件保持不变。

### 缩略图与放大预览

- 单击缩略图选择或取消该页，按住 Shift 点击另一页可追加整段。已选页面保留原顺序，新选页面追加到末尾。页码框与选中状态同步更新。
- 在「跳至」中输入页码并点击「定位」可滚动到对应页面，不改变选择。点击「页面预览」可收起或展开网格。
- 双击缩略图或点击右上角的放大镜查看大图。可用左右方向键翻页，在大图中选择或取消当前页，按 Esc 关闭。
- 页码输入无效时先修正或清空，再继续点选。浏览器不支持预览或文件无法渲染时，仍可使用页码框导出。

### 合并 PDF

1. 同时拖入或选择多份 PDF，也可以在提取页面时点击「添加 PDF」。已有页码会保留，原来未填写页码的文件默认选中全部页面。
2. 拖动左侧序号或点击上下箭头调整顺序。「按文件名排序」会将第 2 份排在第 10 份之前。同名文件可独立选页。
3. 为每份文件输入页码，或点击「预览选页」在下方点选缩略图。每份文件至少保留一页。移除文件后若只剩一份，会回到单文件提取并保留页码。
4. 选择合并方式，核对总页数。可点击「预览合并结果」查看最终页序，再点击「合并下载」保存为 `PageCut-合并.pdf`。调整文件、页码或合并方式后可重新预览。

| 合并方式 | 两份文件分别选中 A1、A2 和 B1、B2 时的结果 |
| --- | --- |
| 按文件顺序 | A1、A2、B1、B2 |
| 文件间插入空白页 | A1、A2、空白页、B1、B2。空白页沿用上一页的尺寸和旋转角度 |
| 正反面交叉 | A1、B1、A2、B2 |
| 正反面交叉（背面倒序） | A1、B2、A2、B1 |

交叉合并适合单面扫描仪分两次扫描的文档。第一份放正面，第二份放背面。两份所选页数应相同，也允许正面多一页作为末页。若有文件读取失败，界面会列出未添加的文件，请核对文件列表后再下载。

[![三份 PDF 分别选页后合并为 10 页](docs/merge.png)](docs/merge.png)

## 页码规则

区间包含首尾页，可用 `-`、`–`、`—` 或「至」连接。多段用中文或英文逗号分隔，按输入顺序合并，重复页面只保留第一次出现的位置。

| 输入 | 输出 |
| --- | --- |
| `50-80` | 第 50 至 80 页，共 31 页 |
| `7` | 仅第 7 页 |
| `5至8` | 第 5 至 8 页，共 4 页 |
| `9, 2-4，3` | 按顺序输出 9、2、3、4，共 4 页 |

页码为空或输入无效时，下载按钮会停用。若提示页码越界，请核对文件总页数。若输入了 `80-50` 这样的倒序区间，请改为 `50-80`。

## 注意事项

- 不支持加密文件。大型扫描件需要较多内存，处理时界面可能短暂停顿。
- 复制原始页面，不重新栅格化。书签、表单、跨页链接和数字签名可能失效。页面引用可能携带其他对象，请勿用于机密内容脱敏。
- 组织管理的浏览器可能禁止本地 HTML 或下载，请使用允许此操作的设备。

## 目录结构

```
PageCut/
├── docs/
│   ├── preview.png          # 首页截图
│   ├── selection.png        # 选页界面截图
│   └── merge.png            # 合并界面截图
├── dist/
│   └── PageCut.html         # 可独立使用的单文件成品
├── src/                     # 项目源代码
│   ├── core.js              # PDF 核心处理逻辑
│   ├── preview.js           # 离线资源加载、缩略图和大图预览
│   ├── ui.js                # 用户交互
│   ├── logo.svg             # README 和应用共用的标志
│   └── index.template.html  # 页面模板
├── scripts/                 # 构建脚本
│   └── build.js
└── tests/                   # 自动化测试
    ├── test.js              # 页码、提取和合并测试
    └── browser.js           # 离线浏览器测试
```

## 开发

项目使用原生 HTML、CSS 和 JavaScript，pdf-lib 负责提取与合并，PDF.js 负责预览。开发建议使用 Node.js 22.13 或更高版本。以下命令均在包含 `package.json` 的项目根目录执行。

首次开发或 `package-lock.json` 变化后，按锁文件安装依赖。首次安装通常需要联网。

```sh
npm ci --ignore-scripts
```

修改 `src/` 下的源码后，运行测试并重新构建。

```sh
npm test
npm run build
npm run test:browser
```

- `npm test` 运行 [tests/test.js](tests/test.js)，验证页码规则、200 页文档提取、顺序合并、空白页和正反面交叉合并。测试不会更新 HTML，也不覆盖浏览器交互。
- `npm run build` 运行 [scripts/build.js](scripts/build.js)，将 Logo、pdf-lib、PDF.js、业务脚本和开源许可嵌入页面模板。构建会覆盖 `dist/PageCut.html`，请在 `src/` 中修改界面和逻辑。
- `npm run test:browser` 使用 Playwright 驱动本机 Chrome，断网打开构建后的 HTML，验证预览、选页和导出。设置环境变量 `PAGECUT_BROWSER=msedge` 可切换至本机 Edge。

预览资源、标准字体、字符映射和图像解码器按文件压缩嵌入，运行时按需解压。构建会将 PDF.js Worker 适配为经典 Worker，以支持直接打开本地 HTML。升级 PDF.js 后需重新验证断网预览与 Worker 释放。缩略图最多并发渲染两页，离开可视区域和预加载范围后释放画布。

### 在线部署

将更新后的 `dist/PageCut.html` 或 [部署工作流](.github/workflows/pages.yml) 推送到 `main` 后，GitHub Actions 会把成品作为站点的 `index.html` 发布到 GitHub Pages。也可以在 [Actions](https://github.com/Fat2man/PageCut/actions/workflows/pages.yml) 中选择 `main` 手动部署。离线下载链接始终指向最新正式版。

### 手动验收

1. 断网打开构建后的 `dist/PageCut.html`，点击「试用 200 页示例文件」，确认默认输入为 `50-80`，下载按钮显示 31 页。
2. 下载并打开生成的 PDF，确认共 31 页，首页显示 `Page 50`，末页显示 `Page 80`。
3. 输入 `80-50`，确认出现错误提示且无法下载。改为 `9, 2-4，3`，确认提示消失，下载结果依次为第 9、2、3、4 页。
4. 点击「更换文件」，选择另一份未加密 PDF，确认文件名和总页数已更新，页码框为空，输入有效页码后可下载。

## 许可

PageCut 采用 [MIT 许可](LICENSE)。在页面底部点击「开源许可 · MIT」可查看项目和依赖的许可全文。
