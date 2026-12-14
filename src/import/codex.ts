import type { ImportInput, ImportResult } from '../core/types'
import { assertSafeJson, ImportBuilder, ImportError, record, textBlocks } from './shared'

export function parseCodex(input: ImportInput): ImportResult {
  const builder = new ImportBuilder(input, 'codex')
  const records: { value: Record<string, unknown>; line: number }[] = []
  const lines = input.text.replace(/\r\n?/g, '\n').split('\n')
  if (lines.length > 100_000) throw new ImportError(input.name, 'too-many-lines', 'JSONL exceeds 100,000 lines. Split it before importing.')
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue
    let value: unknown
    try { value = JSON.parse(line) }
    catch {
      builder.warn('invalid-jsonl-line', `L${index + 1}: Invalid JSON line was skipped.`)
      continue
    }
    assertSafeJson(value, input.name)
    if (!record(value) || typeof value.type !== 'string' || !record(value.payload)) {
      builder.warn('invalid-jsonl-line', `L${index + 1}: Expected a Codex record with type and payload.`)
      continue
    }
    records.push({ value, line: index + 1 })
  }
  const responseRecords = records.some(({ value }) => value.type === 'response_item')
  for (const { value, line } of records) {
    const payload = value.payload as Record<string, unknown>
    const malformed = (detail: string) => builder.warn('invalid-jsonl-line', `L${line}: ${detail} The malformed message was skipped.`)
    if (value.type === 'event_msg') {
      const role = payload.type === 'user_message' ? 'user' : payload.type === 'agent_message' ? 'assistant' : undefined
      if (!role) continue
      if (typeof payload.message !== 'string') {
        malformed('Visible event messages require string message text.')
        continue
      }
      if (!responseRecords) builder.add(payload.message, `${role} message`, `L${line}`, role)
      continue
    }
    if (responseRecords && value.type === 'response_item' && payload.type === 'message') {
      const role = payload.role
      if (typeof role !== 'string') {
        malformed('Response messages require an explicit string role.')
        continue
      }
      if (role !== 'user' && role !== 'assistant') continue
      if (payload.channel && payload.channel !== 'final' && payload.channel !== 'commentary') continue
      if (payload.recipient && payload.recipient !== 'all') continue
      const textTypes = ['input_text', 'output_text', 'text']
      if (!Array.isArray(payload.content) || payload.content.some(block => !record(block) || typeof block.type !== 'string' || (textTypes.includes(block.type) && typeof block.text !== 'string'))) {
        malformed('Visible response messages require a content array with typed blocks and string text for text blocks.')
        continue
      }
      const body = textBlocks(payload.content, ['input_text', 'output_text', 'text'])
      if (role === 'user' && /^\s*<environment_context>[\s\S]*<\/environment_context>\s*$/.test(body)) continue
      builder.add(body, `${role} message`, `L${line}`, role)
    }
  }
  return builder.finish()
}
