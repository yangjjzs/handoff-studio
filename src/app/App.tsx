import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { createBundle, TARGET_PATHS } from '../core'
import { EXAMPLE_FILES } from '../data/examples'
import { readLocalFile } from '../import/client'
import { translator } from '../i18n/messages'
import type { Locale } from '../i18n/messages'
import { Header } from '../components/Header'
import { Icon } from '../components/Icon'
import { SourceRail } from '../components/SourceRail'
import { TaskInput } from '../components/TaskInput'
import { NoteList } from '../components/NoteList'
import { ExportPreview } from '../components/ExportPreview'
import { Notices } from '../components/Notices'
import { WorkspaceDialogs } from '../components/WorkspaceDialogs'
import type { OpenDialog } from '../components/WorkspaceDialogs'
import { appReducer, initialState } from './state'
import type { AppAction } from './state'
import { createImportQueue } from './import-batch'
import { downloadBlob, saveFresh } from './export-actions'
import { useCompiled } from './useCompiled'

const importFiles = createImportQueue(readLocalFile, 3)
type MobileTab = 'sources' | 'review' | 'export'
const tabs: MobileTab[] = ['sources', 'review', 'export']

export function App() {
  const [state, reducerDispatch] = useReducer(appReducer, undefined, initialState)
  const [locale, setLocale] = useState<Locale>('en')
  const [mobileTab, setMobileTab] = useState<MobileTab>('review')
  const [sourceId, setSourceId] = useState('')
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<'copied' | 'exportFailed' | 'exportStale' | null>(null)
  const [generation, setGeneration] = useState(0)
  const latestGeneration = useRef(0)
  const session = useRef(0)
  const t = translator(locale)
  const number = (value: number) => value.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')
  const dispatch = useCallback((action: AppAction) => {
    if (action.type !== 'dismiss-notices') setGeneration(++latestGeneration.current)
    reducerDispatch(action)
  }, [])
  const startImport = useCallback(async (files: File[], kind: 'example' | 'user') => {
    if (!files.length) return
    const ticket = ++session.current
    dispatch({ type: 'begin-import', session: ticket, kind })
    const entries = await importFiles(files, () => session.current === ticket)
    if (session.current !== ticket) return
    dispatch({ type: 'finish-import', session: ticket, entries })
    setSourceId('')
  }, [dispatch])
  const loadExample = useCallback(() => {
    setSourceId('')
    void startImport(EXAMPLE_FILES.map(file => new File([file.text], file.name, { type: 'text/plain' })), 'example')
  }, [startImport])
  useEffect(() => {
    const currentSession = session
    const timer = setTimeout(loadExample, 0)
    return () => { clearTimeout(timer); currentSession.current++ }
  }, [loadExample])
  useEffect(() => { document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en' }, [locale])
  const snapshot = useCompiled(state.workspace, state.options, generation)
  const fresh = snapshot?.generation === generation
  const compiled = snapshot?.result
  const selected = state.workspace.notes.filter(note => note.selected).length
  const currentExport = () => fresh && !state.importing && compiled && !compiled.blockedReason && compiled.includedNoteIds.length && snapshot?.generation === latestGeneration.current ? snapshot : undefined
  const closeDialog = () => setDialog(null)
  const openDialog = (next: OpenDialog) => setDialog(next)
  const copy = async () => {
    const current = currentExport()
    if (!current) return
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(current.result.preview)
      if (latestGeneration.current === current.generation) setFeedback('copied')
    } catch {
      if (latestGeneration.current === current.generation) setDialog({ kind: 'copy', text: current.result.preview, generation: current.generation })
    }
  }
  const bundle = async () => {
    const current = currentExport()
    if (!current || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const saved = await saveFresh(current.generation, () => latestGeneration.current, () => createBundle(current.result), bytes => downloadBlob(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), 'handoff-bundle.zip'))
      if (!saved) setFeedback('exportStale')
    } catch { if (latestGeneration.current === current.generation) setFeedback('exportFailed') }
    finally { setBusy(false) }
  }
  const documentDownload = () => {
    const current = currentExport()
    if (!current) return
    const path = TARGET_PATHS[state.options.target]
    downloadBlob(new Blob([current.result.documents[state.options.target]], { type: 'text/markdown;charset=utf-8' }), path.split('/').at(-1)!)
  }
  const handleTabKeys = (event: React.KeyboardEvent<HTMLButtonElement>, tab: MobileTab) => {
    const index = tabs.indexOf(tab)
    const next = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index + 2) % tabs.length] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[2] : undefined
    if (!next) return
    event.preventDefault()
    setMobileTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }
  return <>
    <div id="app-surface" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void startImport([...event.dataTransfer.files], 'user') }}>
      <Header t={t} onHelp={() => openDialog({ kind: 'help' })} onLanguage={() => { setGeneration(++latestGeneration.current); setLocale(value => value === 'en' ? 'zh' : 'en') }} />
      <main className="page" id="main">
        <section className="hero"><div><h1>{t('heroFirst')}<br />{t('heroSecond')}</h1><p>{t('subtitle')}</p></div><div className="privacy-intro"><Icon name="shield" /><div><strong>{t('localTitle')}</strong><span>{t('localBody')}<br />{t('nothingUploaded')}</span></div></div></section>
        <Notices notices={state.notices} t={t} onDismiss={() => dispatch({ type: 'dismiss-notices' })} />
        <section className="workspace" aria-label="Handoff Studio">
          <div className="workspace-top"><div className="workspace-name"><span className="dot" /><button className="workspace-title" onClick={() => openDialog({ kind: 'title' })} aria-label={t('titleLabel')}>{state.workspace.title || t('untitled')}</button>{state.mode === 'example' ? <span className="example">{t('fictional')}</span> : null}</div><div className="workspace-actions"><span className="workspace-status" role="status">{t(state.importing ? 'importing' : fresh ? 'ready' : 'compiling')}</span><button className="workspace-reset" onClick={() => openDialog({ kind: 'reset' })}>{t('reset')}</button><button className="workspace-reset" onClick={() => openDialog({ kind: 'clear' })}>{t('clear')}</button></div></div>
          <div className="mobile-tabs" role="tablist" aria-label="Handoff Studio">{tabs.map(tab => <button key={tab} id={`tab-${tab}`} role="tab" aria-selected={mobileTab === tab} aria-controls={`panel-${tab}`} tabIndex={mobileTab === tab ? 0 : -1} onKeyDown={event => handleTabKeys(event, tab)} onClick={() => setMobileTab(tab)}>{t(tab)}</button>)}</div>
          <div className="columns">
            <SourceRail sources={state.workspace.sources} notes={state.workspace.notes} sourceId={sourceId} onFilter={id => { setSourceId(id); setMobileTab('review') }} onFiles={files => { void startImport(files, 'user') }} onPaste={() => openDialog({ kind: 'paste' })} onReset={() => openDialog({ kind: 'reset' })} t={t} active={mobileTab === 'sources'} />
            <section id="panel-review" role="tabpanel" aria-labelledby="tab-review" className={`review region${mobileTab === 'review' ? ' mobile-active' : ''}`} aria-label={t('review')}>
              <div className="panel-heading"><h2>{t('reviewTitle')} <span className="count">{state.workspace.notes.length}</span></h2></div>
              <TaskInput value={state.workspace.task} onChange={value => dispatch({ type: 'task', value })} t={t} />
              <NoteList key={state.session} notes={state.workspace.notes} sources={state.workspace.sources} sourceId={sourceId} selectedTotal={selected} omittedIds={fresh ? compiled?.omittedNoteIds ?? [] : []} t={t} onSelect={(id, value) => dispatch({ type: 'select', id, selected: value })} onSelectMany={(ids, value) => dispatch({ type: 'select-many', ids, selected: value })} onPin={id => dispatch({ type: 'pin', id })} onEdit={note => openDialog({ kind: 'edit', note })} onSource={source => openDialog({ kind: 'source', source })} />
            </section>
            <ExportPreview options={state.options} compiled={compiled} fresh={fresh} importing={state.importing} busy={busy} active={mobileTab === 'export'} t={t} number={number} onOptions={changes => dispatch({ type: 'options', changes })} onPrivacy={() => openDialog({ kind: 'privacy' })} onHelp={() => openDialog({ kind: 'help' })} onBundle={() => { void bundle() }} onCopy={() => { void copy() }} onDocument={documentDownload} />
          </div>
        </section>
        <div className="action-feedback" role="status">{feedback ? t(feedback) : ''}</div>
        <footer className="footer"><span>{t('sessionOnly')}<button className="mobile-footer-help" onClick={() => openDialog({ kind: 'help' })}>{t('howUse')}</button></span><span className="footer-right">{t('privacyFooter')} <button onClick={() => openDialog({ kind: 'limits' })}>{t('privacyLimits')}<Icon name="arrow" /></button></span></footer>
      </main>
    </div>
    {dialog && (dialog.kind !== 'copy' || dialog.generation === generation) ? <WorkspaceDialogs key={dialog.kind} dialog={dialog} workspace={state.workspace} privacy={state.options.privacy} t={t} onClose={closeDialog} onClear={() => { dispatch({ type: 'clear', session: ++session.current }); setSourceId('') }} onReset={loadExample} onPaste={file => { void startImport([file], 'user') }} onEdit={(id, changes) => dispatch({ type: 'edit', id, changes })} onTitle={value => dispatch({ type: 'title', value })} onPrivacy={privacy => dispatch({ type: 'options', changes: { privacy } })} onOpen={openDialog} /> : null}
  </>
}
