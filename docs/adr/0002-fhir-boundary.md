# 0002 — Parse FHIR at the boundary, mock the server, not the client

- Status: accepted
- Date: 2026-12-11

## Context

Real FHIR servers return incomplete, oddly coded and sometimes invalid resources. A ward view must
not go blank because one Observation is broken, and it must never guess at units.

## Decision

- Every resource is parsed with a Zod schema in `src/fhir/bundle.ts`. Invalid resources are
  dropped and counted, and the count is shown to the user. They do not fail the whole request.
- Vital signs are mapped by LOINC code and UCUM unit. Unexpected units are rejected and reported.
  The only conversion is °F to °C.
- The app talks to a `FhirClient` interface using standard FHIR search: `_include`, chained
  `encounter.location`, `date=ge…`. The demo answers these from a mock service worker (MSW) that
  serves a deterministic synthetic ward. Setting `VITE_FHIR_BASE_URL` points the same code at a
  real R4 server.
- The mock runs at the network level, so unit tests, the dev server and the deployed demo all
  run the real fetch, parse and map code.

## Consequences

- No backend to host. The demo works on GitHub Pages.
- The mock implements only the search parameters the app sends. A real server may page results,
  so the client follows `next` links (up to 20 pages).
