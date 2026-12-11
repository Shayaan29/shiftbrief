# 0006 — Any OpenAI-compatible model behind the draft proxy

- Status: accepted
- Date: 2026-12-11
- Amends: [0004](0004-guarded-ai-draft.md)

## Context

The draft proxy called one US API. German hospitals expect patient data to stay under EU
jurisdiction: hosting attested to BSI C5, a data-processing agreement, and no third-country access
under laws such as the US CLOUD Act. Hospital IT vendors now offer sovereign EU clouds and run open
models on their own GPUs, and many model servers (vLLM, NVIDIA NIM, EU model-serving offers)
expose the same OpenAI-compatible `/chat/completions` API.

The request already carries no name or birth date (ADR 0004). It still carries age, sex, reason
for admission and clinical facts, which are health data under GDPR Art. 9.

## Decision

- `proxy/providers.ts` turns one system prompt and request into an upstream call for either
  provider:
  - `anthropic` (default), so existing deployments keep working;
  - `openai`, for any OpenAI-compatible server, set by `MODEL_PROVIDER=openai`, `MODEL_API_URL`
    (base URL) and `MODEL`. `MODEL_API_KEY` is optional, for servers inside a private network.
- `MODEL_API_URL` must use https. Patient facts never travel in clear text, even to a self-hosted
  model.
- `temperature: 0` for OpenAI-compatible models. Open models vary more between runs, and a
  handover draft should not.
- The worker is a plain web `fetch` handler, so the same file runs on Cloudflare or on an EU-hosted
  runtime (Deno, Bun, workerd).
- A missing or invalid setting returns `500 Proxy misconfigured`. The reason goes only to the
  worker log, and no model is called. A failed or non-JSON model reply returns 502, and the app
  falls back to the rule-based draft.
- Nothing changes in the browser. Every reply still goes through Zod and `checkDraft`, whichever
  model wrote it.
- `proxy/` is now type-checked (`tsconfig.proxy.json`, same strict settings as the app) and tested
  (`proxy/*.test.ts`). Before this it had neither.

## Consequences

- Choosing a model and where it runs is now a deployment decision, not a code change.
- Smaller open models break the JSON format or cite ids more often. The guard drops those
  sentences, so the risk is a shorter draft, not a wrong one. Check a model against the synthetic
  ward before using it.
- Only one response shape per provider is supported. A server with a different API needs a new
  provider in `providers.ts`.
- Hosting in the EU does not make a deployment compliant on its own. Production would still need
  a data-processing agreement, pseudonymisation at the proxy and an assessment of the scoring as a
  medical device (see the README).
