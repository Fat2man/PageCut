import { t } from '@/locales'
export interface TaskContext {
  signal: AbortSignal
  checkpoint(): void
  step(label: string): void
  progress(completed: number, total: number): void
  yield(): Promise<void>
}
export interface TaskState {
  name: string
  step: string
  startedAt: number
  elapsed: number
  phase: 'idle' | 'running' | 'stopping' | 'cancelled' | 'done' | 'failed'
  completed: number
  total: number
}
export function initialTask(): TaskState {
  return { name: '', step: '', startedAt: 0, elapsed: 0, phase: 'idle', completed: 0, total: 0 }
}

// 同一工作区一次只写入一个任务。真正退出前保留锁，避免取消时误启动下一任务。
export class TaskManager {
  private active?: AbortController
  state = initialTask()
  constructor(private notify: (state: TaskState) => void = () => {}) {}
  private change(update: Partial<TaskState>) {
    this.state = { ...this.state, ...update }
    this.notify(this.state)
  }
  cancel() {
    if (!this.active || this.active.signal.aborted) return
    this.change({ phase: 'stopping' })
    this.active.abort()
  }
  async run<T>(name: string, work: (ctx: TaskContext) => Promise<T>): Promise<T> {
    if (this.active) throw Error(t('busy'))
    this.active = new AbortController()
    const { signal } = this.active
    const checkpoint = () => signal.throwIfAborted()
    const startedAt = performance.now()
    this.change({ ...initialTask(), name, startedAt, phase: 'running' })
    const update = (values: Partial<TaskState>) => {
      if (signal === this.active?.signal && !signal.aborted) this.change(values)
    }
    try {
      const result = await work({
        signal,
        checkpoint,
        step: (step) => update({ step }),
        progress: (completed, total) => update({ completed, total }),
        async yield() {
          await new Promise((resolve) => setTimeout(resolve, 0))
          checkpoint()
        }
      })
      checkpoint()
      this.change({ phase: 'done', elapsed: performance.now() - startedAt })
      return result
    } catch (error) {
      this.change({ elapsed: performance.now() - startedAt, phase: signal.aborted ? 'cancelled' : 'failed' })
      throw error
    } finally {
      this.active = undefined
    }
  }
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : t('failed')
}
