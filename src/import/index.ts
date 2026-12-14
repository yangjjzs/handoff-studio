import type { ImportInput, ImportResult } from '../core/types'
import { parseChatgpt } from './chatgpt'
import { parseClaude } from './claude'
import { parseCodex } from './codex'
import { parsePortable } from './portable'
import { decodeJson, ImportError, record, validateInput } from './shared'
import { parseText } from './text'

export { ImportError } from './shared'

/** Pure, deterministic parsing. ImportInput.sha256 is verified at the file boundary. */
export function parseDocument(input: ImportInput): ImportResult {
  validateInput(input)
  const extension = input.name.toLowerCase().split('.').pop()
  if (extension === 'md' || extension === 'markdown') return parseText(input, true)
  if (extension === 'txt' || extension === 'text') return parseText(input, false)
  if (extension === 'jsonl' || extension === 'ndjson') return parseCodex(input)
  if (extension !== 'json') throw new ImportError(input.name, 'unsupported-format', 'Unsupported file type. Choose UTF-8 Markdown, text, conversation JSON, Codex JSONL, or portable handoff JSON.')
  if (!input.text.trim()) return { sources: [], notes: [], warnings: [{ file: input.name, code: 'empty-document', message: 'This JSON document is empty.' }] }
  const value = decodeJson(input.text.replace(/^\uFEFF/, ''), input.name)
  if (record(value) && 'schemaVersion' in value) return parsePortable(input, value)
  const conversations = Array.isArray(value) ? value : [value]
  if (conversations.length && conversations.every(item => record(item) && record(item.mapping))) return parseChatgpt(input, conversations as Record<string, unknown>[])
  if (conversations.length && conversations.every(item => record(item) && Array.isArray(item.chat_messages))) return parseClaude(input, conversations as Record<string, unknown>[])
  throw new ImportError(input.name, 'unsupported-schema', 'Unsupported JSON schema. Expected a ChatGPT mapping, Claude chat_messages, or schemaVersion 1 portable handoff.')
}
