import { describe, expect, it, vi } from 'vitest'
import { saveFresh } from './export-actions'

describe('export freshness', () => {
  it('saves current compiled bytes after asynchronous bundle generation', async () => {
    const save = vi.fn()
    expect(await saveFresh(1, () => 1, async () => 'sanitized bytes', save)).toBe(true)
    expect(save).toHaveBeenCalledWith('sanitized bytes')
  })
  it('discards a ZIP that finishes after the workspace changes', async () => {
    let revision = 1
    const save = vi.fn()
    let release: (() => void) | undefined
    const pending = saveFresh(1, () => revision, async () => { await new Promise<void>(resolve => { release = resolve }); return 'old sanitized ZIP' }, save)
    revision = 2
    release?.()
    expect(await pending).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })
  it('never starts an export using a stale compiled revision', async () => {
    const build = vi.fn(async () => 'old')
    expect(await saveFresh(1, () => 2, build, vi.fn())).toBe(false)
    expect(build).not.toHaveBeenCalled()
  })
})
