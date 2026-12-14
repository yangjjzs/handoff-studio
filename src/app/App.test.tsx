import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportResult } from '../core/types'
import { readLocalFile } from '../import/client'
import { createBundle } from '../core'
import { ImportError } from '../import/shared'
import { downloadBlob } from './export-actions'
import { App } from './App'

vi.mock('../import/client', async original => ({ ...await original<typeof import('../import/client')>(), readLocalFile: vi.fn() }))
vi.mock('../core', async original => ({ ...await original<typeof import('../core')>(), createBundle: vi.fn(async () => new Uint8Array([1, 2, 3])) }))
vi.mock('./export-actions', async original => ({ ...await original<typeof import('./export-actions')>(), downloadBlob: vi.fn() }))
function imported(name: string): ImportResult {
  const example = name.startsWith('fictional-')
  return { sources: [{ id: name, name, format: 'text', bytes: 15, sha256: 'a'.repeat(64), importedAt: '2030-01-01T00:00:00.000Z' }], notes: [{ id: `note-${name}`, sourceId: name, title: example ? `Example ${name}` : `Imported ${name}`, body: example ? 'Fictional example note.' : 'A fictional imported note api_key="FICTIONAL_INVALID_CREDENTIAL_12345".', locator: 'L1-L2', role: 'user', category: 'reference', selected: true, pinned: false }], warnings: [] }
}
async function ready() {
  render(<App />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Download bundle' })).toBeEnabled())
}
beforeEach(() => {
  vi.mocked(readLocalFile).mockImplementation(async file => imported(file.name))
  vi.mocked(createBundle).mockResolvedValue(new Uint8Array([1, 2, 3]))
})
describe('browser workspace coordination', () => {
  it('loads fictional files through the same local import service and keeps raw review separate from sanitized output', async () => {
    await ready()
    expect(readLocalFile).toHaveBeenCalledTimes(3)
    expect(screen.getByLabelText('What should the next AI help with?')).toHaveValue('Build the catalogue search and check keyboard access.')
    fireEvent.change(screen.getByLabelText('Import files', { selector: 'input' }), { target: { files: [new File(['fictional'], 'new.txt')] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Imported new.txt' })).toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download bundle' })).toBeEnabled())
    expect(screen.getByLabelText('What should the next AI help with?')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Workspace title' })).toHaveTextContent('Untitled workspace')
    expect(screen.queryByText('Fictional example')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Handoff preview AGENTS.md')).toHaveTextContent('[REDACTED]')
    expect(screen.getByLabelText('Handoff preview AGENTS.md')).not.toHaveTextContent('FICTIONAL_INVALID_CREDENTIAL_12345')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Imported new.txt' }))
    expect(screen.getByLabelText('Note text')).toHaveValue('A fictional imported note api_key="FICTIONAL_INVALID_CREDENTIAL_12345".')
  })
  it('edits a note, preserves its locator, filters and unchecks a pinned note', async () => {
    const user = userEvent.setup()
    await ready()
    const title = 'Example fictional-project.md'
    await user.click(screen.getByRole('button', { name: `Edit ${title}` }))
    await user.clear(screen.getByLabelText('Note title'))
    await user.type(screen.getByLabelText('Note title'), 'Reviewed fictional title')
    await user.selectOptions(screen.getByLabelText('Suggested category'), 'task')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByRole('button', { name: 'Edit Reviewed fictional title' })).toBeInTheDocument()
    expect(screen.getAllByText('Edited')).toHaveLength(1)
    await user.selectOptions(screen.getByLabelText('Filter category'), 'task')
    expect(screen.getAllByRole('checkbox', { name: /Select / })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Pin Reviewed fictional title' }))
    expect(screen.getByRole('button', { name: 'Unpin Reviewed fictional title' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('checkbox', { name: 'Select Reviewed fictional title' }))
    expect(screen.getByRole('button', { name: 'Pin Reviewed fictional title' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('checkbox', { name: 'Select Reviewed fictional title' })).not.toBeChecked()
    await waitFor(() => expect(screen.getByLabelText('Handoff preview AGENTS.md')).not.toHaveTextContent('Reviewed fictional title'))
    await user.type(screen.getByLabelText('Search notes'), 'not-present')
    expect(screen.getByText('No notes match these filters.')).toBeInTheDocument()
  })
  it('disables all exports immediately during debounce and after an invalid budget', async () => {
    await ready()
    fireEvent.change(screen.getByLabelText('What should the next AI help with?'), { target: { value: 'New fictional task' } })
    expect(screen.getByRole('button', { name: 'Download bundle' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Copy text' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Download AGENTS.md' })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download bundle' })).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Token budget'), { target: { value: '0' } })
    await waitFor(() => expect(screen.getByText('Enter a positive whole-number token budget.')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Copy text' })).toBeDisabled()
  })
  it('opens keyboard-accessible manual copy with sanitized text after clipboard rejection', async () => {
    const user = userEvent.setup()
    await ready()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    const trigger = screen.getByRole('button', { name: 'Copy text' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Copy your handoff' })
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toContain('# Codex context handoff')
    await user.click(within(dialog).getByRole('button', { name: 'Select text' }))
    expect(within(dialog).getByRole('textbox')).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
  it('discards a ZIP finishing after task changes', async () => {
    await ready()
    let release: ((bytes: Uint8Array) => void) | undefined
    vi.mocked(createBundle).mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Download bundle' }))
    fireEvent.change(screen.getByLabelText('What should the next AI help with?'), { target: { value: 'Changed during ZIP' } })
    await act(async () => { release?.(new Uint8Array([1, 2, 3])) })
    expect(downloadBlob).not.toHaveBeenCalled()
    expect(screen.getByText('The workspace changed. Review the updated preview before exporting.')).toBeInTheDocument()
  })
  it('keeps an example on all-failed input and shows filename-scoped feedback', async () => {
    await ready()
    vi.mocked(readLocalFile).mockRejectedValueOnce(new ImportError('bad.json', 'invalid-json', 'Invalid JSON.'))
    fireEvent.change(screen.getByLabelText('Import files', { selector: 'input' }), { target: { files: [new File(['broken'], 'bad.json')] } })
    await waitFor(() => expect(screen.getByText('Malformed JSON. Export a fresh supported file.')).toBeInTheDocument())
    expect(screen.getByText('Fictional example')).toBeInTheDocument()
    expect(screen.getByText(/bad.json ·/)).toBeInTheDocument()
  })
  it('clear invalidates late workers and reset imports the example again', async () => {
    const user = userEvent.setup()
    await ready()
    let release: ((result: ImportResult) => void) | undefined
    vi.mocked(readLocalFile).mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    fireEvent.change(screen.getByLabelText('Import files', { selector: 'input' }), { target: { files: [new File(['fictional late'], 'late.txt')] } })
    await user.click(screen.getByRole('button', { name: 'Clear workspace' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear workspace' }))
    await act(async () => { release?.(imported('late.txt')) })
    expect(screen.queryByRole('button', { name: 'Edit Imported late.txt' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('What should the next AI help with?')).toHaveValue('')
    await user.click(screen.getAllByRole('button', { name: 'Reset example' })[0])
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Load example' }))
    await waitFor(() => expect(screen.getByText('Fictional example')).toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download bundle' })).toBeEnabled())
  })
  it('switches to Chinese without translating imported content', async () => {
    const user = userEvent.setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Switch to 简体中文' }))
    expect(screen.getByLabelText('下一位 AI 需要帮助完成什么？')).toHaveValue('Build the catalogue search and check keyboard access.')
    expect(screen.getByRole('button', { name: '下载交接包' })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: '下载交接包' })).toBeEnabled())
    expect(document.documentElement.lang).toBe('zh-CN')
  })
  it('starts a dropped-file import once when the drop zone bubbles to the workspace', async () => {
    await ready()
    const before = vi.mocked(readLocalFile).mock.calls.length
    fireEvent.drop(screen.getByText('Drop local files here').parentElement!, { dataTransfer: { files: [new File(['fictional'], 'dropped.txt')] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Imported dropped.txt' })).toBeInTheDocument())
    expect(readLocalFile).toHaveBeenCalledTimes(before + 1)
  })
})
