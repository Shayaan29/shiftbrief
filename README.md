# ShiftBrief

A shift-handover workspace for ward nurses and doctors, built on HL7 FHIR R4 with synthetic patient data.

> **Not a medical device.** This is a portfolio project using synthetic data only. It is not for clinical use.

## Status

Phase 0: scaffold and CI. See [ROADMAP.md](ROADMAP.md) for the plan.

## Run it

Requires Node 22 or later (see `.nvmrc`).

```bash
npm install
npm run dev
```

## Checks

| Command                 | What it does                    |
| ----------------------- | ------------------------------- |
| `npm run lint`          | oxlint, warnings fail the run   |
| `npm run typecheck`     | TypeScript in strict mode       |
| `npm test`              | Vitest unit and component tests |
| `npm run test:coverage` | Tests with a coverage report    |
| `npm run format:check`  | Prettier                        |
| `npm run build`         | Production build into `dist/`   |

CI runs all of these on every push and pull request (`.github/workflows/ci.yml`). Each push to `main` that passes is deployed to GitHub Pages: https://shayaan29.github.io/shiftbrief/

## Decisions

Architecture decisions are recorded in [docs/adr](docs/adr).

## License

MIT
