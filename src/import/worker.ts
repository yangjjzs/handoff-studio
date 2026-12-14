import { processImportRequest } from './service'
import type { ImportWorkerReply, ImportWorkerRequest } from './service'

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ImportWorkerRequest>) => void) | null
  postMessage: (reply: ImportWorkerReply) => void
}
scope.onmessage = event => {
  void processImportRequest(event.data).then(reply => scope.postMessage(reply))
}
