import type { ContextNote, Source, Workspace } from './types'

const byteSize = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength

/** Exact compact-JSON byte accounting without serializing a growing workspace. */
export class PortableSize {
  bytes: number
  private notes = 0
  private sources = new Set<string>()
  private sourceBytes = new Map<string, number>()
  constructor(emptyWorkspace: Workspace) { this.bytes = byteSize(emptyWorkspace) }
  additionalBytes(note: ContextNote, source: Source): number {
    let additional = byteSize(note) + (this.notes ? 1 : 0)
    if (!this.sources.has(source.id)) {
      if (!this.sourceBytes.has(source.id)) this.sourceBytes.set(source.id, byteSize(source))
      additional += this.sourceBytes.get(source.id)! + (this.sources.size ? 1 : 0)
    }
    return additional
  }
  include(note: ContextNote, source: Source, additional = this.additionalBytes(note, source)): void {
    this.bytes += additional
    this.notes++
    this.sources.add(source.id)
  }
}
