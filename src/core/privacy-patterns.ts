import type { PrivacyFinding } from './privacy'

const letter = (code: number) => (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
const digit = (code: number) => code >= 48 && code <= 57
const word = (code: number) => letter(code) || digit(code) || code === 95
const schemeCharacter = (code: number) => letter(code) || digit(code) || code === 43 || code === 45 || code === 46
const domainCharacter = (code: number) => letter(code) || digit(code) || code === 45 || code === 46
const localCharacter = (text: string, index: number) => word(text.charCodeAt(index)) || ".!#$%&'*+/=?^`{|}~-".includes(text[index])

/** Delimiters partition the runs we inspect, avoiding restarts at every word boundary. */
export function credentialUrlFindings(text: string): PrivacyFinding[] {
  const findings: PrivacyFinding[] = []
  for (let delimiter = text.indexOf('://'); delimiter !== -1; delimiter = text.indexOf('://', delimiter + 3)) {
    let schemeStart = delimiter
    while (schemeStart > 0 && schemeCharacter(text.charCodeAt(schemeStart - 1))) schemeStart--
    let validScheme = false
    for (let index = schemeStart; index < delimiter; index++) {
      if (letter(text.charCodeAt(index)) && !word(text.charCodeAt(index - 1))) { validScheme = true; break }
    }
    if (!validScheme) continue
    const start = delimiter + 3
    let end = start
    let colon = -1
    while (end < text.length && text[end] !== '/' && text[end] !== '@' && !/\s/.test(text[end])) {
      if (text[end] === ':' && end > start && colon === -1) colon = end
      end++
    }
    if (text[end] === '@' && colon > start && colon < end - 1) findings.push({ start, end, kind: 'credential' })
  }
  return findings
}

/** Retain the previous ASCII email grammar, including permissive long local parts. */
export function emailFindings(text: string): PrivacyFinding[] {
  const findings: PrivacyFinding[] = []
  let previousEnd = 0
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    let start = at
    while (start > previousEnd && localCharacter(text, start - 1)) start--
    // Preserve both directions of the original word boundary, including punctuation
    // immediately after a previous global email match.
    while (start < at && word(text.charCodeAt(start)) === word(text.charCodeAt(start - 1))) start++
    if (start === at || (!letter(text.charCodeAt(at + 1)) && !digit(text.charCodeAt(at + 1)))) continue
    let domainEnd = at + 1
    while (domainEnd < text.length && domainCharacter(text.charCodeAt(domainEnd))) domainEnd++
    let end = -1
    for (let index = at + 2; index < domainEnd; index++) {
      if (text[index] !== '.' || (!letter(text.charCodeAt(index - 1)) && !digit(text.charCodeAt(index - 1)))) continue
      const tldStart = index + 1
      let tldEnd = tldStart
      while (tldEnd < domainEnd && letter(text.charCodeAt(tldEnd))) tldEnd++
      if (tldEnd - tldStart >= 2 && !word(text.charCodeAt(tldEnd))) end = tldEnd
      index = Math.max(index, tldEnd - 1)
    }
    if (end !== -1) {
      findings.push({ start, end, kind: 'email' })
      previousEnd = end
    }
  }
  return findings
}
