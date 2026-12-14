import { MAX_FILE_BYTES, MAX_NOTES, MAX_NOTE_CHARS, MAX_TITLE_CHARS } from '../core/limits'
import type { ContextNote, ImportInput, ImportResult, MessageRole, NoteCategory, Source, SourceFormat } from '../core/types'
import { ImportError, record, validDate } from './shared'

const formats: readonly SourceFormat[] = ['markdown', 'text', 'chatgpt', 'claude', 'codex', 'handoff']
const categories: readonly NoteCategory[] = ['overview', 'decision', 'preference', 'task', 'reference']
const roles: readonly MessageRole[] = ['user', 'assistant', 'system']

export function parsePortable(input: ImportInput, value: Record<string, unknown>): ImportResult {
  const fail = (detail: string): never => { throw new ImportError(input.name, 'invalid-portable', `Invalid portable handoff JSON. ${detail}`) }
  const string = (value: unknown, max: number, field: string, nonempty = false): string => {
    if (typeof value !== 'string' || value.length > max || (nonempty && !value.trim())) fail(`${field} must be ${nonempty ? 'a non-empty' : 'a'} string of at most ${max} characters.`)
    return value as string
  }
  if (value.schemaVersion !== 1) fail('Only schemaVersion 1 is supported.')
  string(value.id, 512, 'Workspace ID', true)
  const title = string(value.title, MAX_TITLE_CHARS, 'Workspace title')
  const task = string(value.task, MAX_NOTE_CHARS, 'Workspace task')
  if (!validDate(value.updatedAt)) fail('Workspace updatedAt must be an ISO timestamp.')
  if (!Array.isArray(value.sources) || value.sources.length > MAX_NOTES) fail(`Sources must be an array with at most ${MAX_NOTES} entries.`)
  if (!Array.isArray(value.notes) || value.notes.length > MAX_NOTES) fail(`Notes must be an array with at most ${MAX_NOTES} entries.`)
  const sourceIds = new Map<string, string>()
  const noteIds = new Set<string>()
  const sources: Source[] = (value.sources as unknown[]).map((source, index) => {
    if (!record(source)) return fail('Each source must be an object.')
    const oldId = string(source.id, 512, 'Source ID', true)
    if (sourceIds.has(oldId)) fail('Duplicate source ID.')
    const id = `source-${input.sha256.toLowerCase()}-portable-${index}`
    sourceIds.set(oldId, id)
    const name = string(source.name, 1024, 'Source name', true)
    if (!formats.includes(source.format as SourceFormat)) fail('Unknown source format.')
    if (!Number.isSafeInteger(source.bytes) || (source.bytes as number) < 0 || (source.bytes as number) > MAX_FILE_BYTES) fail('Source byte count must be between 0 and 16 MiB.')
    if (typeof source.sha256 !== 'string' || !/^[a-f\d]{64}$/i.test(source.sha256)) fail('Source SHA-256 must contain 64 hexadecimal characters.')
    if (!validDate(source.importedAt)) fail('Source importedAt must be an ISO timestamp.')
    return { id, name, format: source.format as SourceFormat, bytes: source.bytes as number, sha256: (source.sha256 as string).toLowerCase(), importedAt: source.importedAt as string }
  })
  const notes: ContextNote[] = (value.notes as unknown[]).map((note, index) => {
    if (!record(note)) return fail('Each note must be an object.')
    const oldId = string(note.id, 512, 'Note ID', true)
    if (noteIds.has(oldId)) fail('Duplicate note ID.')
    noteIds.add(oldId)
    const sourceId = sourceIds.get(string(note.sourceId, 512, 'Note source ID', true))
    if (!sourceId) return fail('A note refers to a missing source.')
    const title = string(note.title, MAX_TITLE_CHARS, 'Note title')
    const body = string(note.body, MAX_NOTE_CHARS, 'Note body')
    const locator = string(note.locator, 4096, 'Note locator', true)
    if (!categories.includes(note.category as NoteCategory)) fail('Unknown note category.')
    if (note.role !== undefined && !roles.includes(note.role as MessageRole)) fail('Unknown message role.')
    if (typeof note.selected !== 'boolean' || typeof note.pinned !== 'boolean') fail('Note selection and pinning must be booleans.')
    if (note.edited !== undefined && typeof note.edited !== 'boolean') fail('The edited marker must be a boolean when present.')
    const result: ContextNote = { id: `note-${input.sha256.toLowerCase()}-portable-${index}`, sourceId, title, body, locator, category: note.category as NoteCategory, selected: note.selected === true || note.pinned === true, pinned: note.pinned as boolean }
    if (note.role !== undefined) result.role = note.role as MessageRole
    if (note.edited !== undefined) result.edited = note.edited as boolean
    return result
  })
  return { sources, notes, workspace: { title, task }, warnings: notes.length ? [] : [{ file: input.name, code: 'empty-document', message: 'The portable handoff contains no notes.' }] }
}
