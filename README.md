<p align="center">
  <img src="https://fat2man.github.io/PageCut/src/assets/logo.svg" width="88" height="88" alt="PageCut">
</p>
<h1 align="center">PageCut</h1>
<p align="center"><strong>English</strong> · <a href="README.zh-CN.md" lang="en">Simplified Chinese</a></p>
<p align="center"><strong>Your PDFs stay yours.</strong></p>
<p align="center">
  <a href="https://fat2man.github.io/PageCut/"><strong>Open PageCut</strong></a>
  · <a href="https://github.com/Fat2man/PageCut/raw/refs/heads/main/dist/PageCut.html"><strong>Download the offline app</strong></a>
  · <a href="https://github.com/Fat2man/PageCut/releases">Releases</a>
  · <a href="#getting-started">Guide</a>
  · <a href="https://github.com/Fat2man/PageCut/issues">Report an issue</a>
  · <a href="LICENSE">MIT license</a>
</p>

PageCut is a free, open-source PDF toolbox that runs in your browser. Reorder a scanned contract, split a book into chapters, or extract the last page of every document in a folder. **Your files stay on your device.** No installation, account, or upload is required. The offline app fits in a single HTML file.

## Getting started

Use a recent desktop version of Chrome or Edge. PageCut supports **English and Simplified Chinese**. On first use, it follows your browser language, with English as the fallback. Use the globe menu in the top-right corner to switch languages without closing your document. If local storage is available, PageCut remembers your choice on this device.

- **Online** — [Open PageCut](https://fat2man.github.io/PageCut/). Once the page loads, you can disconnect from the internet.
- **Offline** — [Save PageCut.html from the main branch](https://github.com/Fat2man/PageCut/raw/refs/heads/main/dist/PageCut.html) and open it in your browser. If you see the HTML source, save the file with its `.html` extension. You can also download the [latest release](https://github.com/Fat2man/PageCut/releases/latest/download/PageCut.html).
- **Try it first** — Click **Try the sample** to open the built-in 200-page document. The default selection, `50-80`, produces a 31-page PDF. The first page reads “Page 50” and the last reads “Page 80”.

From the workspace, click **Open files** or press Ctrl + O (⌘ + O on Mac). You can also choose a tool first. Switch between grid and list views using the buttons above the tools. On desktop, page previews stay on the left while selection and export controls sit on the right. Click **Workspace** to return home. Download any work you want to keep before confirming.

## What you can do

| Task | How to start | Output |
| --- | --- | --- |
| [Extract pages](#extract-and-preview) | Open a PDF and select pages | One PDF in the selected order |
| [Preview](#extract-and-preview) | Double-click a thumbnail | A larger view with keyboard navigation |
| [Select quickly](#page-ranges-and-shortcuts) | Select odd or even pages, invert, or reverse | An updated page range |
| [Reorder](#reorder-pages) | Drag one page or a group | A reordered document or selection |
| [Rotate or delete](#rotate-or-delete-pages) | Select pages in the thumbnail grid | An edited copy with undo support |
| [Split](#split-a-pdf) | Choose one of six split methods | Individual PDFs or a ZIP |
| [Merge](#merge-pdfs) | Open multiple PDFs and arrange the files | One combined PDF |
| [Images to PDF](#images-to-pdf) | Drop JPG, PNG, or WebP files | One PDF with a custom layout |
| [PDF to images](#pdf-to-images) | Choose a range, format, and resolution | One image, a ZIP, or a vertical strip |
| [Watermark](#watermarks) | Preview text or an image on selected pages | A full PDF with the watermark applied |
| [Batch processing](#batch-processing) | Apply one task to several PDFs | A ZIP of successful outputs and a separate JSON report |

## Screenshots

Select a screenshot to enlarge it.

| Workspace | Page selection and editing |
| :---: | :---: |
| [![Workspace](https://fat2man.github.io/PageCut/docs/en/preview.png)](https://fat2man.github.io/PageCut/docs/en/preview.png) | [![Page selection](https://fat2man.github.io/PageCut/docs/en/selection.png)](https://fat2man.github.io/PageCut/docs/en/selection.png) |
| **Split by range** | **Merge and reorder files** |
| [![Split](https://fat2man.github.io/PageCut/docs/en/split.png)](https://fat2man.github.io/PageCut/docs/en/split.png) | [![Merge](https://fat2man.github.io/PageCut/docs/en/merge.png)](https://fat2man.github.io/PageCut/docs/en/merge.png) |
| **Images to PDF** | **PDF to images** |
| [![Image layout](https://fat2man.github.io/PageCut/docs/en/pictures.png)](https://fat2man.github.io/PageCut/docs/en/pictures.png) | [![Image export](https://fat2man.github.io/PageCut/docs/en/export.png)](https://fat2man.github.io/PageCut/docs/en/export.png) |
| **Watermark preview** | **Contract workflow preview** |
| [![Watermark](https://fat2man.github.io/PageCut/docs/en/watermark.png)](https://fat2man.github.io/PageCut/docs/en/watermark.png) | [![Batch jobs](https://fat2man.github.io/PageCut/docs/en/batch.png)](https://fat2man.github.io/PageCut/docs/en/batch.png) |

### Extract and preview

1. Drop a PDF into the workspace or open the file picker. The first physical page counts as page 1, even if the printed page numbers start later.
2. Type a range or click thumbnails. Shift-click adds a span. Double-click or use the magnifier to inspect a page. Use the arrow keys to turn pages and Esc to close the viewer.
3. Check the page count on the download button. The original file remains unchanged.

Jumping to a page does not change the selection. If the preview cannot load, you can still use the range field. Correct or clear invalid input before selecting thumbnails.

### Page ranges and shortcuts

Ranges include both endpoints. Use a hyphen or dash between page numbers and commas between ranges. The first occurrence of a repeated page determines its position. Chinese range separators are also accepted.

| Input | Pages exported |
| --- | --- |
| `7` | Page 7 only |
| `50-80` | Pages 50 through 80, or 31 pages |
| `5–8` | Pages 5 through 8 |
| `9, 2-4,3` | 9, 2, 3, 4 |

Empty or invalid ranges disable extraction. In merge mode, shortcuts apply only to the file being previewed.

| Button | What it does |
| --- | --- |
| **Select all** | Select every page in document order. |
| **Odd pages** / **Even pages** | Select pages by their physical position, starting at 1. |
| **Invert** | Select the remaining pages in document order. |
| **Reverse** | Reverse the selected order. With nothing selected, reverse the entire document. |
| **Clear** | Remove the selection. |

For example, on a five-page document, choose **Odd pages**, then **Invert**, then **Reverse**. The result is pages 4 and 2, in that order.

### Reorder pages

Drag a thumbnail in a single PDF. The orange line indicates the insertion point. Drag near the top or bottom of the grid to scroll. Press Esc or release outside the grid to cancel. On a touchscreen, drag the six-dot handle in the lower-right corner.

- To move a group, select two or more pages, leave at least one page unselected, and enable **Move as a group**. The selected pages move together in document order.
- Click the handle to enter the new starting position. With the handle focused, use Alt + Left or Right to move by one position, or Alt + Home or End to move to the beginning or end.
- Moved pages retain an original-page label. The selection follows the content in the new order. Choose **Download full PDF** for the full document or the page-count download button for the selection.

| Dragging pages 50 and 52 after page 53 | The same pages now occupy positions 52 and 53 |
| :---: | :---: |
| [![Drag a group](https://fat2man.github.io/PageCut/docs/en/order-drag.png)](https://fat2man.github.io/PageCut/docs/en/order-drag.png) | [![Result](https://fat2man.github.io/PageCut/docs/en/order-result.png)](https://fat2man.github.io/PageCut/docs/en/order-result.png) |

### Rotate or delete pages

Select pages, then rotate left or right in 90° increments or choose **Delete selected** to remove them. At least one page must remain. **Undo** restores the previous order, orientation, and selection one step at a time. Download the full edited PDF before closing the workspace.

### Split a PDF

Open **Split PDF**. Splitting uses the current document independently of the extraction selection.

| Method | Example |
| --- | --- |
| Every page | Ten pages produce ten PDFs |
| Fixed page count | Groups of four produce 4, 4, and 2 pages from ten |
| Equal parts | Three parts from ten pages contain 4, 3, and 3 pages |
| Custom ranges | `1-5;6-12;1,13-20` creates three files and reuses the cover |
| Cut points | Enter `3,6` or click thumbnails to split after pages 3 and 6 |
| Top-level bookmarks | Start a file at each distinct chapter page and keep any preliminary pages separately |

Use semicolons to separate files and commas to combine pages within a file. Custom ranges omit unspecified pages. Click a file name to locate its pages. Set a prefix and optionally append page numbers or chapter titles. Choose **Download** for one part or **Download all as ZIP** for every part. Cancelling a ZIP keeps your settings.

Try `1-5;6-24;25-88;89-200` with the sample. The four files contain 5, 19, 64, and 112 pages.

### Merge PDFs

Open multiple files or use **Add PDF**. Drag the numbered handles, press the up and down buttons, or sort by file name. Choose pages for each file independently. Removing all but one file returns to extraction mode.

| Mode | Result for A1, A2 and B1, B2 |
| --- | --- |
| In file order | A1, A2, B1, B2 |
| Insert blank separators | A1, A2, blank, B1, B2 |
| Interleave fronts and backs | A1, B1, A2, B2 |
| Interleave with reversed backs | A1, B2, A2, B1 |

For two-sided scans, put fronts first and backs second. The fronts can have one extra page. Blank separators inherit the preceding page’s size and orientation. Preview the result and check for skipped files before downloading.

### Images to PDF

Open **Images to PDF**, add JPG, PNG, or WebP files, and drag to reorder. A4 and A3 support portrait, landscape, or automatic orientation, uniform margins, and 1, 2, 4, 6, or 9 images per sheet. **Fit** keeps each image visible. **Fill and crop** crops it to the cell. Original-size mode places one image per sheet at one PDF point per pixel. Choose **Download PDF** or **Create and edit**.

### PDF to images

Choose **PDF to images**, then set pages, PNG, JPG, or WebP format, and 72, 144, 200, or 300 DPI. JPG and WebP support quality settings. Export separate images as a ZIP or stitch pages vertically. Copying a single PNG requires clipboard permission. Reduce the resolution or export in smaller groups if the image is too large.

### Watermarks

Open **Watermark PDF** to preview a text or image watermark on the first target page. Choose tiling, center, or bottom-right placement and adjust size, angle, and opacity. The output retains every page and marks only those specified. Saving a text template stores its content and style in this browser. **Delete preset** removes it.

### Batch processing

Open **Batch processing** to extract pages, split at fixed intervals, apply tiled text watermarks, render images at 144 DPI, attempt lossless object-stream compression, or rename files. Compression keeps the input when it cannot reduce the size.

For extraction, image export, and watermarks, select the first, last, odd, even, all, previously selected, or specified pages of each file. If a range is invalid for some documents, correct it and retry failed items. Use **Retry failed** to keep successful results. Click **Download ZIP** and optionally **Download report** before closing the dialog or switching tasks. Reports and generated file labels use the current language. Original file names, user-entered text, and bookmark titles are preserved.

Batch processing, PDF image export and split ZIP creation share a progress panel showing the file, step, count and elapsed time. **Stop** may take effect after the current operation finishes. A cancelled single export or split ZIP is discarded.

In a batch, **Stop** keeps completed files. **Resume unfinished** processes the cancelled file and those still waiting with the current settings. Use **Retry** on one failed row or **Retry failed** for all failures. **Start** reruns the entire list. Only complete results enter the ZIP. Files rejected on import are listed separately and excluded from the report.

#### Reuse a contract workflow

1. Choose **Batch processing → Archive contracts**. Enter the watermark text and optionally a prefix.
2. Select **Preview first file** to check the last page, tiled watermark and output name. Select **Start** to produce one single-page PDF per input. Two files named `Contract.pdf` become `Contract_001.pdf` and `Contract_002.pdf`.
3. **Save workflow** stores one fixed sequence with its text and prefix locally. Open the same address in the same browser, import another batch and choose **Archive contracts → Load preset**. The preset excludes documents and previews. Use **Delete preset** on shared devices.

### Appearance

Use the theme menu in the top bar to choose Light, Dark, or System (default). Preferences persist when storage is available. Themes do not change document or export colors.

### Preview zoom

Resize thumbnails from 70% to 200% using the slider, zoom buttons, or Ctrl / ⌘ + wheel inside the preview. The browser remembers this preference when possible. Zoom an enlarged page up to 400%, drag to pan, and double-click or press Fit to reset.

### Undo and redo

In the single-document editor, use Ctrl + Z to undo and Ctrl + Y or Ctrl + Shift + Z to redo. Ctrl + A selects all pages. Delete removes the selection. On macOS use ⌘ instead of Ctrl. A new edit clears redo history. Form controls keep their native shortcuts.

### Long documents

The preview grid mounts only the visible rows and a small buffer, releasing off-screen canvases. Jump to a page or use a handle to move it across the document. Large scans still need memory for source and output data.

### Batch ZIP parts

Keep a single ZIP or split by output count or size in MiB. Each oversized file gets its own ZIP. Verify the download before releasing a part. Reports retain names and part status. Resume and retry append new parts. In split mode the queue pauses between inputs at about 128 MiB of retained output. Release saved parts before continuing.

### Desktop installation and offline updates

Open the HTTPS site and wait for **Ready offline**. Select **Install app** or use your browser’s install menu. Launch in a standalone window. Clearing site data requires a new online visit. When an update is ready, save your work and return to the workspace before selecting **Update and restart**. Use the app menu to uninstall. The cache only holds the application HTML, manifest, and icons. The standalone HTML still opens offline without installation.

For HTTPS hosting, run `npm run build` and serve the contents of `dist/site/` at the site root or a subpath. The separate `dist/PageCut.html` remains the portable file. Run `npm run test:pwa` to test offline startup and updating on localhost. The optional `PAGECUT_TEST_INSTALL=1` test installs and uninstalls a test app using a temporary Chrome profile. It can create temporary OS shortcuts.

## PDF office tools

### Page numbers

Open one PDF and select **Page numbers** in the editing panel. Choose the range, first number and one of six positions. Optionally skip the current first page. Numbering follows the edited document order. In `3 / 8`, the denominator is the last number. The download includes all pages, with unselected pages unchanged.

### Extract text

Select **Extract text**, enter pages such as `3, 1-2`, then **Read selected pages**. Review each page, copy one or all selected pages, or download UTF-8 TXT. Text layer line breaks are retained and a form feed separates pages. Scans may need OCR. Check reading order on multi-column layouts.

### Blank pages

Choose **Blank pages → Scan selected pages**. Review candidates and their previews. Pages with isolated specks require manual selection. Faint or tiny marks may be missed. Uncheck pages to keep, then confirm deletion. Keep at least one page. Undo and redo are available.

### Crop pages

Drag on the preview to keep a rectangle, or enter the percentage to remove from each edge. Manual settings apply to all selected pages in their visible orientation. **Trim white margins** detects individual bounds with a small safety margin and leaves empty pages intact. Check each preview before downloading the full PDF. **Cropping hides content and cannot redact it.**

### Compress PDF

Choose **Compress PDF**, then High, Balanced or Small. **Compress and compare** shows file sizes, savings and side-by-side previews of the same page. Compatible scans use lossy JPEG compression. Text layers are retained. Masks and special color spaces may be skipped. If the full output grows, the input is used. Batch compression still uses lossless object streams only.

### Add signature

Select **Add signature** to draw or import a PNG, JPEG or WebP. Choose pages, click or drag on the preview, fine-tune with the arrow keys and adjust the width. Placement follows the visible orientation of each selected page. Signature artwork is discarded on close. **A visual mark cannot authenticate the signer or verify document integrity.**

### ID card layout

In **Images to PDF**, add two tightly cropped images, front first. Open **ID card layout** and adjust each side's left, top and width in millimeters. Width defaults to 85.6 mm. Both sides retain their aspect ratios. Optionally add a purpose watermark to both images. Check the preview, download one A4 page and print a test copy at actual size (100%).

### Print receipts

Order images in **Images to PDF**, or select receipt pages in one PDF. Choose **Print receipts**, set 2, 4 or 6 items per A4 sheet and adjust the margins. Build the preview, inspect each sheet and print or download it. Items fit without cropping. PDF pages become images in the print copy, without a searchable text layer. For more than 24 sheets, download and print from a PDF reader.

### Protect PDF and open with a known password

Open one PDF and choose **Protect PDF**. Enter and confirm a password to download a protected copy of the whole document. When opening a protected PDF, supply a known password with permission to remove protection. Choose **Download unlocked copy** or continue editing. Regular edits, merges and batch exports do not inherit the password.

An ephemeral local worker handles the password. PageCut does not write it to app storage, templates, logs or reports. Keep your password safe. There is no password recovery.

## Limitations

- Certificate-based encryption and unsupported protection schemes cannot be opened. Large scans and ZIP files can use substantial memory. Work in smaller batches when necessary.
- Edits may invalidate bookmarks, forms, internal links, or digital signatures. Removing pages or applying watermarks does **not** securely redact content.
- Reloading the page clears the working session. Language preferences and explicitly saved watermark and contract presets persist when browser storage is available. Managed browsers may restrict local HTML, downloads, or the clipboard.

## Development

Run `node --require tsx/cjs tests/benchmark.js` after building to measure first preview, last-page ZIP export and sampled memory on four offline fixtures. See the [development and verification notes](docs/batch-development.md) for methodology and results.

Use Node.js 22.13 or newer. PageCut Architecture 2.0 uses Vue 3, strict TypeScript, Pinia, and Vite. PDF generation, rendering, and ZIP export use pdf-lib, PDF.js, and fflate. A local [LibPDF](https://libpdf.documenso.com/docs/api/pdf) worker handles PDF passwords. These dependencies are bundled locally. End users only need the standalone HTML file.

```sh
npm ci --ignore-scripts
npm run dev
```

Use the local Vite URL during development. Stop the server or use another terminal for the release checks.

```sh
npm test
npm run typecheck
npm run build
npm run test:browser
```

`npm run build` checks types and produces [dist/PageCut.html](dist/PageCut.html). Open that file to check offline behavior. The root `index.html` is the development shell. The browser tests use a locally installed Chrome. They check language switching, selection and undo history, localized downloads, and preference persistence. Set `PAGECUT_BROWSER=msedge` to run them in Edge. They open the built HTML offline and inspect the downloaded PDFs, images, and ZIP files. For a manual smoke test, extract pages 50–80 from the sample, split the full sample into four parts using the ranges above, then merge the four parts and check the resulting 200 pages.

| Path | Purpose |
| --- | --- |
| [src/app](src/app/) and [src/views](src/views/) | Application entry point, workspace, and editor |
| [src/core](src/core/) | PDF operations, image processing, renderer sessions, task coordination |
| [src/stores](src/stores/) | Pinia stores for document, editor, task, and interface state |
| [src/features](src/features/) and [src/components](src/components/) | Feature panels and shared Vue components |
| [src/services/tools.ts](src/services/tools.ts) | Typed tool registry with batch and pipeline capabilities |
| [src/assets](src/assets/) and [src/styles](src/styles/) | Inline artwork and styles |
| [src/locales](src/locales/) | English and Simplified Chinese messages and tool labels |
| [build](build/) and [vite.config.mts](vite.config.mts) | Offline packaging and Worker adaptation |
| [dist/PageCut.html](dist/PageCut.html) | Standalone build. Edit the source files and rebuild to update it |
| [tests/](tests/) | Unit and offline browser tests |
| [docs/](docs/) | Screenshots |

## Deployment and license

The [Pages workflow](.github/workflows/pages.yml) builds the installable site from the standalone HTML using [the site builder](build/site.mjs), then publishes it alongside the logo and both sets of README screenshots. Changes to these files or the workflow on `main` trigger a deployment. The download link at the top tracks the main branch. Release attachments are updated separately.

PageCut is distributed under the [MIT license](LICENSE). Bundled dependency notices are available from the license button in the app.
