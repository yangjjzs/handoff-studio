import { describe, expect, it } from 'vitest'
import type { ContextNote, ImportResult } from '../core/types'
import { appReducer, EXAMPLE_TASK, initialState } from './state'
import type { AppState } from './state'

const note = (id: string, sourceId = 's1'): ContextNote => ({ id, sourceId, title: id, body: `Fictional ${id}`, category: 'reference', locator: 'lines 1–2', role: 'assistant', selected: true, pinned: false })
const result = (id = 'n1', sourceId = 's1'): ImportResult => ({ sources: [{ id: sourceId, name: `${sourceId}.txt`, bytes: 20, format: 'text', sha256: 'a'.repeat(64), importedAt: '2030-01-01T00:00:00.000Z' }], notes: [note(id, sourceId)], warnings: [] })
function ready(): AppState {
  let state = appReducer(initialState(), { type: 'begin-import', session: 1, kind: 'example' })
  state = appReducer(state, { type: 'finish-import', session: 1, entries: [{ file: 'fictional.txt', result: result() }] })
  return state
}
describe('workspace reducer', () => {
  it('loads the example with deterministic fictional metadata', () => {
    expect(ready().mode).toBe('example')
    expect(ready().workspace.title).toBe('Lantern Library')
    expect(ready().workspace.task).toBe(EXAMPLE_TASK)
    expect(ready().importing).toBe(false)
  })
  it('unchecking a pinned note also unpins it', () => {
    const pinned = appReducer(ready(), { type: 'pin', id: 'n1' })
    expect(pinned.workspace.notes[0].pinned).toBe(true)
    const unchecked = appReducer(pinned, { type: 'select', id: 'n1', selected: false })
    expect(unchecked.workspace.notes[0]).toMatchObject({ selected: false, pinned: false })
    expect(unchecked.revision).toBeGreaterThan(pinned.revision)
  })
  it('pinning selects, and bulk deselection removes every affected pin', () => {
    let state = appReducer(ready(), { type: 'select', id: 'n1', selected: false })
    state = appReducer(state, { type: 'pin', id: 'n1' })
    expect(state.workspace.notes[0]).toMatchObject({ selected: true, pinned: true })
    state = appReducer(state, { type: 'select-many', ids: ['n1'], selected: false })
    expect(state.workspace.notes[0]).toMatchObject({ selected: false, pinned: false })
  })
  it('edits title/body/category while retaining source, role and locator', () => {
    const state = appReducer(ready(), { type: 'edit', id: 'n1', changes: { title: 'Reviewed title', body: 'Reviewed content', category: 'task' } })
    expect(state.workspace.notes[0]).toMatchObject({ title: 'Reviewed title', body: 'Reviewed content', category: 'task', edited: true, sourceId: 's1', role: 'assistant', locator: 'lines 1–2' })
  })
  it('replaces all fictional title, task and notes on first successful real import', () => {
    let state = appReducer(ready(), { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'real.txt', result: result('real-note', 'real-source') }] })
    expect(state.mode).toBe('real')
    expect(state.workspace.title).toBe('Untitled workspace')
    expect(state.workspace.task).toBe('')
    expect(state.workspace.notes.map(n => n.id)).toEqual(['real-note'])
  })
  it('keeps example on all-failed imports and exposes file feedback', () => {
    let state = appReducer(ready(), { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'bad.json', issue: { file: 'bad.json', code: 'invalid-json', message: 'Invalid fictional JSON.' } }] })
    expect(state.mode).toBe('example')
    expect(state.workspace.notes).toHaveLength(1)
    expect(state.notices).toContainEqual(expect.objectContaining({ file: 'bad.json', code: 'invalid-json' }))
  })
  it('merges deterministic IDs without replacing reviewed selection or edits', () => {
    let state = appReducer(initialState(), { type: 'begin-import', session: 1, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 1, entries: [{ file: 'real.txt', result: result() }] })
    state = appReducer(state, { type: 'select', id: 'n1', selected: false })
    state = appReducer(state, { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'again.txt', result: result() }, { file: 'second.txt', result: result('n2', 's2') }] })
    expect(state.workspace.notes).toHaveLength(2)
    expect(state.workspace.sources).toHaveLength(2)
    expect(state.workspace.notes[0].selected).toBe(false)
    expect(state.notices.some(n => n.code === 'duplicates-skipped')).toBe(true)
  })
  it('restores portable metadata into example or empty state', () => {
    let state = appReducer(ready(), { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'handoff.json', result: { ...result('p1', 'p-source'), workspace: { title: 'Fictional restored project', task: 'Fictional restored task' } } }] })
    expect(state.workspace.title).toBe('Fictional restored project')
    expect(state.workspace.task).toBe('Fictional restored task')
  })
  it('preserves current metadata and explains portable merges into real content', () => {
    let state = appReducer(initialState(), { type: 'begin-import', session: 1, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 1, entries: [{ file: 'a.txt', result: result() }] })
    state = appReducer(state, { type: 'task', value: 'Current reviewed task' })
    state = appReducer(state, { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'handoff.json', result: { ...result('p1', 'p-source'), workspace: { title: 'Other title', task: 'Other task' } } }] })
    expect(state.workspace.task).toBe('Current reviewed task')
    expect(state.notices.some(n => n.code === 'metadata-retained')).toBe(true)
  })
  it('rejects an entire file exceeding cumulative note limit while retaining valid siblings', () => {
    const many = result()
    many.notes = Array.from({ length: 5000 }, (_, i) => note(`n${i}`))
    let state = appReducer(initialState(), { type: 'begin-import', session: 1, kind: 'user' })
    state = appReducer(state, { type: 'finish-import', session: 1, entries: [{ file: 'many.txt', result: many }, { file: 'overflow.txt', result: result('overflow', 'overflow-source') }] })
    expect(state.workspace.notes).toHaveLength(5000)
    expect(state.workspace.sources).toHaveLength(1)
    expect(state.notices.some(n => n.code === 'workspace-note-limit')).toBe(true)
  })
  it('clear empties context and prevents a late worker result from restoring it', () => {
    let state = appReducer(ready(), { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'clear', session: 3 })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'late.txt', result: result('late') }] })
    expect(state.mode).toBe('empty')
    expect(state.workspace.notes).toHaveLength(0)
    expect(state.workspace.task).toBe('')
    expect(state.importing).toBe(false)
  })
  it('reset/new example invalidates older user results and a newer import invalidates older results', () => {
    let state = appReducer(ready(), { type: 'begin-import', session: 2, kind: 'user' })
    state = appReducer(state, { type: 'begin-import', session: 3, kind: 'example' })
    state = appReducer(state, { type: 'finish-import', session: 2, entries: [{ file: 'old.txt', result: result('old') }] })
    expect(state.workspace.notes).toHaveLength(0)
    state = appReducer(state, { type: 'finish-import', session: 3, entries: [{ file: 'example.txt', result: result('example') }] })
    expect(state.workspace.notes.map(n => n.id)).toEqual(['example'])
    state = appReducer(state, { type: 'begin-import', session: 4, kind: 'user' })
    state = appReducer(state, { type: 'begin-import', session: 5, kind: 'user' })
    const unchanged = appReducer(state, { type: 'finish-import', session: 4, entries: [{ file: 'stale.txt', result: result('stale') }] })
    expect(unchanged).toBe(state)
  })
})
