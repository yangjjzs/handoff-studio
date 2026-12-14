import { describe, expect, it, vi } from 'vitest'
import { MAX_FILE_BYTES } from '../core/limits'
import type { ImportResult } from '../core/types'
import { createImportQueue } from './import-batch'

const result: ImportResult = { sources: [], notes: [], warnings: [] }
describe('bounded local import queue', () => {
  it('keeps valid siblings when a selected file is oversized or unsupported', async () => {
    const read = vi.fn(async () => result)
    const oversized = { name: 'large.txt', size: MAX_FILE_BYTES + 1 } as File
    const entries = await createImportQueue(read)([oversized, new File(['fictional'], 'ok.txt'), new File(['fictional'], 'bad.pdf')])
    expect(read).toHaveBeenCalledTimes(1)
    expect(entries.map(e => e.file)).toEqual(['large.txt', 'ok.txt', 'bad.pdf'])
    expect(entries[0].issue?.code).toBe('file-too-large')
    expect(entries[1].result).toBe(result)
    expect(entries[2].issue?.code).toBe('unsupported-format')
  })
  it('bounds active workers across overlapping sessions and preserves file association', async () => {
    let active = 0
    let peak = 0
    const releases: (() => void)[] = []
    const read = vi.fn(async () => {
      active++
      peak = Math.max(peak, active)
      await new Promise<void>(resolve => releases.push(resolve))
      active--
      return result
    })
    const run = createImportQueue(read, 3)
    const files = Array.from({ length: 8 }, (_, i) => new File(['fictional'], `${i}.txt`))
    const a = run(files.slice(0, 4))
    const b = run(files.slice(4))
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setTimeout(resolve, 0))
      releases.splice(0).forEach(resolve => resolve())
    }
    const entries = [...await a, ...await b]
    expect(peak).toBe(3)
    expect(read).toHaveBeenCalledTimes(8)
    expect(entries.map(e => e.file)).toEqual(files.map(file => file.name))
  })
  it('does not start queued workers after a session becomes stale', async () => {
    let current = true
    let release: (() => void) | undefined
    const read = vi.fn(async () => { await new Promise<void>(resolve => { release = resolve }); return result })
    const task = createImportQueue(read, 1)([new File(['a'], 'a.txt'), new File(['b'], 'b.txt')], () => current)
    await new Promise(resolve => setTimeout(resolve, 0))
    current = false
    release?.()
    await task
    expect(read).toHaveBeenCalledTimes(1)
  })
})
