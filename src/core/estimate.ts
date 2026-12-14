/** Integer quarter-token units, additive across complete document fragments. */
export function characterWeight(text: string): number {
  let weight = 0
  for (const character of text) weight += character.codePointAt(0)! <= 0x7f ? 1 : 4
  return weight
}

/** ceil(ASCII code points / 4 + non-ASCII code points).
 * A provider-independent heuristic, without an accuracy guarantee or upper bound.
 * Emoji, combining marks and individual model tokenizers can differ substantially.
 */
export function estimateTokens(text: string): number { return Math.ceil(characterWeight(text) / 4) }
