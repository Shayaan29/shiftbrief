# 0004 — Guarded handover drafts

- Status: accepted
- Date: 2026-12-11

## Context

AI drafting can save nurses time at handover, but an unsupported or invented statement in a
handover is a patient-safety risk.

## Decision

- **Rule-based first.** `src/features/draft/rules.ts` builds an I-PASS draft from the page data
  with templates in German and English. It needs no network or key, so the demo always works.
- **Optional LLM.** A Cloudflare Worker (`proxy/worker.ts`) holds the API key. (Amended by
  [0006](0006-sovereign-llm-hosting.md): the proxy can now use any OpenAI-compatible model,
  including EU-hosted ones.) The browser sends
  no name or birth date. It sends only age, sex, reason for admission and facts, each with its
  FHIR id.
- **One guard for both.** `checkDraft` (`src/features/draft/guard.ts`):
  - drops any sentence with no source, or with a source id that is not on the page;
  - flags every number or time in a sentence that is not in one of its cited sources, with
    decimal commas and times handled, and digits inside names such as NEWS2 ignored;
  - is run in tests against every patient of the synthetic ward, in both languages, and must
    report zero drops and zero mismatches for the rule-based draft.
- **The nurse decides.** Drafts are labelled "Draft — review required". Nothing enters the
  handover until a section is accepted, and each acceptance is written to the audit log.
  Clicking a citation scrolls to and highlights the source value.

## Consequences

- The guard checks traceability, not clinical truth. A sentence can cite real values and still
  draw a wrong conclusion. That is why acceptance stays a human step.
- The LLM response is validated with Zod. A malformed answer falls back to the rule-based draft
  with a visible notice.
