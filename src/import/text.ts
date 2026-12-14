import type { ImportInput, ImportResult } from '../core/types'
import { ImportBuilder } from './shared'

export function parseText(input: ImportInput, markdown: boolean): ImportResult {
  const builder = new ImportBuilder(input, markdown ? 'markdown' : 'text')
  const lines = input.text.replace(/\r\n?/g, '\n').split('\n')
  const fallback = input.name.replace(/\.[^.]+$/, '')
  let start = 0
  let title = fallback
  let fence: { char: string; length: number } | undefined
  const emit = (end: number) => builder.add(lines.slice(start, end).join('\n'), title, `L${start + 1}-L${end}`)
  if (markdown) {
    for (let i = 0; i < lines.length; i++) {
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i])
      if (fence) {
        if (marker && marker[1][0] === fence.char && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined
        continue
      }
      if (marker && !(marker[1][0] === '`' && marker[2].includes('`'))) {
        fence = { char: marker[1][0], length: marker[1].length }
        continue
      }
      const heading = /^ {0,3}#{1,6}(?:\s+(.+?)\s*#*\s*|\s*)$/.exec(lines[i])
      const setext = !heading && /^ {0,3}\S/.test(lines[i]) && !/^ {0,3}(?:[-=*_]{3,}|>|[-+*]\s|\d+[.)]\s)/.test(lines[i]) && /^ {0,3}(?:=+|-+)\s*$/.test(lines[i + 1] ?? '')
      if (heading || setext) {
        if (i > start) emit(i)
        start = i
        title = heading ? heading[1]?.trim() || fallback : lines[i].trim()
        if (setext) i++
      }
    }
  }
  emit(lines.length)
  return builder.finish()
}
