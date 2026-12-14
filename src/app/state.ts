import type { CompileOptions, ContextNote, ImportIssue, ImportResult, Workspace } from '../core/types'
import { MAX_NOTES, MAX_NOTE_CHARS, MAX_TITLE_CHARS } from '../core/limits'

export type WorkspaceMode = 'empty' | 'example' | 'real'
export interface ImportEntry { file: string; result?: ImportResult; issue?: ImportIssue }
export interface AppNotice { kind: 'error' | 'warning' | 'info'; code: string; file?: string; detail?: string }
export interface AppState {
  workspace: Workspace
  mode: WorkspaceMode
  revision: number
  session: number
  importing: boolean
  importKind?: 'example' | 'user'
  options: CompileOptions
  notices: AppNotice[]
}
export type AppAction =
  | { type: 'begin-import'; session: number; kind: 'example' | 'user' }
  | { type: 'finish-import'; session: number; entries: ImportEntry[] }
  | { type: 'clear'; session: number }
  | { type: 'select'; id: string; selected: boolean }
  | { type: 'select-many'; ids: string[]; selected: boolean }
  | { type: 'pin'; id: string }
  | { type: 'edit'; id: string; changes: Pick<ContextNote, 'title' | 'body' | 'category'> }
  | { type: 'task'; value: string }
  | { type: 'title'; value: string }
  | { type: 'options'; changes: Partial<CompileOptions> }
  | { type: 'dismiss-notices' }

export const EXAMPLE_TASK = 'Build the catalogue search and check keyboard access.'
export function initialState(): AppState {
  return {
    workspace: { schemaVersion: 1, id: 'workspace-session', title: 'Untitled workspace', task: '', sources: [], notes: [], updatedAt: new Date().toISOString() },
    mode: 'empty', revision: 0, session: 0, importing: false,
    options: { target: 'codex', tokenBudget: 4000, privacy: { maskEmails: true, maskHomePaths: true } }, notices: [],
  }
}
function changed(state: AppState, workspace: Workspace): AppState {
  return { ...state, workspace: { ...workspace, updatedAt: new Date().toISOString() }, revision: state.revision + 1 }
}
function mergeEntries(state: AppState, entries: ImportEntry[]): AppState {
  let workspace = state.workspace
  let mode = state.mode
  const notices: AppNotice[] = []
  for (const entry of entries) {
    if (entry.issue) notices.push({ kind: 'error', code: entry.issue.code, file: entry.issue.file, detail: entry.issue.message })
    const result = entry.result
    if (!result) continue
    notices.push(...result.warnings.map(issue => ({ kind: 'warning' as const, code: issue.code, file: issue.file, detail: issue.message })))
    if (!result.notes.length) continue
    const replacing = state.importKind === 'user' && mode !== 'real'
    const base = replacing ? initialState().workspace : workspace
    const oldIds = new Set(base.notes.map(note => note.id))
    const notes = result.notes.filter(note => !oldIds.has(note.id))
    if (base.notes.length + notes.length > MAX_NOTES) {
      notices.push({ kind: 'error', code: 'workspace-note-limit', file: entry.file })
      continue
    }
    if (notes.length < result.notes.length) notices.push({ kind: 'info', code: 'duplicates-skipped', file: entry.file })
    const sourceIds = new Set(base.sources.map(source => source.id))
    const sources = result.sources.filter(source => !sourceIds.has(source.id))
    const knownSources = new Set([...sourceIds, ...sources.map(source => source.id)])
    if (notes.some(note => !knownSources.has(note.sourceId))) {
      notices.push({ kind: 'error', code: 'missing-source', file: entry.file })
      continue
    }
    let title = base.title
    let task = base.task
    if (result.workspace && state.importKind === 'user') {
      if (mode === 'real') notices.push({ kind: 'info', code: 'metadata-retained', file: entry.file })
      else ({ title, task } = result.workspace)
    }
    workspace = { ...base, title, task, sources: [...base.sources, ...sources], notes: [...base.notes, ...notes] }
    if (state.importKind === 'user') mode = 'real'
  }
  return { ...changed(state, workspace), mode, importing: false, importKind: undefined, notices }
}
export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'begin-import': {
      if (action.session <= state.session) return state
      const example = action.kind === 'example'
      const workspace = example ? { ...initialState().workspace, title: 'Lantern Library', task: EXAMPLE_TASK } : state.workspace
      return { ...changed(state, workspace), mode: example ? 'example' : state.mode, session: action.session, importing: true, importKind: action.kind, notices: [] }
    }
    case 'finish-import':
      return action.session === state.session && state.importing ? mergeEntries(state, action.entries) : state
    case 'clear':
      return { ...initialState(), options: state.options, session: action.session, revision: state.revision + 1 }
    case 'select':
      return changed(state, { ...state.workspace, notes: state.workspace.notes.map(note => note.id === action.id ? { ...note, selected: action.selected, pinned: action.selected && note.pinned } : note) })
    case 'select-many': {
      const ids = new Set(action.ids)
      return changed(state, { ...state.workspace, notes: state.workspace.notes.map(note => ids.has(note.id) ? { ...note, selected: action.selected, pinned: action.selected && note.pinned } : note) })
    }
    case 'pin':
      return changed(state, { ...state.workspace, notes: state.workspace.notes.map(note => note.id === action.id ? { ...note, pinned: !note.pinned, selected: true } : note) })
    case 'edit':
      return changed(state, { ...state.workspace, notes: state.workspace.notes.map(note => note.id === action.id ? { ...note, ...action.changes, title: action.changes.title.slice(0, MAX_TITLE_CHARS), body: action.changes.body.slice(0, MAX_NOTE_CHARS), edited: note.edited || note.title !== action.changes.title || note.body !== action.changes.body } : note) })
    case 'task': return changed(state, { ...state.workspace, task: action.value.slice(0, MAX_NOTE_CHARS) })
    case 'title': return changed(state, { ...state.workspace, title: action.value.slice(0, MAX_TITLE_CHARS) })
    case 'options': return { ...state, options: { ...state.options, ...action.changes }, revision: state.revision + 1 }
    case 'dismiss-notices': return { ...state, notices: [] }
  }
}
