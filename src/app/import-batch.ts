import type { ImportResult } from '../core/types'
import type { ImportEntry } from './state'
import { validateBatch } from '../import/client'
import { ImportError } from '../import/shared'

/** One queue per app bounds workers even while an obsolete session is finishing. */
export function createImportQueue(read: (file: File) => Promise<ImportResult>, limit = 3) {
  let active = 0
  const waiting: (() => void)[] = []
  async function schedule(file: File, isCurrent: () => boolean): Promise<ImportEntry> {
    if (active >= limit) await new Promise<void>(resolve => waiting.push(resolve))
    else active++
    try {
      if (!isCurrent()) return { file: file.name }
      return { file: file.name, result: await read(file) }
    } catch (error) {
      return { file: file.name, issue: { file: file.name, code: error instanceof ImportError ? error.code : 'import-failed', message: error instanceof ImportError ? error.message : 'Local import failed. Try a smaller supported UTF-8 file.' } }
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }
  return async (files: readonly File[], isCurrent = () => true): Promise<ImportEntry[]> => {
    const entries: ImportEntry[] = new Array(files.length)
    const eligible: { file: File; index: number }[] = []
    for (const [index, file] of files.entries()) {
      try {
        validateBatch([file])
        if (!/\.(?:md|markdown|txt|text|json|jsonl|ndjson)$/i.test(file.name)) throw new ImportError(file.name, 'unsupported-format', 'Choose UTF-8 Markdown, text, conversation JSON, Codex JSONL, or portable handoff JSON. ZIP, PDF and Office files are unsupported.')
        eligible.push({ file, index })
      } catch (error) {
        const issue = error as ImportError
        entries[index] = { file: file.name, issue: { file: file.name, code: issue.code, message: issue.message } }
      }
    }
    try { validateBatch(eligible.map(item => item.file)) }
    catch (error) {
      const issue = error as ImportError
      for (const { file, index } of eligible) entries[index] = { file: file.name, issue: { file: file.name, code: issue.code, message: issue.message } }
      return entries
    }
    await Promise.all(eligible.map(async ({ file, index }) => { entries[index] = await schedule(file, isCurrent) }))
    return entries
  }
}
