import { t } from '@/locales'
import { computed, ref, shallowReactive, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { PDFDocument, EncryptedPDFError } from 'pdf-lib'
import { createEntry, type DocumentEntry } from '@/core/pdf/document'
import { parseRange, fullRange, formatPages, quickPages } from '@/core/pdf/selection'
import { mergePlan, type MergeMode } from '@/core/pdf/merge'
import type { EditAction } from '@/core/pdf/history'
import { useEditor } from './editor'
import { message } from '@/core/task/manager'
import { saveBlob, pdfBlob } from '@/services/download'
import { safeStem } from '@/services/naming'
import { example } from '@/services/sample'
import { tools } from '@/services/tools'
import { useTaskStore } from './task'
import { useSettings } from './settings'

// The ES5 pdf-lib build returns a plain Error from its Error subclass.
function isProtected(error: unknown) {
  return (
    error instanceof EncryptedPDFError ||
    (error instanceof Error && error.message === new EncryptedPDFError().message)
  )
}

export const useDocuments = defineStore('documents', () => {
  const tasks = useTaskStore(),
    ui = useSettings()
  // Vue 只观察条目的顶层字段。PDFDocument 和历史快照必须保留原始对象身份。
  const entries = shallowRef<DocumentEntry[]>([])
  const currentId = ref('')
  const skipped = ref<{ name?: string; encrypted: boolean }[]>([])
  const issues = computed(() =>
    skipped.value.length
      ? t('notAdded', {
          items: skipped.value
            .map(({ name, encrypted }) =>
              t('fileIssue', {
                name: name || t('sampleFile'),
                reason: encrypted ? t('encrypted') : t('unreadable')
              })
            )
            .join(t('separator'))
        })
      : ''
  )
  const mode = ref<MergeMode>('sequence')
  const inspection = shallowRef<{ data: Uint8Array; total: number } | null>(null)
  const merging = computed(() => entries.value.length > 1)
  const active = computed(
    () => entries.value.find((entry) => entry.id === currentId.value) ?? entries.value[0]
  )
  const summary = computed(() => {
    if (!merging.value || entries.value.some((e) => !e.indices.length)) return { count: 0, error: '' }
    try {
      return { count: mergePlan(entries.value, mode.value).length, error: '' }
    } catch (e) {
      return { count: 0, error: message(e) }
    }
  })

  function activate(entry: DocumentEntry) {
    currentId.value = entry.id
    inspection.value = null
  }
  function select(entry: DocumentEntry, range: string) {
    Object.assign(entry, { range, ...parseRange(range, entry.total) })
    activate(entry)
    ui.notify()
  }
  function quick(choice: string) {
    const entry = active.value
    if (!entry || (entry.error && ['invert', 'reverse'].includes(choice))) return
    select(entry, formatPages(quickPages(entry.total, entry.indices, choice)))
  }
  function arrange(next: DocumentEntry[]) {
    inspection.value = null
    entries.value = next
    if (next.length < 2) mode.value = 'sequence'
    ui.notify()
  }

  async function add(
    files: (File | null)[],
    selectAll = false,
    unlock?: (file: File) => Promise<File | null>
  ) {
    if (tasks.busy || !files.length) return false
    const added: DocumentEntry[] = [],
      failures: { name?: string; encrypted: boolean }[] = []
    await tasks.run('open', async (ctx) => {
      for (const [i, file] of files.entries()) {
        ui.notify(t('reading', { name: file?.name || t('sampleFile') }))
        try {
          let input = file
          let doc: PDFDocument
          try {
            doc = file ? await PDFDocument.load(await file.arrayBuffer()) : await example()
          } catch (e) {
            if (!isProtected(e) || !file || !unlock) throw e
            input = await unlock(file)
            if (!input) {
              ctx.progress(i + 1, files.length)
              continue
            }
            doc = await PDFDocument.load(await input.arrayBuffer())
          }
          const range = !file
            ? '50-80'
            : selectAll || files.length > 1 || entries.value.length
              ? fullRange(doc.getPageCount())
              : ''
          const entry = createEntry(doc, input, range)
          if (input !== file) entry.unlocked = true
          added.push(shallowReactive(entry))
        } catch (error) {
          failures.push({ name: file?.name, encrypted: isProtected(error) })
        }
        ctx.progress(i + 1, files.length)
      }
      if (added.length) {
        const first = entries.value[0]
        if (entries.value.length === 1 && !first.range.trim()) select(first, fullRange(first.total))
        arrange([...entries.value, ...added])
        activate(added[0])
      }
      skipped.value = failures
      ui.notify(entries.value.length ? '' : issues.value, !entries.value.length && !!failures.length)
    })
    return added.length > 0
  }

  async function edit(action: EditAction) {
    const entry = active.value
    if (tasks.busy || !entry || merging.value) return
    const editor = useEditor()
    const restore =
      action === 'undo'
        ? entry.history.at(-1)?.origin
        : action === 'redo'
          ? entry.future.at(-1)?.destination
          : undefined
    try {
      const result = await tasks.run('edit', () => tools.organize.execute(entry, action))
      editor.restorePage = restore
      arrange([shallowReactive(result)])
      if (typeof action === 'object') {
        const target =
          action.count === 1
            ? String(action.start + 1)
            : action.start + 1 + '–' + (action.start + action.count)
        ui.notify(t('moved', { target }))
      } else if (result.history.length)
        ui.notify(result.total === 1 ? t('updatedOne') : t('updated', { count: result.total }))
    } catch (err) {
      editor.navigation = null
      ui.notify(message(err), true)
    }
  }

  async function output(kind: 'whole' | 'selection' | 'merge' | 'inspect') {
    if (tasks.busy) return
    const entry = active.value
    const count = kind === 'whole' ? entry.total : merging.value ? summary.value.count : entry.indices.length
    if (!count) return
    ui.notify(t('generating'))
    try {
      const data = await tasks.run(kind, async () => {
        if (kind === 'whole') return entry.source.save()
        if (kind === 'selection') return tools.extract.execute(entry.source, entry.indices)
        return tools.merge.execute(entries.value, mode.value)
      })
      if (kind === 'inspect') {
        inspection.value = { data, total: count }
        ui.notify()
      } else {
        const suffix = entry.range.trim().replace(/\s/g, '').replace(/[,，]/g, '_').replace(/至/g, '-')
        const label = kind === 'whole' ? t('edited') : suffix.length < 40 ? suffix : 'selected'
        const name =
          kind === 'merge'
            ? t('mergedName')
            : safeStem(entry.name.replace(/\.pdf$/i, '')) + '_' + label + '.pdf'
        saveBlob(pdfBlob(data), name)
        ui.notify(t('generated', { count }))
      }
    } catch {
      ui.notify(t('generateFailed'), true)
    }
  }
  function reset() {
    arrange([])
    // Pinia retains lazy computed values after the editor unmounts. Invalidate the
    // cached active document now rather than on the next call to open a file.
    void active.value
    currentId.value = ''
    skipped.value = []
  }
  return {
    entries,
    active,
    issues,
    mode,
    merging,
    inspection,
    summary,
    activate,
    select,
    quick,
    arrange,
    add,
    edit,
    output,
    reset
  }
})
