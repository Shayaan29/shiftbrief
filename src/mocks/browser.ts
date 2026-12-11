import { setupWorker } from 'msw/browser'
import { createHandlers } from './handlers'

export async function startMockServer(patientCount: number) {
  const worker = setupWorker(...createHandlers({ now: new Date(), patientCount, latencyMs: 250 }))
  await worker.start({
    quiet: true,
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
