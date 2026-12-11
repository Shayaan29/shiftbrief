# ShiftBrief

**A shift-handover workspace for ward nurses, built on HL7 FHIR R4.** It ranks the ward by
NEWS2 early-warning score, shows each patient's vitals, medications due and open tasks, and
guides a structured I-PASS handover. Nurses can ask for a suggested draft in which every
sentence links to the data it came from.

**Live demo:** https://shayaan29.github.io/shiftbrief/ · **Storybook:** https://shayaan29.github.io/shiftbrief/storybook/

> **Not a medical device.** This is a portfolio project. It uses synthetic data only and is not
> for clinical use.

![Demo: ward list, NEWS2, guarded draft, citation highlight, German](docs/screenshots/demo.gif)

## What it does

|                                                                                                                                                                                                                                                                                            |                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **Ward list** sorted by NEWS2 risk, with search and risk filters kept in the URL. It is virtualised, so it stays smooth at 500 patients ([try it](https://shayaan29.github.io/shiftbrief/?patients=500)).                                                                                  | ![Ward list](docs/screenshots/ward-list.png)         |
| **Patient view:** NEWS2 breakdown per parameter, 48-hour vitals charts with the normal range shaded (or the SpO2 scale 2 target), a table alternative, medications due in the next 4 hours, and open tasks.                                                                                | ![Tablet view](docs/screenshots/ipad-patient.png)    |
| **I-PASS handover:** severity, summary, action list, situation awareness, and synthesis by the receiver. Drafts autosave to IndexedDB, so a reload loses nothing. Submit and confirm need two different nurses and a read-back. Every step goes into an append-only audit log.             | ![Draft](docs/screenshots/patient-draft.png)         |
| **Guarded draft:** a rule-based I-PASS draft built from the page data, with an optional LLM via a proxy. Every sentence must cite FHIR resources on the page or it is dropped. Numbers and times not found in the cited source are flagged. Clicking a citation jumps to the source value. | ![Citation](docs/screenshots/citation-highlight.png) |
| **German and English** throughout, with de-DE dates and numbers. A missing German string is a TypeScript error.                                                                                                                                                                            | ![German](docs/screenshots/ward-list-de.png)         |

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI[React views] --> Q[TanStack Query hooks]
    Q --> C[FhirClient<br/>FHIR search + paging]
    C --> Z[Zod parse at boundary<br/>LOINC + UCUM mapping]
    Z --> D[Domain: NEWS2, board, draft rules]
    D --> G[Citation guard]
    G --> UI
    UI --> IDB[(IndexedDB<br/>drafts + audit log)]
  end
  C -- "default" --> MSW[Mock service worker<br/>synthetic ward, FHIR R4]
  C -. "VITE_FHIR_BASE_URL" .-> HAPI[Any FHIR R4 server]
  UI -. "VITE_DRAFT_API_URL" .-> P[Draft proxy<br/>fetch worker] --> LLM[Anthropic or any<br/>OpenAI-compatible model]
```

- **FHIR R4:** Patient, Encounter, Location, Observation (LOINC vitals), MedicationRequest,
  Task and Flag. Standard searches: `_include`, chained `encounter.location`, `date=ge…`.
  Invalid resources and wrong units are rejected and counted, never guessed at.
- **NEWS2:** a pure function implementing the RCP 2017 chart, including SpO2 scale 2. Tests
  cover every band boundary, and CI enforces 100% coverage on it.
- **Guardrails:** the same `checkDraft` runs on rule-based and LLM drafts. A test runs it on
  every patient in both languages and requires zero dropped sentences and zero mismatches.
- **Privacy:** the LLM request carries no name or birth date. The API key stays in the worker.

Decisions and trade-offs are recorded in [docs/adr](docs/adr).

## Run it

Requires Node 22 or later.

```bash
npm install
npm run dev                       # http://localhost:5173, synthetic ward
npm run dev -- --open "/?patients=500"   # stress test

# Use a real FHIR R4 server instead of the mock
VITE_FHIR_BASE_URL=https://hapi.fhir.org/baseR4 VITE_WARD_ID=<Location id> npm run dev
```

Optional AI drafts: deploy [`proxy/worker.ts`](proxy/worker.ts) (instructions are in the file),
then build with `VITE_DRAFT_API_URL=<worker URL>`. The proxy uses Anthropic by default, or any
OpenAI-compatible model with `MODEL_PROVIDER=openai`, for example an open model hosted in the EU
([ADR 0006](docs/adr/0006-sovereign-llm-hosting.md)).

## Quality gates

Every push runs these in GitHub Actions. Pages deploys only when all of them pass.

| Gate                                                                                                            | Command                                                     |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Prettier, oxlint (React hooks, jsx-a11y, no warnings), TypeScript strict                                        | `npm run format:check && npm run lint && npm run typecheck` |
| 165+ Vitest tests: FHIR parsing, NEWS2 tables, guard, draft rules, forms, integration, Storybook play functions | `npm run test:coverage`                                     |
| Playwright on Chromium and iPad WebKit, with axe (WCAG 2.2 AA) on every view                                    | `npm run build && npm run test:e2e`                         |
| Lighthouse budgets: performance ≥ 0.9, accessibility = 100, best practices ≥ 0.9                                | `npm run build && npm run lighthouse`                       |

## Stack

React 19 · TypeScript 7 (strict) · Vite 8 · TanStack Router, Query and Virtual · Zod ·
react-hook-form · Tailwind CSS 4 · Recharts · i18next · MSW · Vitest + Testing Library ·
Playwright + axe · Storybook 11 · Lighthouse CI · GitHub Actions + Pages.

## What production would need

- **Identity and access:** SMART on FHIR launch and OAuth 2.0, role-based access, and real user
  identities instead of typed names.
- **Server-side records:** handovers as FHIR `Composition`, the audit log as `AuditEvent`, and
  conflict handling when two nurses edit at once.
- **Regulation:** NEWS2 scoring and draft suggestions likely make this a medical device (MDR
  class IIa). That means a quality system (ISO 13485), risk management (ISO 14971) and clinical
  validation.
- **Hosting and security:** BSI C5 or ISO 27001 hosting, a data-processing agreement for any LLM
  provider, and pseudonymisation at the proxy.
- **Terminology:** map local codes (ACVPU, scale 2 flag) through the hospital's terminology
  server. Handle paging and partial outages on large wards.

## Roadmap

See [ROADMAP.md](ROADMAP.md). Phases 0–7 are done. Stretch ideas: a SwiftUI companion,
voice dictation, and a SMART on FHIR sandbox launch.

## License

MIT
