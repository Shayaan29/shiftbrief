# 0005 — Handover drafts and audit log in IndexedDB

- Status: accepted
- Date: 2026-12-11

## Decision

- Handover drafts are autosaved to IndexedDB about 0.7 s after the last change, so a reload or a
  crashed tablet loses nothing. Closing the tab with a pending save shows the browser's warning.
- The audit log is append-only. The storage module exposes no update or delete function, and
  entries are frozen. Tests check both.
- The giver and the receiver must be different people, and the receiver must confirm a read-back.

## Consequences

- Data stays on one device. In production, handovers would be stored as FHIR `Composition`
  resources and the log as `AuditEvent` resources on the server, with authenticated users instead
  of typed names.
