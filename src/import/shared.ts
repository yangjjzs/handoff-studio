import { MAX_FILE_BYTES, MAX_NOTES, MAX_NOTE_CHARS, MAX_TITLE_CHARS } from '../core/limits'
import type { ContextNote, ImportInput, ImportResult, MessageRole, NoteCategory, SourceFormat } from '../core/types'

export class ImportError extends Error {
  readonly code: string
  readonly file: string
  constructor(file: string, code: string, message: string) {
    super(message)
    this.name = 'ImportError'
    this.file = file
    this.code = code
  }
}
export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 64) return false
  const date = /^(\d{4})-(\d{2})-(\d{2})T/.exec(value)
  if (!date || !Number.isFinite(Date.parse(value))) return false
  const year = Number(date[1])
  const month = Number(date[2])
  const day = Number(date[3])
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}
export function validateInput(input: ImportInput): void {
  if (!Number.isSafeInteger(input.bytes) || input.bytes < 0 || input.bytes > MAX_FILE_BYTES || input.text.length > MAX_FILE_BYTES) {
    throw new ImportError(input.name, 'file-too-large', 'Files must be at most 16 MiB. Split larger files before importing.')
  }
  if (!input.name.trim() || input.name.length > 1024 || !/^[a-f\d]{64}$/i.test(input.sha256) || !validDate(input.importedAt)) {
    throw new ImportError(input.name, 'invalid-input', 'Invalid import name, SHA-256, or import timestamp.')
  }
}
/** Iterative inspection also bounds hostile nesting before any schema traversal. */
export function assertSafeJson(value: unknown, file: string): void {
  const stack = [{ value, depth: 0 }]
  let count = 0
  while (stack.length) {
    const item = stack.pop()!
    if (++count > 250_000 || item.depth > 100) throw new ImportError(file, 'json-complexity', 'JSON structure is too complex. Split the export before importing.')
    if (item.value === null || typeof item.value !== 'object') continue
    const keys = Array.isArray(item.value) ? undefined : Object.keys(item.value)
    const size = keys?.length ?? (item.value as unknown[]).length
    if (count + stack.length + size > 250_000) throw new ImportError(file, 'json-complexity', 'JSON structure is too complex. Split the export before importing.')
    for (let index = 0; index < size; index++) {
      const key = keys?.[index] ?? String(index)
      const child = (item.value as Record<string, unknown>)[key]
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        throw new ImportError(file, 'unsafe-json', 'Unsafe prototype key in JSON.')
      }
      stack.push({ value: child, depth: item.depth + 1 })
    }
  }
}
export function decodeJson(text: string, file: string): unknown {
  let value: unknown
  try { value = JSON.parse(text) }
  catch { throw new ImportError(file, 'invalid-json', 'Invalid JSON. Export a supported conversation or portable handoff JSON file.') }
  assertSafeJson(value, file)
  return value
}
export function categoryFor(title: string): NoteCategory {
  if (/decision|decided|决定|决策/i.test(title)) return 'decision'
  if (/preference|prefer|偏好/i.test(title)) return 'preference'
  if (/task|todo|next|任务|待办|下一步/i.test(title)) return 'task'
  if (/overview|intro|概述|简介/i.test(title)) return 'overview'
  return 'reference'
}
export class ImportBuilder {
  readonly result: ImportResult
  readonly sourceId: string
  constructor(readonly input: ImportInput, format: SourceFormat) {
    this.sourceId = `source-${input.sha256.toLowerCase()}`
    this.result = { sources: [{ id: this.sourceId, name: input.name, format, bytes: input.bytes, sha256: input.sha256.toLowerCase(), importedAt: input.importedAt }], notes: [], warnings: [] }
  }
  warn(code: string, message: string): void {
    this.result.warnings.push({ file: this.input.name, code, message })
  }
  add(body: string, title: string, locator: string, role?: MessageRole): void {
    if (!body.trim()) return
    if (locator.length > 4096) throw new ImportError(this.input.name, 'invalid-locator', 'A source message identifier creates a locator longer than 4096 characters.')
    if (body.length > MAX_NOTE_CHARS) throw new ImportError(this.input.name, 'note-too-large', `A note exceeds ${MAX_NOTE_CHARS} characters at ${locator}. Split it before importing.`)
    if (this.result.notes.length >= MAX_NOTES) throw new ImportError(this.input.name, 'too-many-notes', `An import may contain at most ${MAX_NOTES} notes. Split it before importing.`)
    if (title.length > MAX_TITLE_CHARS) this.warn('title-shortened', `The display title at ${locator} was shortened to ${MAX_TITLE_CHARS} characters. The note body is unchanged.`)
    const note: ContextNote = { id: `note-${this.input.sha256.toLowerCase()}-${this.result.notes.length}`, sourceId: this.sourceId, body, title: title.slice(0, MAX_TITLE_CHARS), locator, category: categoryFor(title), selected: true, pinned: false }
    if (role) note.role = role
    this.result.notes.push(note)
  }
  finish(): ImportResult {
    if (!this.result.notes.length) this.warn('empty-document', 'No supported non-empty narrative text was found in this document.')
    return this.result
  }
}
export function label(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}
export function textBlocks(value: unknown, allowed: readonly string[]): string {
  if (!Array.isArray(value)) return ''
  return value.flatMap(block => record(block) && typeof block.type === 'string' && allowed.includes(block.type) && typeof block.text === 'string' ? [block.text] : []).join('\n')
}
