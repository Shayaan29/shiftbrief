import { parseBundle, type ParseIssue } from './bundle'
import type { KnownResource } from './schemas'

export type SearchParams = ReadonlyArray<readonly [string, string]>

export interface SearchResult {
  resources: KnownResource[]
  issues: ParseIssue[]
}

/** The one interface the app depends on. Adapters: mock server (MSW) or any FHIR R4 server. */
export interface FhirClient {
  readonly baseUrl: string
  search(resourceType: string, params: SearchParams, signal?: AbortSignal): Promise<SearchResult>
}

export class FhirHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'FhirHttpError'
    this.status = status
  }
}

const MAX_PAGES = 20

/** `fetchImpl` is looked up on each call, so test servers that patch fetch later still apply. */
export function createFhirClient(
  baseUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): FhirClient {
  const base = baseUrl.replace(/\/+$/, '')

  async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/fhir+json' },
      ...(signal ? { signal } : {}),
    })
    if (!response.ok) {
      throw new FhirHttpError(response.status, `FHIR request failed: ${response.status} ${url}`)
    }
    return response.json()
  }

  return {
    baseUrl: base,
    async search(resourceType, params, signal) {
      const query = new URLSearchParams(params.map(([k, v]) => [k, v]))
      let url: string | undefined = `${base}/${resourceType}?${query.toString()}`
      const resources: KnownResource[] = []
      const issues: ParseIssue[] = []
      const seen = new Set<string>()

      for (let page = 0; url && page < MAX_PAGES; page++) {
        const parsed = parseBundle(await getJson(url, signal))
        for (const r of parsed.resources) {
          const key = `${r.resourceType}/${r.id}`
          if (!seen.has(key)) {
            seen.add(key)
            resources.push(r)
          }
        }
        issues.push(...parsed.issues)
        url = parsed.nextUrl
      }

      if (issues.length > 0 && import.meta.env.DEV) {
        console.warn(`[fhir] ${issues.length} invalid resource(s) skipped`, issues)
      }
      return { resources, issues }
    },
  }
}
