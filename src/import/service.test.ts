import { webcrypto } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_BATCH_BYTES, MAX_FILE_BYTES, MAX_FILES } from '../core/limits'
import { readLocalFile, validateBatch } from './client'
import { processImportRequest } from './service'
import type { ImportWorkerReply, ImportWorkerRequest } from './service'

const request = (bytes: Uint8Array, name = 'note.txt'): ImportWorkerRequest => ({ id: 'request-1', name, importedAt: '2026-12-14T00:00:00Z', buffer: bytes.slice().buffer })
const localFile = (name: string, text: string): File => {
  const bytes = new TextEncoder().encode(text)
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer } as File
}
const sizeFile = (size: number) => ({ name: 'fictional.txt', size }) as File

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('local import byte boundary', () => {
  it('hashes original bytes including the UTF-8 BOM before decoding', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const result = await processImportRequest(request(new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x62, 0x63])))
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Import failed')
    expect(result.result.notes[0].body).toBe('abc')
    // SHA-256 checked independently with Python hashlib.sha256(bytes.fromhex('efbbbf616263')).
    expect(result.result.sources[0].sha256).toBe('1c28dc3f1f804a1ad9c9b4b4cf5e2658d16ad4ed08e3020d04a8d2865018947c')
    expect(result.result.sources[0].bytes).toBe(6)
  })
  it('rejects malformed UTF-8 instead of replacing bytes', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const result = await processImportRequest(request(new Uint8Array([0xc3, 0x28])))
    expect(result).toMatchObject({ id: 'request-1', ok: false, error: { code: 'invalid-utf8', file: 'note.txt' } })
  })
  it('returns typed parser failures without throwing across the worker boundary', async () => {
    vi.stubGlobal('crypto', webcrypto)
    expect(await processImportRequest(request(new TextEncoder().encode('{}'), 'unknown.json'))).toMatchObject({ ok: false, error: { code: 'unsupported-schema' } })
  })
  it('checks actual buffer length before decoding', async () => {
    expect(await processImportRequest(request(new Uint8Array(MAX_FILE_BYTES + 1)))).toMatchObject({ ok: false, error: { code: 'file-too-large' } })
  })
})

describe('batch limits', () => {
  it('accepts exact file and batch boundaries', () => {
    expect(() => validateBatch([sizeFile(MAX_FILE_BYTES), sizeFile(MAX_FILE_BYTES)])).not.toThrow()
  })
  it('rejects oversized individual files', () => {
    expect(() => validateBatch([sizeFile(MAX_FILE_BYTES + 1)])).toThrow(/16 MiB/)
  })
  it('rejects excessive cumulative bytes', () => {
    expect(() => validateBatch([sizeFile(MAX_FILE_BYTES), sizeFile(MAX_FILE_BYTES), sizeFile(MAX_BATCH_BYTES - 2 * MAX_FILE_BYTES + 1)])).toThrow(/32 MiB/)
  })
  it('rejects excessive file count', () => {
    expect(() => validateBatch(Array.from({ length: MAX_FILES + 1 }, () => sizeFile(0)))).toThrow(/100/)
  })
})

/** A transport double is required because jsdom does not implement module Workers.
 * Parsing, UTF-8 validation, and SHA-256 remain real in the worker-boundary tests. */
class LocalWorker {
  static latest: LocalWorker
  onmessage: ((event: MessageEvent<ImportWorkerReply>) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  onmessageerror: ((event: Event) => void) | null = null
  terminated = false
  request?: ImportWorkerRequest
  constructor() { LocalWorker.latest = this }
  postMessage(request: ImportWorkerRequest) { this.request = request }
  terminate() { this.terminated = true }
  reply(value: ImportWorkerReply) { this.onmessage?.({ data: value } as MessageEvent<ImportWorkerReply>) }
}
const start = async () => {
  vi.stubGlobal('Worker', LocalWorker)
  const pending = readLocalFile(localFile('note.txt', 'Fictional text'))
  await Promise.resolve()
  await Promise.resolve()
  return { pending, worker: LocalWorker.latest }
}

describe('module worker request lifecycle', () => {
  it('resolves matching replies and terminates the worker', async () => {
    const { pending, worker } = await start()
    const result = { sources: [], notes: [], warnings: [{ file: 'note.txt', code: 'empty-document', message: 'Empty' }] }
    worker.reply({ id: worker.request!.id, ok: true, result })
    expect(await pending).toEqual(result)
    expect(worker.terminated).toBe(true)
  })
  it('preserves typed parser failures and terminates the worker', async () => {
    const { pending, worker } = await start()
    worker.reply({ id: worker.request!.id, ok: false, error: { file: 'note.txt', code: 'invalid-json', message: 'Invalid JSON' } })
    await expect(pending).rejects.toMatchObject({ name: 'ImportError', code: 'invalid-json' })
    expect(worker.terminated).toBe(true)
  })
  it('rejects transport errors and cleans up', async () => {
    const { pending, worker } = await start()
    worker.onerror?.(new Event('error'))
    await expect(pending).rejects.toMatchObject({ code: 'worker-failed' })
    expect(worker.terminated).toBe(true)
  })
  it('rejects unresponsive workers and cleans up after 60 seconds', async () => {
    vi.useFakeTimers()
    const { pending, worker } = await start()
    const rejection = expect(pending).rejects.toMatchObject({ code: 'worker-timeout' })
    void rejection.catch(() => undefined)
    await vi.advanceTimersByTimeAsync(60_000)
    await rejection
    expect(worker.terminated).toBe(true)
  })
  it('rejects an unreadable file with a useful typed failure', async () => {
    await expect(readLocalFile({ name: 'broken.txt', size: 10, arrayBuffer: async () => { throw new Error('disk failure') } } as unknown as File)).rejects.toMatchObject({ code: 'file-read-failed' })
  })
})


describe('additional worker failure boundaries', () => {
  it('ignores replies for other requests until the matching reply arrives', async () => {
    const { pending, worker } = await start()
    worker.reply({ id: 'other-request', ok: false, error: { file: 'other.txt', code: 'bad', message: 'Wrong reply' } })
    expect(worker.terminated).toBe(false)
    worker.reply({ id: worker.request!.id, ok: true, result: { sources: [], notes: [], warnings: [] } })
    expect((await pending).warnings).toEqual([])
    expect(worker.terminated).toBe(true)
  })
  it('rejects structured-clone response errors and cleans up', async () => {
    const { pending, worker } = await start()
    worker.onmessageerror?.(new Event('messageerror'))
    await expect(pending).rejects.toMatchObject({ code: 'worker-failed' })
    expect(worker.terminated).toBe(true)
  })
  it('rejects a file whose read buffer differs from the reported size', async () => {
    await expect(readLocalFile({ name: 'changed.txt', size: 10, arrayBuffer: async () => new ArrayBuffer(1) } as File)).rejects.toMatchObject({ code: 'file-size-mismatch' })
  })
})
