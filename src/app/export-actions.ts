export async function saveFresh<T>(revision: number, current: () => number, build: () => Promise<T>, save: (result: T) => void): Promise<boolean> {
  if (revision !== current()) return false
  const result = await build()
  if (revision !== current()) return false
  save(result)
  return true
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
