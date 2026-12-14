import { MAX_NOTE_CHARS, MAX_TITLE_CHARS } from './limits'
import { maskText } from './privacy'
import type { ContextNote, PrivacyOptions, Source, Workspace } from './types'

export interface SanitizedCandidate {
  original: ContextNote
  note: ContextNote
  source: Source
  findingCount: number
}

/** Construct an allowlisted portable representation, never copying arbitrary input keys. */
export function sanitizeCandidates(workspace: Workspace, candidates: ContextNote[], privacy: PrivacyOptions) {
  let metadataFindings = 0
  const mask = (text: string, max: number) => {
    const result = maskText(text, privacy, max)
    metadataFindings += result.findings.length
    return result.text
  }
  const label = (text: string, max: number, fallback: string) => {
    const value = mask(text, max)
    return value.trim() ? value : fallback
  }
  // Original identifiers are never exported. Scan them for accurate review counts.
  mask(workspace.id, 512)
  const portable: Workspace = {
    schemaVersion: 1, id: 'handoff-workspace', title: mask(workspace.title, MAX_TITLE_CHARS),
    task: mask(workspace.task, MAX_NOTE_CHARS), updatedAt: mask(workspace.updatedAt, 128), sources: [], notes: [],
  }
  const sourceMap = new Map(workspace.sources.map((source, index) => [source.id, { source, index }]))
  const sanitizedSources = new Map<string, { source: Source; findingCount: number }>()
  const prepared: SanitizedCandidate[] = candidates.map((original, index) => {
    const sourceEntry = sourceMap.get(original.sourceId)
    if (!sourceEntry) throw new Error('A selected note refers to a missing source.')
    let source = sanitizedSources.get(original.sourceId)
    if (!source) {
      const before = metadataFindings
      const input = sourceEntry.source
      mask(input.id, 512)
      source = {
        source: {
          id: `source-${sourceEntry.index}`, name: label(input.name, 1024, 'Source'),
          format: input.format, bytes: input.bytes, sha256: mask(input.sha256, 64), importedAt: mask(input.importedAt, 128),
        },
        findingCount: metadataFindings - before,
      }
      sanitizedSources.set(original.sourceId, source)
    }
    const before = metadataFindings
    mask(original.id, 512)
    // sourceId has the same value as the already-scanned source ID.
    const note: ContextNote = {
      id: `note-${index}`, sourceId: source.source.id, title: mask(original.title, MAX_TITLE_CHARS),
      body: mask(original.body, MAX_NOTE_CHARS), locator: label(original.locator, 4096, 'Source excerpt'),
      category: original.category, selected: true, pinned: original.pinned,
    }
    if (original.role !== undefined) {
      const role = mask(original.role, 128)
      if (role === 'user' || role === 'assistant' || role === 'system') note.role = role
    }
    if (original.edited !== undefined) note.edited = original.edited
    return { original, note, source: source.source, findingCount: metadataFindings - before }
  })
  // Source/note finding counts are included only after the note passes budget selection.
  const baseFindingCount = metadataFindings - prepared.reduce((total, candidate) => total + candidate.findingCount, 0)
    - [...sanitizedSources.values()].reduce((total, source) => total + source.findingCount, 0)
  return { portable, prepared, sanitizedSources, baseFindingCount }
}
