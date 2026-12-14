import { createHash, webcrypto } from 'node:crypto'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseDocument } from '../import'
import { createBundle } from './bundle'
import { compileHandoff } from './compile'
import { defaultOptions, makeWorkspace } from './test-helpers'

afterEach(() => vi.unstubAllGlobals())
describe('sanitized bundle', () => {
  it('exports precisely eight safe paths and independently verifiable UTF-8 sizes and hashes', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const workspace = makeWorkspace([{ body: '机器人 fictional context', role: 'user' }, { body: 'UNSELECTED_SENTINEL', selected: false }])
    workspace.sources[0].name = '../../malicious/name.md'
    const compiled = compileHandoff(workspace, defaultOptions())
    const archive = unzipSync(await createBundle(compiled))
    expect(Object.keys(archive).sort()).toEqual([
      '.cursor/rules/handoff.mdc', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'HANDOFF.md', 'README.md', 'handoff.json', 'manifest.json',
    ])
    const manifest = JSON.parse(strFromU8(archive['manifest.json'])) as { schemaVersion: number; files: { path: string; bytes: number; sha256: string }[] }
    expect(manifest.schemaVersion).toBe(1)
    expect(manifest.files.map(file => file.path).sort()).toEqual([
      '.cursor/rules/handoff.mdc', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'HANDOFF.md', 'README.md', 'handoff.json',
    ])
    for (const file of manifest.files) {
      expect(file.bytes).toBe(archive[file.path].length)
      expect(file.sha256).toBe(createHash('sha256').update(archive[file.path]).digest('hex'))
    }
    expect(strFromU8(archive['HANDOFF.md'])).toBe(compiled.documents.general)
    expect(strFromU8(archive['AGENTS.md'])).toBe(compiled.documents.codex)
    expect(strFromU8(archive['CLAUDE.md'])).toBe(compiled.documents.claude)
    expect(strFromU8(archive['GEMINI.md'])).toBe(compiled.documents.gemini)
    expect(strFromU8(archive['.cursor/rules/handoff.mdc'])).toBe(compiled.documents.cursor)
    const portable = strFromU8(archive['handoff.json'])
    const imported = parseDocument({ name: 'handoff.json', text: portable, bytes: archive['handoff.json'].length, sha256: createHash('sha256').update(archive['handoff.json']).digest('hex'), importedAt: '2026-12-14T00:00:00.000Z' })
    expect(imported.notes[0]).toMatchObject({ role: 'user', body: '机器人 fictional context' })
    for (const bytes of Object.values(archive)) expect(strFromU8(bytes)).not.toContain('UNSELECTED_SENTINEL')
    expect(strFromU8(archive['README.md'])).toContain('manual review')
  })
  it('masks source/task secrets on the same path as document and portable exports', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const workspace = makeWorkspace([{ body: 'password="fictional-credential"' }])
    workspace.task = 'demo@example.test'
    workspace.sources[0].name = '/home/fictional/notes.md'
    const archive = unzipSync(await createBundle(compileHandoff(workspace, defaultOptions())))
    for (const bytes of Object.values(archive)) {
      const text = strFromU8(bytes)
      expect(text).not.toContain('fictional-credential')
      expect(text).not.toContain('demo@example.test')
      expect(text).not.toContain('/home/fictional')
    }
  })
  it('refuses blocked and empty results before archive generation', async () => {
    const blocked = compileHandoff(makeWorkspace(), defaultOptions({ tokenBudget: 0 }))
    await expect(createBundle(blocked)).rejects.toThrow(/blocked|empty/i)
    const empty = compileHandoff(makeWorkspace([{ selected: false }]), defaultOptions())
    await expect(createBundle(empty)).rejects.toThrow(/blocked|empty/i)
  })
})
