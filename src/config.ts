/**
 * Runtime configuration. With no VITE_FHIR_BASE_URL the app serves its own synthetic ward
 * through a mock service worker. Set it to a FHIR R4 server (e.g. https://hapi.fhir.org/baseR4)
 * to read real FHIR data instead; WARD_ID must then name a Location on that server.
 */
const externalBase = import.meta.env.VITE_FHIR_BASE_URL as string | undefined

export const config = {
  useMockServer: !externalBase,
  fhirBaseUrl:
    externalBase ?? new URL(`${import.meta.env.BASE_URL}fhir`, window.location.origin).href,
  wardId: (import.meta.env.VITE_WARD_ID as string | undefined) ?? 'ward-7a',
  draftApiUrl: import.meta.env.VITE_DRAFT_API_URL as string | undefined,
}
