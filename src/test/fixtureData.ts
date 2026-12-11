import { setupServer } from 'msw/node'
import { createFhirClient } from '@/fhir/client'
import { getPatientDetail, getWardCensus } from '@/fhir/queries'
import { createHandlers } from '@/mocks/handlers'
import { WARD_ID } from '@/mocks/fixture'

/** A fixed clock and mock server so tests see the same synthetic ward every run. */
export const TEST_NOW = new Date('2026-12-11T14:10:00')

export function createTestServer(patientCount = 20) {
  return setupServer(...createHandlers({ now: TEST_NOW, patientCount }))
}

export const testClient = createFhirClient('http://localhost/fhir')

export async function loadPatient(patientId: string) {
  const census = await getWardCensus(testClient, WARD_ID, TEST_NOW)
  const patient = census.patients.find((p) => p.patientId === patientId)
  if (!patient) throw new Error(`No ${patientId} in fixture`)
  const detail = await getPatientDetail(
    testClient,
    patientId,
    new Date(TEST_NOW.getTime() - 48 * 3_600_000),
    TEST_NOW,
  )
  return { patient, detail, census }
}
