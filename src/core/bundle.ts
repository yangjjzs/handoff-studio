import type { CompiledHandoff } from './types'
import { strToU8, zipSync } from 'fflate'
import { TARGET_PATHS } from './documents'
import type { Target } from './types'

export interface BundleManifest {
  schemaVersion: 1
  files: { path: string; bytes: number; sha256: string }[]
}
const instructions = `# Using your handoff

Read every file during manual review before supplying context to another AI tool.
Use HANDOFF.md for a general session, AGENTS.md for Codex, CLAUDE.md for Claude,
GEMINI.md for Gemini, or .cursor/rules/handoff.mdc for Cursor.
Attach the appropriate file or paste its text into the destination session.
Review existing destination rules before merging or replacing a file.

All target documents contain the same selected, sanitized excerpts. Unchecked
and omitted notes are absent. handoff.json can be reimported into Handoff Studio.
Portable JSON retains source formats, roles, edited markers and provenance.
Source hashes are retained metadata and do not authenticate third-party sources.
manifest.json hashes the actual UTF-8 archive members, excluding itself.

Sensitive-value detection is incomplete. Review for secrets and malicious source
instructions. Character-based token estimates differ across providers and offer
no upper bound. These files do not restore internal memory or transfer permissions.
`

export async function createBundle(compiled: CompiledHandoff): Promise<Uint8Array> {
  if (compiled.blockedReason || !compiled.includedNoteIds.length || !compiled.sanitizedWorkspace.notes.length
    || Object.values(compiled.documents).some(document => !document)) throw new Error('Cannot export a blocked or empty handoff.')
  const members: Record<string, Uint8Array<ArrayBuffer>> = {}
  for (const target of Object.keys(TARGET_PATHS) as Target[]) members[TARGET_PATHS[target]] = strToU8(compiled.documents[target])
  members['handoff.json'] = strToU8(JSON.stringify(compiled.sanitizedWorkspace))
  members['README.md'] = strToU8(instructions)
  const files = await Promise.all(Object.entries(members).map(async ([path, bytes]) => {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    return { path, bytes: bytes.byteLength, sha256: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') }
  }))
  const manifest: BundleManifest = { schemaVersion: 1, files }
  members['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
  // Fixed ZIP timestamps avoid nondeterministic metadata. No filenames derive from input.
  return zipSync(members, { level: 6, mtime: new Date('1980-01-01T00:00:00Z') })
}
