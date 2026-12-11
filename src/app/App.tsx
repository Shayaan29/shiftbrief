import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, type RouterHistory } from '@tanstack/react-router'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { FhirClient } from '@/fhir/client'
import { FhirClientProvider } from '@/fhir/context'
import { i18n } from '@/i18n'
import { createAppRouter } from './router'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 2, refetchOnWindowFocus: true },
    },
  })
}

export function App({
  fhirClient,
  history,
  queryClient,
}: {
  fhirClient: FhirClient
  history?: RouterHistory
  queryClient?: QueryClient
}) {
  const [qc] = useState(() => queryClient ?? createQueryClient())
  const [router] = useState(() => createAppRouter(history))
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <FhirClientProvider client={fhirClient}>
          <RouterProvider router={router} />
        </FhirClientProvider>
      </QueryClientProvider>
    </I18nextProvider>
  )
}
