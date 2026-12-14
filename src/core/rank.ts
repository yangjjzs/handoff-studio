import type { ContextNote } from './types'
function terms(text: string): Set<string> {
  const result = new Set<string>()
  for (const match of text.toLowerCase().matchAll(/[\p{L}\p{N}_]+/gu)) {
    result.add(match[0])
    // Han bigrams support Chinese phrases without a language model or dictionary.
    for (const han of match[0].matchAll(/\p{Script=Han}+/gu)) {
      const characters = [...han[0]]
      if (characters.length === 1) result.add(characters[0])
      for (let i = 1; i < characters.length; i++) result.add(characters[i - 1] + characters[i])
    }
  }
  return result
}

/** Distinct lexical matches, title weight 3 and body weight 1. Stable ties. */
export function rankNotes(notes: readonly ContextNote[], task: string): ContextNote[] {
  const query = terms(task)
  const score = (text: string) => {
    let count = 0
    if (query.size) for (const term of terms(text)) if (query.has(term)) count++
    return count
  }
  return notes.map((note, index) => ({ note, index, score: score(note.title) * 3 + score(note.body) }))
    .sort((a, b) => Number(b.note.pinned) - Number(a.note.pinned) || b.score - a.score || a.index - b.index)
    .map(item => item.note)
}
