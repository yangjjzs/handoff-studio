export type SourceFormat = 'markdown' | 'text' | 'chatgpt' | 'claude' | 'codex' | 'handoff'
export type NoteCategory = 'overview' | 'decision' | 'preference' | 'task' | 'reference'
export type MessageRole = 'user' | 'assistant' | 'system'
export type Target = 'general' | 'codex' | 'claude' | 'gemini' | 'cursor'

export interface Source {
  id: string
  name: string
  format: SourceFormat
  bytes: number
  sha256: string
  importedAt: string
}

export interface ContextNote {
  id: string
  sourceId: string
  title: string
  body: string
  category: NoteCategory
  locator: string
  role?: MessageRole
  selected: boolean
  pinned: boolean
  edited?: boolean
}

export interface Workspace {
  schemaVersion: 1
  id: string
  title: string
  task: string
  sources: Source[]
  notes: ContextNote[]
  updatedAt: string
}

export interface ImportInput {
  name: string
  text: string
  bytes: number
  sha256: string
  importedAt: string
}

export interface ImportIssue {
  file: string
  code: string
  message: string
}

export interface ImportResult {
  sources: Source[]
  notes: ContextNote[]
  warnings: ImportIssue[]
  workspace?: Pick<Workspace, 'title' | 'task'>
}

export interface PrivacyOptions {
  maskEmails: boolean
  maskHomePaths: boolean
}

export interface CompileOptions {
  target: Target
  tokenBudget: number
  privacy: PrivacyOptions
}

export interface CompiledHandoff {
  documents: Record<Target, string>
  preview: string
  includedNoteIds: string[]
  omittedNoteIds: string[]
  estimatedTokens: number
  sourceEstimatedTokens: number
  findingCount: number
  sanitizedWorkspace: Workspace
  /** Some selected notes exceed the 16 MiB serialized portable JSON constraint. */
  portableSizeLimited?: boolean
  blockedReason?: 'empty-selection' | 'pinned-over-budget' | 'pinned-over-size' | 'invalid-budget'
}
