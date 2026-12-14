import type { CompileOptions, ContextNote, Workspace } from './types'
export function makeWorkspace(notes: Partial<ContextNote>[] = [{ body: 'Public fictional context' }]): Workspace {
  return {
    schemaVersion: 1, id: 'fictional-workspace', title: 'Fictional project', task: '', updatedAt: '2026-12-14T00:00:00.000Z',
    sources: [{ id: 'source-0', name: 'fictional.md', format: 'markdown', bytes: 100, sha256: 'a'.repeat(64), importedAt: '2026-12-14T00:00:00.000Z' }],
    notes: notes.map((note, index) => ({ id: `note-${index}`, sourceId: 'source-0', title: `Note ${index}`, body: '', category: 'reference', locator: `lines ${index + 1}-${index + 1}`, selected: true, pinned: false, ...note })),
  }
}
export function defaultOptions(overrides: Partial<CompileOptions> = {}): CompileOptions {
  return { target: 'general', tokenBudget: 100_000, privacy: { maskEmails: true, maskHomePaths: true }, ...overrides }
}
