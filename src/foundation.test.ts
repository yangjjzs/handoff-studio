import { describe, expect, it } from 'vitest'
import {
  MAX_BATCH_BYTES,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_NOTES,
  MAX_NOTE_CHARS,
  MAX_TITLE_CHARS,
} from './core/limits'
import { EXAMPLE_FILES } from './data/examples'

describe('project foundation', () => {
  it('defines the reviewed import and note limits', () => {
    expect(MAX_FILE_BYTES).toBe(16 * 1024 * 1024)
    expect(MAX_BATCH_BYTES).toBe(32 * 1024 * 1024)
    expect(MAX_FILES).toBe(100)
    expect(MAX_NOTES).toBe(5000)
    expect(MAX_TITLE_CHARS).toBe(240)
    expect(MAX_NOTE_CHARS).toBe(200_000)
  })

  it('provides at least three named fictional UTF-8 example files', () => {
    expect(EXAMPLE_FILES.length).toBeGreaterThanOrEqual(3)
    expect(new Set(EXAMPLE_FILES.map(file => file.name)).size).toBe(EXAMPLE_FILES.length)
    for (const file of EXAMPLE_FILES) {
      expect(file.name.trim().length).toBeGreaterThan(0)
      expect(file.text.trim().length).toBeGreaterThan(0)
      expect(file.text).toMatch(/fictional/i)
      expect(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(file.text))).toBe(file.text)
    }
  })

  it('includes Markdown and a Claude conversation with explicit source roles', () => {
    expect(EXAMPLE_FILES.some(file => file.name.endsWith('.md') && /^# /m.test(file.text))).toBe(true)
    const claudeFile = EXAMPLE_FILES.find(file => file.name.endsWith('.json'))
    expect(claudeFile).toBeDefined()
    const conversation = JSON.parse(claudeFile!.text) as {
      chat_messages: { uuid: string; sender: string; text: string }[]
    }
    expect(conversation.chat_messages.map(message => message.sender)).toEqual(['human', 'assistant'])
    expect(conversation.chat_messages.every(message => message.uuid && message.text)).toBe(true)
    expect(conversation.chat_messages.map(message => message.text).join('\n')).toMatch(/api_key\s*=\s*"FICTIONAL_[A-Z0-9_]+"/)
  })
})
