import { MAX_BATCH_BYTES, MAX_FILE_BYTES, MAX_FILES } from '../core/limits'
import type { ImportResult } from '../core/types'
import type { ImportWorkerReply, ImportWorkerRequest } from './service'
import { ImportError } from './shared'

export function validateBatch(files: readonly File[]): void {
  if (files.length > MAX_FILES) throw new ImportError('', 'too-many-files', 'A batch may contain at most 100 files.')
  let bytes = 0
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0 || file.size > MAX_FILE_BYTES) throw new ImportError(file.name, 'file-too-large', 'Files must be at most 16 MiB. Split larger files before importing.')
    bytes += file.size
  }
  if (bytes > MAX_BATCH_BYTES) throw new ImportError('', 'batch-too-large', 'A batch must be at most 32 MiB. Import fewer files at a time.')
}
let requestSequence = 0

/** Reads only the explicitly supplied file and transfers its bytes to a local worker. */
export async function readLocalFile(file: File): Promise<ImportResult> {
  validateBatch([file])
  let buffer: ArrayBuffer
  try { buffer = await file.arrayBuffer() }
  catch { throw new ImportError(file.name, 'file-read-failed', 'This local file could not be read. Choose it again or export a fresh copy.') }
  if (buffer.byteLength !== file.size) throw new ImportError(file.name, 'file-size-mismatch', 'The file size changed while reading. Choose the file again.')
  let worker: Worker
  try { worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) }
  catch { throw new ImportError(file.name, 'worker-unavailable', 'Local import requires module worker support. Use a current browser and try again.') }
  const id = `import-${++requestSequence}`
  return new Promise<ImportResult>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout)
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
      worker.terminate()
    }
    const fail = (code: string, message: string) => {
      cleanup()
      reject(new ImportError(file.name, code, message))
    }
    const timeout = setTimeout(() => fail('worker-timeout', 'Local import timed out. Split this file into smaller files and try again.'), 60_000)
    worker.onmessage = (event: MessageEvent<ImportWorkerReply>) => {
      const reply = event.data
      if (reply.id !== id) return
      cleanup()
      if (reply.ok) resolve(reply.result)
      else reject(new ImportError(reply.error.file, reply.error.code, reply.error.message))
    }
    worker.onerror = () => fail('worker-failed', 'The local import worker stopped unexpectedly. Try importing this file again.')
    worker.onmessageerror = () => fail('worker-failed', 'The local import worker returned an unreadable response. Try importing this file again.')
    const request: ImportWorkerRequest = { id, name: file.name, importedAt: new Date().toISOString(), buffer }
    try { worker.postMessage(request, [buffer]) }
    catch { fail('worker-failed', 'The file could not be passed to the local import worker. Try again.') }
  })
}
