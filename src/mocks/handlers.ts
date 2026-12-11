import { delay, http, HttpResponse } from 'msw'
import { createWardFixture, type FixtureOptions } from './fixture'
import { FhirStore } from './store'

export interface MockOptions extends FixtureOptions {
  latencyMs?: number
}

export function createHandlers({ latencyMs = 0, ...fixture }: MockOptions) {
  const store = new FhirStore(createWardFixture(fixture))
  return [
    http.get('*/fhir/:type', async ({ request, params }) => {
      if (latencyMs > 0) await delay(latencyMs)
      const url = new URL(request.url)
      const bundle = store.search(String(params.type), url.searchParams)
      if (!bundle) {
        return HttpResponse.json(
          {
            resourceType: 'OperationOutcome',
            issue: [
              {
                severity: 'error',
                code: 'not-supported',
                diagnostics: `Unknown type ${String(params.type)}`,
              },
            ],
          },
          { status: 404 },
        )
      }
      return HttpResponse.json(bundle, { headers: { 'Content-Type': 'application/fhir+json' } })
    }),
  ]
}
