import { createStore, entries, get, set, update, type UseStore } from 'idb-keyval'
import type { AuditEntry, AuditType, HandoverRecord } from './model'

/**
 * Handovers live in IndexedDB on this device, so a draft survives a reload or a crashed tablet.
 * The audit log has no update or delete function on purpose: entries are only ever appended.
 * In production both would be written to the server (FHIR Composition + AuditEvent).
 */

let store: UseStore | undefined
function db(): UseStore {
  store ??= createStore('shiftbrief', 'handover')
  return store
}

const handoverKey = (patientId: string) => `handover:${patientId}`
const auditKey = (patientId: string) => `audit:${patientId}`

export async function loadHandover(patientId: string): Promise<HandoverRecord | undefined> {
  return get<HandoverRecord>(handoverKey(patientId), db())
}

export async function saveHandover(record: HandoverRecord): Promise<void> {
  await set(handoverKey(record.patientId), record, db())
}

export async function loadAllStatuses(): Promise<Record<string, HandoverRecord['status']>> {
  const all = await entries<string, HandoverRecord>(db())
  const result: Record<string, HandoverRecord['status']> = {}
  for (const [key, value] of all) {
    if (typeof key === 'string' && key.startsWith('handover:'))
      result[value.patientId] = value.status
  }
  return result
}

export async function loadAudit(patientId: string): Promise<readonly AuditEntry[]> {
  return (await get<AuditEntry[]>(auditKey(patientId), db())) ?? []
}

export async function appendAudit(
  patientId: string,
  type: AuditType,
  details: { actor?: string | undefined; detail?: string | undefined } = {},
): Promise<AuditEntry> {
  const entry: AuditEntry = Object.freeze({
    id: crypto.randomUUID(),
    patientId,
    at: new Date().toISOString(),
    type,
    ...details,
  })
  await update<AuditEntry[]>(auditKey(patientId), (list) => [...(list ?? []), entry], db())
  return entry
}
