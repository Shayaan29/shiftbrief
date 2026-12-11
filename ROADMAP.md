# ShiftBrief — Roadmap

> **Status (2026-12-11):** Phases 0–7 are complete. Live at https://shayaan29.github.io/shiftbrief/. Changes from the plan: oxlint replaces ESLint (ADR 0001), and the synthetic ward comes from a deterministic generator rather than Synthea, because Synthea needs a Java toolchain and output trimming (ADR 0002).

A shift-handover workspace for ward nurses and doctors, built on HL7 FHIR R4 with synthetic data.
Target: the Avelios "Working Student Software Engineering Frontend" role (Munich).

## Why this project

| Avelios says                                              | ShiftBrief shows it                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| "AI-native operating system for intelligent patient care" | A handover draft generated from patient data                                                                                               |
| "Explainable AI", "built-in guardrails"                   | Every sentence in the draft cites its source FHIR resource. A clinician must accept each section. Sentences without a source are rejected. |
| HL7 FHIR, LOINC, SNOMED CT                                | Typed FHIR R4 data layer: Patient, Encounter, Observation (LOINC vitals), MedicationRequest, Task                                          |
| Modules: Ward, Nursing, Medication                        | Ward handover list, vitals with an early-warning score, medications due                                                                    |
| "Usable on every device through the browser"              | Tablet-first layout, keyboard support, WCAG 2.2 AA                                                                                         |
| Mission-critical, ISO 13485                               | Clinical scores tested against reference tables, audit log, E2E tests in CI                                                                |
| German hospitals                                          | German and English interface from day one                                                                                                  |

### What Avelios announced since this plan (checked 2026-12-11)

| News                                                                                                                                   | What it means for ShiftBrief                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Partnership with Schwarz Digits (28 Oct 2026): the HIS runs on STACKIT, a sovereign EU cloud. Avelios cites BSI C5 Type 2 attestation. | The draft proxy talks to any OpenAI-compatible endpoint, so the model can run in the EU instead of a US API (ADR 0006).                          |
| NVIDIA plans an investment (19 Oct 2026). Voice AI now uses NVIDIA Nemotron (21 Oct 2026).                                             | Same proxy change: a self-hosted Nemotron or other open model is a config switch. Voice dictation (stretch) mirrors their Voice AI.              |
| SAP becomes a strategic investor and "Endorsed App" (Nov 2026). Fresenius invests (2026).                                              | Background for the interview: the HIS is meant to replace hospitals' current SAP-based systems.                                                  |
| Patient-file chatbot answers "with traceable sources". "Final sign-off stays with the care team."                                      | The same principle as the citation guard and the two-nurse sign-off in ShiftBrief.                                                               |
| Ward module lists "Seamless Handover". Clinical App Store connects partners "over FHIR and HL7".                                       | ShiftBrief adds a deterioration-aware (NEWS2) handover, not a replacement. A SMART on FHIR launch (stretch) is how an App Store app would start. |
| About 280 employees, 16 customers, 6 university hospitals, 70+ hospitals on the platform.                                              | Scale to mention in a cover letter.                                                                                                              |

Sources: avelios.com (about, platform/patient-treatment, platform/digital-infrastructure, blog posts on
NVIDIA and Schwarz Digits).

CareBoard (the existing project) covers the ward overview and task checklist. ShiftBrief goes deeper on one workflow and adds three things CareBoard lacks: real interoperability (FHIR), a clinical algorithm (NEWS2), and guarded AI.

## Hard rules for Claude

- **Synthetic data only.** Use Synthea-generated FHIR bundles. Never use real patient data.
- **No secrets in the client.** Only a server-side proxy calls the LLM. The app works fully with the LLM turned off.
- **The README says this is not a medical device** and is not for clinical use.
- TypeScript `strict`. No `any` in domain code. Parse every FHIR resource with Zod at the boundary.
- Show status with text and an icon as well as colour (carry over CareBoard's accessibility rule).
- Every phase ends with green CI and one commit per logical change. Record decisions in `docs/adr/NNNN-title.md`.
- Keep scope. Stretch items wait until Phase 7 ships.

## Stack

React 19 + TypeScript + Vite · TanStack Router + TanStack Query · Zod · react-hook-form · Tailwind + Radix primitives · visx or Recharts (vitals chart) · i18next (de/en) · MSW serving a Synthea bundle (default) with a switch to the public HAPI FHIR R4 server · Vitest + Testing Library · Playwright + @axe-core/playwright · Storybook · GitHub Actions · Vercel or Cloudflare Pages.

## Phases

Rough effort assumes part-time work of about 10–15 hours a week, so about 4–5 weeks in total.

### Phase 0 — Scaffold and CI (1–2 days)

- Vite React TS app, ESLint, Prettier, strict tsconfig, path aliases.
- CI: install, lint, typecheck, unit tests, build. Deploy previews on each PR.
- README skeleton, LICENSE (MIT), and an ADR on the stack choice.
- **Done when:** a deployed "Hello" page goes live and CI blocks a failing test.

### Phase 1 — FHIR data layer (3–4 days)

- Generate about 20 Synthea patients. Trim them to one ward (Encounter + Location) and store the bundle in `fixtures/`.
- Zod schemas for Patient, Encounter, Location, Observation (vital-sign LOINC codes), MedicationRequest, Task.
- A `FhirClient` interface with two adapters: MSW (default) and HAPI (env switch).
- Query hooks: `useWardPatients(wardId)`, `usePatientVitals(id)`, `useMedicationsDue(id)`, `useOpenTasks(id)`.
- Loading, empty, error and stale states in a shared component.
- **Done when:** parser tests cover valid, missing-field and wrong-unit cases, and the ward list renders from MSW.

### Phase 2 — NEWS2 engine (2 days)

- A pure function `news2(observationSet) → { total, perParameter, riskBand, missing }`.
- Support SpO2 Scale 1 and Scale 2, the "new confusion" consciousness rule, and the "any single parameter scores 3" rule.
- Table-driven tests built from the published NEWS2 chart, plus edge cases at every band boundary.
- **Done when:** 100% branch coverage on the module and the source table is cited in a code comment.

### Phase 3 — Ward list and patient view (4–5 days)

- Ward list sorted by NEWS2 risk, then bed. Search and filter by risk band. Each row shows the latest score and how old it is.
- Patient view: a vitals timeline chart with NEWS2 bands, a table alternative for screen readers, medications due in the next 4 hours, and open tasks.
- Virtualize the list. Seed a 500-patient stress fixture to prove it.
- **Done when:** the list stays smooth at 500 patients and axe reports no violations on both views.

### Phase 4 — Structured handover (I-PASS) (4–5 days)

- Form sections: Illness severity, Patient summary, Action list, Situation awareness, Synthesis by receiver.
- Validate with react-hook-form + Zod. Autosave drafts to IndexedDB and warn on unsaved changes.
- Sign-off flow: the giving nurse submits, the receiving nurse reads back and confirms. Both names and times go into an append-only audit log shown in the UI.
- **Done when:** Playwright covers the full give → receive → confirm path, including reload in the middle of a draft.

### Phase 5 — Guarded AI draft (4–5 days)

- **Step A, rule-based (always available):** build an I-PASS draft from the data with templates. Every sentence carries `sources: ResourceRef[]`.
- **Step B, optional LLM:** a serverless proxy (Cloudflare Worker or Vercel function) holds the API key. Send only the minimum fields. Ask for JSON that matches a Zod schema of `{ section, sentences: [{ text, sources }] }`.
- **Guardrails:**
  - Reject sentences with no sources or with unknown resource IDs.
  - Show numbers in the draft beside the source values and flag any that differ.
  - Mark every AI section "Draft — review required" until a clinician accepts or edits it.
  - Rate-limit the proxy.
- Clicking a citation highlights the source vital or medication in the patient view.
- **Done when:** unit tests prove that uncited and hallucinated-ID sentences are dropped, and the live demo works with the LLM off.

### Phase 6 — Quality pass (3–4 days)

- Complete the German/English translations, with dates and numbers in de-DE format. Add a language switch.
- Accessibility audit: focus order, skip link, ARIA live region for autosave and errors, and 44 px touch targets on tablet.
- Storybook for the design primitives (RiskBadge, VitalsChart, CitationChip, AuditEntry) with interaction tests.
- Lighthouse CI in GitHub Actions with budgets: performance ≥ 90, accessibility = 100.
- Playwright runs in CI on Chromium and WebKit (iPad viewport).
- **Done when:** all gates are green in CI.

### Phase 7 — Ship the story (2 days)

- README: a 20-second GIF, screenshots, an architecture diagram, how to run it, test commands, and the ADR list.
- A section called "What production would need": SMART on FHIR auth, role-based access, server-side audit, BSI C5 hosting, MDR classification for the scoring, and clinical validation.
- Pin the repo on GitHub. Add the live demo link to the CV.

### Stretch (only after Phase 7)

- A read-only SwiftUI companion that shows the ward list from the same FHIR server. The job post names Swift.
- Voice dictation into handover fields with the Web Speech API. This mirrors Avelios Voice AI.
- SMART on FHIR app launch against the SMART sandbox.

## Suggested CV bullets (fill in after it ships)

- Built a FHIR R4 shift-handover app in React and TypeScript, so nurses hand over patients with a structured I-PASS note instead of free text.
- Implemented the NEWS2 early-warning score with table-driven tests, so deteriorating patients rise to the top of the ward list.
- Added an AI handover draft where every sentence links to its source data and needs clinician sign-off, so the AI never states unsupported facts.
- Set up Playwright, axe and Lighthouse checks in GitHub Actions for a German/English, tablet-first interface.
