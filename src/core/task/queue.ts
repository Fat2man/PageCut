import type { TaskContext } from './manager'

export type QueueEvent<T> =
  | { index: number; phase: 'running' }
  | { index: number; phase: 'done'; value: T }
  | { index: number; phase: 'failed' | 'cancelled'; error: unknown }

// 只排入待处理项，保留原下标用于重试时的文件名和报告。
// 每项只有完整返回后才提交给调用方。普通错误隔离到当前项，取消立即阻止后续调度。
export async function runQueue<T>(
  indices: number[],
  ctx: TaskContext,
  run: (index: number) => Promise<T>,
  notify: (event: QueueEvent<T>) => void
) {
  ctx.progress(0, indices.length)
  for (const [position, index] of indices.entries()) {
    ctx.checkpoint()
    notify({ index, phase: 'running' })
    let event: QueueEvent<T>
    try {
      await ctx.yield()
      const value = await run(index)
      ctx.checkpoint()
      event = { index, phase: 'done', value }
    } catch (error) {
      event = { index, phase: ctx.signal.aborted ? 'cancelled' : 'failed', error }
    }
    notify(event)
    ctx.checkpoint()
    ctx.progress(position + 1, indices.length)
  }
}
