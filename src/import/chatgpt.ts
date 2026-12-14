import type { ImportInput, ImportResult } from '../core/types'
import { ImportBuilder, label, record } from './shared'

export function parseChatgpt(input: ImportInput, conversations: Record<string, unknown>[]): ImportResult {
  const builder = new ImportBuilder(input, 'chatgpt')
  conversations.forEach((conversation, index) => {
    const mapping = conversation.mapping as Record<string, unknown>
    const invalidAncestors = new Set<string>()
    const pathFrom = (leaf: string): string[] | undefined => {
      const path: string[] = []
      const seen = new Set<string>()
      let cursor: unknown = leaf
      while (cursor !== null) {
        if (typeof cursor !== 'string' || invalidAncestors.has(cursor) || seen.has(cursor) || !Object.hasOwn(mapping, cursor) || !record(mapping[cursor])) {
          for (const key of seen) invalidAncestors.add(key)
          return
        }
        seen.add(cursor)
        path.push(cursor)
        cursor = (mapping[cursor] as Record<string, unknown>).parent
      }
      return path.reverse()
    }
    let path: string[] | undefined
    if (typeof conversation.current_node === 'string' && Object.hasOwn(mapping, conversation.current_node)) {
      path = pathFrom(conversation.current_node)
      if (!path) builder.warn('chatgpt-invalid-branch', `Conversation ${index + 1} has a cycle or dangling parent in its active branch. No partial branch was imported.`)
    } else {
      const parents = new Set(Object.values(mapping).flatMap(node => record(node) && typeof node.parent === 'string' ? [node.parent] : []))
      for (const key of Object.keys(mapping).sort()) {
        if (!parents.has(key)) {
          path = pathFrom(key)
          if (path) break
        }
      }
      builder.warn('chatgpt-active-fallback', `Conversation ${index + 1} has no usable current_node. Selected the lexically first leaf with a valid parent chain.`)
      if (!path) builder.warn('chatgpt-invalid-branch', `Conversation ${index + 1} has no valid branch.`)
    }
    for (const key of path ?? []) {
      const node = mapping[key] as Record<string, unknown>
      const message = node.message
      if (!record(message) || !record(message.author)) continue
      const role = message.author.role
      if (role !== 'user' && role !== 'assistant') continue
      const channel = message.channel ?? (record(message.metadata) ? message.metadata.channel : undefined)
      if (channel && channel !== 'final' && channel !== 'commentary') continue
      if (message.recipient && message.recipient !== 'all') continue
      if (record(message.metadata) && (message.metadata.is_visually_hidden_from_conversation === true || message.metadata.is_user_system_message === true)) continue
      const content = message.content
      if (!record(content) || (content.content_type !== undefined && content.content_type !== 'text' && content.content_type !== 'multimodal_text') || !Array.isArray(content.parts)) continue
      const body = content.parts.filter((part): part is string => typeof part === 'string').join('\n')
      builder.add(body, `${label(conversation.title, `Conversation ${index + 1}`)} · ${role}`, `conversation ${index + 1} / message ${key}`, role)
    }
  })
  return builder.finish()
}
