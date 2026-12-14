import { useMemo, useRef, useState } from 'react'
import { MAX_NOTE_CHARS, MAX_TITLE_CHARS } from '../core/limits'
import { scanWorkspace } from '../core'
import type { ContextNote, NoteCategory, PrivacyOptions, Source, Workspace } from '../core/types'
import type { Translate } from '../i18n/messages'
import { CATEGORIES } from '../app/categories'
import { Dialog } from './Dialog'

export type OpenDialog = { kind: 'help' | 'limits' | 'clear' | 'reset' | 'paste' | 'privacy' | 'title' } | { kind: 'edit'; note: ContextNote } | { kind: 'source'; source: Source } | { kind: 'copy'; text: string; generation: number }
interface Props {
  dialog: OpenDialog; workspace: Workspace; privacy: PrivacyOptions; t: Translate
  onClose: () => void; onClear: () => void; onReset: () => void; onPaste: (file: File) => void
  onEdit: (id: string, changes: Pick<ContextNote, 'title' | 'body' | 'category'>) => void
  onTitle: (title: string) => void; onPrivacy: (options: PrivacyOptions) => void; onOpen: (dialog: OpenDialog) => void
}
function NoteEditor({ note, workspace, t, onEdit, onClose }: Pick<Props, 'workspace' | 't' | 'onEdit' | 'onClose'> & { note: ContextNote }) {
  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const [category, setCategory] = useState(note.category)
  const source = workspace.sources.find(source => source.id === note.sourceId)
  return <Dialog title={t('editNote', { title: note.title })} t={t} onClose={onClose} wide><form onSubmit={event => { event.preventDefault(); onEdit(note.id, { title, body, category }); onClose() }}>
    <p className="dialog-help">{t('rawNote')}</p><p className="provenance editor-provenance">{source?.name} · {note.locator}{note.role ? ` · ${t('role')} ${t(note.role)}` : ''}</p>
    <label className="field-label" htmlFor="note-title">{t('title')}</label><input id="note-title" value={title} maxLength={MAX_TITLE_CHARS} onChange={event => setTitle(event.target.value)} />
    <label className="field-label" htmlFor="note-body">{t('body')}</label><textarea id="note-body" className="note-body" value={body} maxLength={MAX_NOTE_CHARS} onChange={event => setBody(event.target.value)} rows={10} />
    <label className="field-label" htmlFor="note-category">{t('suggestedCategory')}</label><select id="note-category" value={category} onChange={event => setCategory(event.target.value as NoteCategory)}>{CATEGORIES.map(category => <option key={category} value={category}>{t(category)}</option>)}</select>
    <div className="dialog-actions"><button className="secondary-button" type="button" onClick={onClose}>{t('cancel')}</button><button className="primary-button" type="submit">{t('save')}</button></div>
  </form></Dialog>
}
function PasteDialog({ t, onClose, onPaste }: Pick<Props, 't' | 'onClose' | 'onPaste'>) {
  const [name, setName] = useState('pasted-notes.md')
  const [text, setText] = useState('')
  return <Dialog title={t('pasteTitle')} t={t} onClose={onClose} wide><form onSubmit={event => { event.preventDefault(); onPaste(new File([text], name, { type: 'text/plain' })); onClose() }}>
    <p className="dialog-help">{t('pasteHelp')}</p><label className="field-label" htmlFor="paste-name">{t('pasteName')}</label><input id="paste-name" required maxLength={1024} pattern=".+\.(md|markdown|txt|text)" value={name} onChange={event => setName(event.target.value)} />
    <label className="field-label" htmlFor="paste-body">{t('pasteBody')}</label><textarea id="paste-body" value={text} onChange={event => setText(event.target.value)} rows={12} required />
    <div className="dialog-actions"><button className="secondary-button" type="button" onClick={onClose}>{t('cancel')}</button><button className="primary-button" type="submit" disabled={!text.trim() || !name.trim()}>{t('importPasted')}</button></div>
  </form></Dialog>
}
function CopyDialog({ text, t, onClose }: { text: string; t: Translate; onClose: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return <Dialog title={t('copyFallbackTitle')} t={t} onClose={onClose} wide><p className="dialog-help">{t('copyFallbackHelp')}</p><textarea ref={ref} className="manual-copy" aria-label={t('copyFallbackTitle')} readOnly value={text} rows={14} onFocus={event => event.target.select()} /><div className="dialog-actions"><button className="primary-button" onClick={() => { ref.current?.focus(); ref.current?.select() }}>{t('selectText')}</button><button className="secondary-button" onClick={onClose}>{t('close')}</button></div></Dialog>
}
function PrivacyDialog({ workspace, privacy, t, onClose, onPrivacy, onOpen }: Pick<Props, 'workspace' | 'privacy' | 't' | 'onClose' | 'onPrivacy' | 'onOpen'>) {
  const findings = useMemo(() => scanWorkspace(workspace, privacy), [workspace, privacy])
  const noteMap = new Map(workspace.notes.map(note => [note.id, note]))
  const sourceMap = new Map(workspace.sources.map(source => [source.id, source]))
  return <Dialog title={t('privacyTitle')} t={t} onClose={onClose} wide>
    <p className="dialog-help">{t('privacyBestEffort')}</p><div className="privacy-options"><label><input type="checkbox" checked={privacy.maskEmails} onChange={event => onPrivacy({ ...privacy, maskEmails: event.target.checked })} />{t('maskEmails')}</label><label><input type="checkbox" checked={privacy.maskHomePaths} onChange={event => onPrivacy({ ...privacy, maskHomePaths: event.target.checked })} />{t('maskHomePaths')}</label></div><p className="dialog-help">{t('alwaysMasked')}</p>
    <p>{t('scanSummary', { count: findings.length })}</p>{findings.length ? <ul className="finding-list">{findings.slice(0, 100).map((finding, index) => {
      const note = finding.noteId ? noteMap.get(finding.noteId) : undefined
      const source = finding.sourceId ? sourceMap.get(finding.sourceId) : undefined
      return <li key={index}><button onClick={() => onOpen(note ? { kind: 'edit', note } : source ? { kind: 'source', source } : { kind: 'title' })}>{note?.title ?? source?.name ?? t('workspaceMetadata')}</button><span>{finding.field} · {finding.kind} · {finding.start}–{finding.end}</span></li>
    })}</ul> : <p className="dialog-help">{t('scanNone')}</p>}{findings.length > 100 ? <p>{t('findingsLimited')}</p> : null}<p className="dialog-help">{t('privacyDetail')}</p>
  </Dialog>
}
function TitleDialog({ workspace, t, onTitle, onClose }: Pick<Props, 'workspace' | 't' | 'onTitle' | 'onClose'>) {
  const [title, setTitle] = useState(workspace.title)
  return <Dialog title={t('titleLabel')} t={t} onClose={onClose}><form onSubmit={event => { event.preventDefault(); onTitle(title); onClose() }}><label className="field-label" htmlFor="workspace-title">{t('titleLabel')}</label><input id="workspace-title" value={title} maxLength={MAX_TITLE_CHARS} onChange={event => setTitle(event.target.value)} /><div className="dialog-actions"><button type="button" className="secondary-button" onClick={onClose}>{t('cancel')}</button><button type="submit" className="primary-button">{t('save')}</button></div></form></Dialog>
}
export function WorkspaceDialogs(props: Props) {
  const { dialog, workspace, t, onClose } = props
  switch (dialog.kind) {
    case 'edit': return <NoteEditor key={dialog.note.id} note={dialog.note} {...props} />
    case 'paste': return <PasteDialog {...props} />
    case 'copy': return <CopyDialog text={dialog.text} t={t} onClose={onClose} />
    case 'privacy': return <PrivacyDialog {...props} />
    case 'title': return <TitleDialog {...props} />
    case 'clear': case 'reset': {
      const clear = dialog.kind === 'clear'
      return <Dialog title={t(clear ? 'clearTitle' : 'resetTitle')} t={t} onClose={onClose}><p className="dialog-help">{t(clear ? 'clearHelp' : 'resetHelp')}</p><div className="dialog-actions"><button className="secondary-button" onClick={onClose}>{t('cancel')}</button><button className="primary-button" onClick={() => { (clear ? props.onClear : props.onReset)(); onClose() }}>{t(clear ? 'clearConfirm' : 'resetConfirm')}</button></div></Dialog>
    }
    case 'source': {
      const { source } = dialog
      return <Dialog title={t('sourceDetails')} t={t} onClose={onClose}><h3 className="source-dialog-name">{source.name}</h3><dl className="source-details"><dt>{t('source')}</dt><dd>{source.format} · {source.bytes.toLocaleString()} B</dd><dt>SHA-256</dt><dd><code>{source.sha256}</code></dd><dt>ISO 8601</dt><dd>{source.importedAt}</dd></dl><p className="dialog-help">{t('notesCount', { count: workspace.notes.filter(note => note.sourceId === source.id).length })}</p><p className="dialog-help">{t('privacyDetail')}</p></Dialog>
    }
    case 'help': return <Dialog title={t('helpTitle')} t={t} onClose={onClose}><ol className="help-steps"><li>{t('help1')}</li><li>{t('help2')}</li><li>{t('help3')}</li></ol><p className="dialog-help">{t('help4')}</p></Dialog>
    case 'limits': return <Dialog title={t('limitsTitle')} t={t} onClose={onClose}><p className="dialog-help">{t('limitsBody')}</p><p className="dialog-help">{t('limitsNumbers')}</p><p className="dialog-help">{t('privacyDetail')}</p></Dialog>
  }
}
