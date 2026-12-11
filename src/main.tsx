import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import { App } from '@/app/App'
import { config } from '@/config'
import { createFhirClient } from '@/fhir/client'
import { initI18n } from '@/i18n'

async function start() {
  initI18n()
  if (config.mockServer) {
    const { startMockServer } = await import('@/mocks/browser')
    // ?patients=500 seeds a larger ward to show the virtualised list.
    const requested = Number(new URLSearchParams(window.location.search).get('patients'))
    const count = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 1000) : 20
    await startMockServer(count)
  }

  const rootElement = document.getElementById('root')
  if (!rootElement) throw new Error('Root element #root not found in index.html')

  createRoot(rootElement).render(
    <StrictMode>
      <App fhirClient={createFhirClient(config.fhirBaseUrl)} />
    </StrictMode>,
  )
}

void start()
