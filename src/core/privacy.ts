import type { PrivacyOptions, Workspace } from './types'
import { credentialUrlFindings, emailFindings } from './privacy-patterns'

export type PrivacyKind = 'private-key' | 'api-key' | 'credential' | 'jwt' | 'email' | 'home-path'
export interface PrivacyFinding { start: number; end: number; kind: PrivacyKind }
export interface WorkspacePrivacyFinding extends PrivacyFinding { field: string; noteId?: string; sourceId?: string }
/** Offsets are UTF-16 indices suitable for String.slice and textarea selections. */
export function scanText(text: string, options: PrivacyOptions): PrivacyFinding[] {
  const matches: PrivacyFinding[] = []
  const collect = (pattern: RegExp, kind: PrivacyKind, group = 0) => {
    for (const match of text.matchAll(pattern)) {
      const value = match[group]
      const start = match.index + (group ? match[0].indexOf(value) : 0)
      matches.push({ start, end: start + value.length, kind })
    }
  }
  collect(/-----BEGIN ([A-Z ]*PRIVATE KEY)-----[\s\S]*?(?:-----END \1-----|$)/g, 'private-key')
  collect(/\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35})\b/g, 'api-key')
  collect(/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, 'jwt')
  matches.push(...credentialUrlFindings(text))
  const assignment = /\b(?:[A-Za-z][A-Za-z\d]*_)*(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|password|passwd|secret|client[_-]?secret)\b["']?\s*[:=]\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s,;\]}]+))/gi
  for (const match of text.matchAll(assignment)) {
    const value = match[1] ?? match[2] ?? match[3]
    if (value.length < 8 || /^(?:true|false|null|undefined|example|placeholder|changeme|your[-_]|process\.|import\.|os\.|getenv|env\.|\$|<)/i.test(value)) continue
    const start = match.index + match[0].lastIndexOf(value)
    matches.push({ start, end: start + value.length, kind: 'credential' })
  }
  if (options.maskEmails) {
    const credentials = matches.filter(f => f.kind === 'credential').sort((a, b) => a.start - b.start)
    let credentialIndex = 0
    for (const finding of emailFindings(text)) {
      while (credentials[credentialIndex]?.end <= finding.start) credentialIndex++
      if (credentials[credentialIndex]?.start < finding.end) continue
      matches.push(finding)
    }
  }
  if (options.maskHomePaths) {
    collect(/(["'])((?:[A-Za-z]:[\\/]Users[\\/]|\/(?:home|Users)\/|~\/)[^"'\r\n]+)\1/g, 'home-path', 2)
    collect(/(?:\b[A-Za-z]:[\\/]Users[\\/][^\s<>"'`]+|\/(?:home|Users)\/[^\s<>"'`]+|~\/[^\s<>"'`]+)/g, 'home-path')
  }
  matches.sort((a, b) => a.start - b.start || b.end - a.end)
  const merged: PrivacyFinding[] = []
  for (const finding of matches) {
    const previous = merged.at(-1)
    if (previous && finding.start < previous.end) previous.end = Math.max(previous.end, finding.end)
    else merged.push({ ...finding })
  }
  return merged
}

/** Scan before bounding, so truncation can never reveal a sensitive suffix. */
export function maskText(text: string, options: PrivacyOptions, maxLength = Infinity): { text: string; findings: PrivacyFinding[] } {
  const findings = scanText(text, options)
  const removedLength = findings.reduce((total, finding) => total + finding.end - finding.start, 0)
  // Compact complete markers preserve safe trailing text in fields at their import limit.
  const placeholder = ['[REDACTED]', '[MASK]', '[X]'].find(marker => text.length - removedLength + findings.length * marker.length <= maxLength) ?? '[X]'
  const chunks: string[] = []
  let cursor = 0
  let length = 0
  for (const finding of findings) {
    const prefix = text.slice(cursor, finding.start)
    const available = maxLength - length
    if (prefix.length > available) { chunks.push(prefix.slice(0, available)); return { text: chunks.join(''), findings } }
    chunks.push(prefix)
    length += prefix.length
    if (length + placeholder.length > maxLength) return { text: chunks.join(''), findings }
    chunks.push(placeholder)
    length += placeholder.length
    cursor = finding.end
  }
  chunks.push(text.slice(cursor, cursor + Math.max(0, maxLength - length)))
  return { text: chunks.join(''), findings }
}

/** UI may scan every editable field, independently of export selection. No values are returned. */
export function scanWorkspace(workspace: Workspace, options: PrivacyOptions): WorkspacePrivacyFinding[] {
  const result: WorkspacePrivacyFinding[] = []
  const collect = (record: object, location: { noteId?: string; sourceId?: string }) => {
    for (const [field, value] of Object.entries(record)) if (typeof value === 'string') {
      result.push(...scanText(value, options).map(finding => ({ ...finding, field, ...location })))
    }
  }
  collect({ id: workspace.id, title: workspace.title, task: workspace.task, updatedAt: workspace.updatedAt }, {})
  for (const source of workspace.sources) collect(source, { sourceId: source.id })
  for (const note of workspace.notes) collect(note, { noteId: note.id, sourceId: note.sourceId })
  return result
}
