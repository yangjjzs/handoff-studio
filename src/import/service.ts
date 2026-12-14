import { MAX_FILE_BYTES } from '../core/limits'
import type { ImportResult } from '../core/types'
import { parseDocument } from './index'
import { ImportError } from './shared'

export interface ImportWorkerRequest { id: string; name: string; importedAt: string; buffer: ArrayBuffer }
export type ImportWorkerReply = { id: string; ok: true; result: ImportResult } | { id: string; ok: false; error: { file: string; code: string; message: string } }

/** Runs inside a module worker. This function is independently testable without one. */
export async function processImportRequest(request: ImportWorkerRequest): Promise<ImportWorkerReply> {
  try {
    const bytes = request.buffer.byteLength
    if (bytes > MAX_FILE_BYTES) throw new ImportError(request.name, 'file-too-large', 'Files must be at most 16 MiB. Split larger files before importing.')
    let text: string
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(request.buffer) }
    catch { throw new ImportError(request.name, 'invalid-utf8', 'This file is not valid UTF-8. Save or export it as UTF-8 before importing.') }
    const digest = await crypto.subtle.digest('SHA-256', request.buffer)
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    return { id: request.id, ok: true, result: parseDocument({ name: request.name, text, bytes, sha256, importedAt: request.importedAt }) }
  } catch (error) {
    return { id: request.id, ok: false, error: error instanceof ImportError
      ? { file: error.file, code: error.code, message: error.message }
      : { file: request.name, code: 'import-failed', message: 'Local processing failed. Try a smaller supported UTF-8 file in a browser with Web Crypto support.' } }
  }
}
