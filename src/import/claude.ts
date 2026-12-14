import type { ImportInput, ImportResult } from '../core/types'
import { ImportBuilder, label, record, textBlocks } from './shared'

export function parseClaude(input: ImportInput, conversations: Record<string, unknown>[]): ImportResult {
  const builder = new ImportBuilder(input, 'claude')
  conversations.forEach((conversation, index) => {
    for (const [position, message] of (conversation.chat_messages as unknown[]).entries()) {
      if (!record(message)) continue
      const role = message.sender === 'human' || message.sender === 'user' ? 'user' : message.sender === 'assistant' ? 'assistant' : undefined
      if (!role) continue
      const body = Array.isArray(message.content) && message.content.length ? textBlocks(message.content, ['text']) : typeof message.text === 'string' ? message.text : ''
      builder.add(body, `${label(conversation.name, `Conversation ${index + 1}`)} · ${role}`, `conversation ${index + 1} / message ${label(message.uuid ?? message.id, String(position + 1))}`, role)
    }
  })
  return builder.finish()
}
