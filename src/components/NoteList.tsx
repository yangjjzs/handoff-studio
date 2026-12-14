import { useState } from 'react'
import type { ContextNote, NoteCategory, Source } from '../core/types'
import type { Translate } from '../i18n/messages'
import { Icon } from './Icon'
import { CATEGORIES } from '../app/categories'

interface Props {
  notes: ContextNote[]; sources: Source[]; sourceId: string; selectedTotal: number; omittedIds: string[]; t: Translate
  onSelect: (id: string, selected: boolean) => void; onSelectMany: (ids: string[], selected: boolean) => void
  onPin: (id: string) => void; onEdit: (note: ContextNote) => void; onSource: (source: Source) => void
}
export function NoteList({ notes, sources, sourceId, selectedTotal, omittedIds, t, onSelect, onSelectMany, onPin, onEdit, onSource }: Props) {
  const [category, setCategory] = useState<NoteCategory | ''>('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState({ key: '', count: 30 })
  const sourceMap = new Map(sources.map(source => [source.id, source]))
  const key = `${sourceId}\0${category}\0${query}`
  const shown = page.key === key ? page.count : 30
  const normalized = query.toLocaleLowerCase()
  const matching = notes.filter(note => (!sourceId || note.sourceId === sourceId) && (!category || note.category === category) && (!query || `${note.title}\n${note.body}`.toLocaleLowerCase().includes(normalized)))
  const allSelected = matching.length > 0 && matching.every(note => note.selected)
  const omitted = new Set(omittedIds)
  return <>
    <div className="filters"><select className="category-filter" aria-label={t('filterCategory')} value={category} onChange={event => setCategory(event.target.value as NoteCategory | '')}><option value="">{t('allNotes')}</option>{CATEGORIES.map(value => <option key={value} value={value}>{t(value)}</option>)}</select><label className="search-control"><Icon name="search" /><input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => setQuery(event.target.value)} /></label></div>
    <div className="selection-toolbar"><span>{t('notesCount', { count: matching.length })}</span><button className="text-action" disabled={!matching.length} onClick={() => onSelectMany(matching.map(note => note.id), !allSelected)}>{t(allSelected ? 'deselectAll' : 'selectAll')}</button></div>
    <div className="note-list">
      {matching.length ? matching.slice(0, shown).map(note => {
        const source = sourceMap.get(note.sourceId)
        const snippet = source?.format === 'markdown' ? note.body.replace(/^#{1,6} [^\r\n]*(?:\r?\n)+/, '').trim() || note.body : note.body
        return <article className={`note${!note.selected ? ' note-unselected' : ''}`} key={note.id}>
          <input type="checkbox" checked={note.selected} aria-label={t('selectNote', { title: note.title })} onChange={event => onSelect(note.id, event.target.checked)} />
          <div className="note-content"><button className="note-editor-trigger" onClick={() => onEdit(note)} aria-label={t('editNote', { title: note.title })}><h3>{note.title || t('untitled')}</h3><p>{snippet}</p></button>
            <div className="provenance"><button onClick={() => source && onSource(source)}>{source?.name} · {note.locator}</button>{note.role ? <span className="note-tag">{t(note.role)}</span> : null}<span className="note-tag">{t(note.category)}</span>{note.edited ? <span className="note-tag">{t('edited')}</span> : null}{omitted.has(note.id) ? <span className="note-tag note-omitted">{t('omitted')}</span> : null}</div>
          </div>
          <button className={`icon-button note-pin${note.pinned ? ' pinned' : ''}`} aria-label={t(note.pinned ? 'unpin' : 'pin', { title: note.title })} aria-pressed={note.pinned} onClick={() => onPin(note.id)}><Icon name="pin" /></button>
        </article>
      }) : <p className="empty-state">{t(notes.length ? 'noNotes' : 'emptyWorkspace')}</p>}
      {shown < matching.length ? <button className="secondary-button show-more" onClick={() => setPage({ key, count: shown + 30 })}>{t('showMore', { count: Math.min(30, matching.length - shown) })}</button> : null}
      {matching.length > 30 ? <p className="pagination-status">{t('shownNotes', { shown: Math.min(shown, matching.length), total: matching.length })}</p> : null}
    </div>
    <div className="review-footer"><span>{t('selectedSummary', { selected: selectedTotal, sources: sources.length })}</span><span>{t('clickEdit')}</span></div>
  </>
}
