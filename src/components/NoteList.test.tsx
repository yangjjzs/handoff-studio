import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ContextNote, Source } from '../core/types'
import { translator } from '../i18n/messages'
import { NoteList } from './NoteList'

const source: Source = { id: 's1', name: 'fictional.md', bytes: 20, format: 'markdown', sha256: 'a'.repeat(64), importedAt: '2030-01-01T00:00:00.000Z' }
const note: ContextNote = { id: 'n1', sourceId: 's1', title: 'Overview', body: '## Overview\n\nFictional overview content.\n', category: 'overview', locator: 'L1-L3', selected: true, pinned: false }
const props = { sources: [source], sourceId: '', selectedTotal: 1, omittedIds: [], t: translator('en'), onSelect: vi.fn(), onSelectMany: vi.fn(), onPin: vi.fn(), onEdit: vi.fn(), onSource: vi.fn() }
describe('review note list', () => {
  it('shows a readable source excerpt without repeating its Markdown heading, while editing retains the original body', () => {
    const { container } = render(<NoteList {...props} notes={[note]} />)
    expect(container.querySelector('.note p')).toHaveTextContent('Fictional overview content.')
    expect(container.querySelector('.note p')).not.toHaveTextContent('## Overview')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Overview' }))
    expect(props.onEdit).toHaveBeenCalledWith(note)
  })
  it('bounds a valid 5,000-note list, without changing selection or export candidates', () => {
    const notes = Array.from({ length: 5000 }, (_, i) => ({ ...note, id: `n${i}`, title: `Fictional note ${i}` }))
    render(<NoteList {...props} notes={notes} selectedTotal={5000} />)
    expect(screen.getAllByRole('checkbox')).toHaveLength(30)
    fireEvent.click(screen.getByRole('button', { name: 'Show next 30' }))
    expect(screen.getAllByRole('checkbox')).toHaveLength(60)
    expect(notes.every(note => note.selected)).toBe(true)
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'Fictional note 4999' } })
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  })
})
