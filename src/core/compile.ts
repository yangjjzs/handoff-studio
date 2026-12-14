import type { CompileOptions, CompiledHandoff, Workspace } from './types'
import { documentExcerpt, documentFooter, documentPrefixes } from './documents'
import { characterWeight } from './estimate'
import { MAX_FILE_BYTES } from './limits'
import { PortableSize } from './portable-size'
import { rankNotes } from './rank'
import { sanitizeCandidates } from './sanitize'

export function compileHandoff(workspace: Workspace, options: CompileOptions): CompiledHandoff {
  const candidates = rankNotes(workspace.notes.filter(note => note.selected || note.pinned), workspace.task)
  const { portable, prepared, sanitizedSources, baseFindingCount } = sanitizeCandidates(workspace, candidates, options.privacy)
  const portableSize = new PortableSize(portable)
  let portableSizeLimited = false
  const emptyDocuments = { general: '', codex: '', claude: '', gemini: '', cursor: '' }
  const blocked = (blockedReason: CompiledHandoff['blockedReason'], omittedNoteIds: string[] = [], sourceEstimatedTokens = 0): CompiledHandoff => ({
    documents: emptyDocuments, preview: '', includedNoteIds: [], omittedNoteIds, estimatedTokens: 0,
    sourceEstimatedTokens, findingCount: baseFindingCount, sanitizedWorkspace: portable, portableSizeLimited, blockedReason,
  })
  if (!Number.isSafeInteger(options.tokenBudget) || options.tokenBudget <= 0) return blocked('invalid-budget')
  if (!prepared.length) return blocked('empty-selection')

  const prefixes = documentPrefixes(portable)
  const prefixWeight = Math.max(...Object.values(prefixes).map(characterWeight))
  const fragments = prepared.map(candidate => documentExcerpt(candidate.note, candidate.source))
  const weights = fragments.map(characterWeight)
  const estimate = (weight: number, included: number) => Math.ceil((prefixWeight + weight + characterWeight(documentFooter(included, prepared.length - included))) / 4)
  const sourceEstimatedTokens = estimate(weights.reduce((total, weight) => total + weight, 0), prepared.length)
  const pinCount = prepared.filter(candidate => candidate.note.pinned).length
  let includedWeight = weights.slice(0, pinCount).reduce((total, weight) => total + weight, 0)
  for (let index = 0; index < pinCount; index++) portableSize.include(prepared[index].note, prepared[index].source)
  if (pinCount && portableSize.bytes > MAX_FILE_BYTES) {
    portableSizeLimited = true
    return blocked('pinned-over-size', candidates.map(note => note.id), sourceEstimatedTokens)
  }
  if (pinCount && estimate(includedWeight, pinCount) > options.tokenBudget) {
    return blocked('pinned-over-budget', candidates.map(note => note.id), sourceEstimatedTokens)
  }
  const includedIndices = Array.from({ length: pinCount }, (_, index) => index)
  const omittedNoteIds: string[] = []
  for (let index = pinCount; index < prepared.length; index++) {
    const additionalBytes = portableSize.additionalBytes(prepared[index].note, prepared[index].source)
    const fitsSize = portableSize.bytes + additionalBytes <= MAX_FILE_BYTES
    if (!fitsSize) portableSizeLimited = true
    if (fitsSize && estimate(includedWeight + weights[index], includedIndices.length + 1) <= options.tokenBudget) {
      includedIndices.push(index)
      includedWeight += weights[index]
      portableSize.include(prepared[index].note, prepared[index].source, additionalBytes)
    } else omittedNoteIds.push(prepared[index].original.id)
  }
  if (!includedIndices.length) return blocked('empty-selection', omittedNoteIds, sourceEstimatedTokens)

  const referenced = new Set<string>()
  let findingCount = baseFindingCount
  for (const index of includedIndices) {
    const candidate = prepared[index]
    portable.notes.push(candidate.note)
    findingCount += candidate.findingCount
    if (!referenced.has(candidate.source.id)) {
      referenced.add(candidate.source.id)
      portable.sources.push(candidate.source)
      findingCount += sanitizedSources.get(candidate.original.sourceId)!.findingCount
    }
  }
  const context = includedIndices.map(index => fragments[index]).join('') + documentFooter(includedIndices.length, omittedNoteIds.length)
  const documents = {
    general: prefixes.general + context, codex: prefixes.codex + context, claude: prefixes.claude + context,
    gemini: prefixes.gemini + context, cursor: prefixes.cursor + context,
  }
  return {
    documents, preview: documents[options.target], includedNoteIds: includedIndices.map(index => prepared[index].original.id),
    omittedNoteIds, estimatedTokens: estimate(includedWeight, includedIndices.length), sourceEstimatedTokens, findingCount, sanitizedWorkspace: portable, portableSizeLimited,
  }
}
