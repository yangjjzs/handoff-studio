import { useRef, useState } from 'react'
import type { ContextNote, Source } from '../core/types'
import { formatLabel } from '../i18n/messages'
import type { Translate } from '../i18n/messages'
import { Icon } from './Icon'

export function SourceRail({ sources, notes, sourceId, onFilter, onFiles, onPaste, onReset, t, active }: { sources: Source[]; notes: ContextNote[]; sourceId: string; onFilter: (id: string) => void; onFiles: (files: File[]) => void; onPaste: () => void; onReset: () => void; t: Translate; active: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(30)
  const counts = new Map<string, number>()
  for (const note of notes) counts.set(note.sourceId, (counts.get(note.sourceId) ?? 0) + 1)
  return <aside id="panel-sources" role="tabpanel" aria-labelledby="tab-sources" className={`source-rail region${active ? ' mobile-active' : ''}`} aria-label={t('sources')}>
    <div className="panel-heading"><h2>{t('sources')} <span className="count">{sources.length}</span></h2><button className="icon-button" aria-label={t('addSources')} onClick={() => input.current?.click()}><Icon name="plus" /></button></div>
    <div className="source-list">
      <button className={`source-row${!sourceId ? ' active' : ''}`} aria-pressed={!sourceId} onClick={() => onFilter('')}><Icon name="file" /><span><span className="source-file">{t('allSources')}</span><span className="source-meta">{t('filesNotes', { files: sources.length, notes: notes.length })}</span></span></button>
      {sources.slice(0, shown).map(source => <button key={source.id} className={`source-row${sourceId === source.id ? ' active' : ''}`} aria-pressed={sourceId === source.id} onClick={() => onFilter(source.id)}><Icon name="file" /><span><span className="source-file">{source.name}</span><span className="source-meta">{formatLabel(source.format, t)} · {t('notesCount', { count: counts.get(source.id) ?? 0 })}</span></span></button>)}
      {shown < sources.length ? <button className="text-action more-sources" onClick={() => setShown(count => count + 30)}>{t('showMoreSources')}</button> : null}
    </div>
    <p className="local-note">{t('localNote')}</p>
    <div className="drop-zone">
      <Icon name="upload" /><p>{t('drop')}</p><button className="import-button" onClick={() => input.current?.click()}>{t('import')}</button><br /><button className="paste" onClick={onPaste}>{t('paste')}</button>
      <input ref={input} hidden type="file" multiple accept=".md,.markdown,.txt,.text,.json,.jsonl,.ndjson" aria-label={t('import')} onChange={event => { onFiles([...(event.target.files ?? [])]); event.target.value = '' }} />
      <p className="format-help">{t('formats')}</p>
      <button className="text-action mobile-source-reset" onClick={onReset}>{t('reset')}</button>
    </div>
  </aside>
}
