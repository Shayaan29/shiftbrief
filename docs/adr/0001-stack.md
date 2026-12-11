# 0001 — Frontend stack

- Status: accepted
- Date: 2026-12-11

## Context

ShiftBrief is a portfolio project for a frontend role on a hospital information system. It must show
typed, tested, accessible React code that a reviewer can run in one command.

## Decision

- **React 19 + TypeScript + Vite.** These are the tools named in the target job post, and they are the current standard toolchain.
- **TypeScript in strict mode**, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Clinical data is often incomplete, so the compiler should force us to handle missing values.
- **Path alias `@/` → `src/`**, so imports stay stable when files move.
- **oxlint instead of ESLint.** It is the default in the current Vite template and is much faster. It includes the rules we need: React hooks, jsx-a11y, TypeScript and Vitest. The roadmap's mention of ESLint is superseded by this choice.
- **Prettier** for formatting, checked in CI.
- **Tailwind CSS v4** via the Vite plugin.
- **Vitest + Testing Library + jsdom** for unit and component tests.
- **GitHub Actions**: format, lint, typecheck, tests with coverage, and build on every push and pull request.

## Consequences

- oxlint has fewer plugins than ESLint. If we need a rule it lacks, we will add ESLint for that rule only.
- Strict optional-property typing makes some third-party types awkward. Wrap them at the boundary instead of loosening the config.
