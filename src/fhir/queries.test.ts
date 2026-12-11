import { setupServer } from 'msw/node'
import { createHandlers } from '@/mocks/handlers'
import { WARD_ID } from '@/mocks/fixture'
import { createFhirClient, FhirHttpError } from './client'
import { getPatientDetail, getWardCensus, getWardVitals } from './queries'

const now = new Date('2026-12-11T14:10:00')
const server = setupServer(...createHandlers({ now, patientCount: 20 }))
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

const client = createFhirClient('http://localhost/fhir')

describe('FHIR queries against the mock server', () => {
  it('loads the ward census with beds in numeric order', async () => {
    const census = await getWardCensus(client, WARD_ID, now)
    expect(census.wardName).toMatch(/7A/)
    expect(census.patients).toHaveLength(20)
    expect(census.patients.slice(0, 3).map((p) => p.bed)).toEqual(['Bett 1', 'Bett 2', 'Bett 3'])
    expect(census.patients[0]).toMatchObject({ patientId: 'pat-1', reason: expect.any(String) })
  })

  it('loads vitals for the whole ward and the SpO2 scale 2 flag', async () => {
    const since = new Date(now.getTime() - 48 * 3_600_000)
    const vitals = await getWardVitals(client, WARD_ID, since)
    expect(vitals.byPatient.size).toBe(20)
    expect(vitals.byPatient.get('pat-1')).toHaveLength(12)
    expect(vitals.scale2.has('pat-3')).toBe(true)
    expect(vitals.issues).toEqual([])
  })

  it('loads one patient with medications due and open tasks', async () => {
    const detail = await getPatientDetail(
      client,
      'pat-2',
      new Date(now.getTime() - 48 * 3_600_000),
      now,
    )
    expect(detail.vitals.length).toBeGreaterThan(0)
    expect(detail.tasks[0]?.priority).toBe('urgent')
    expect(detail.medicationsDue.every((m) => m.dueAt >= now.toISOString())).toBe(true)
  })

  it('throws a typed error for a failed request', async () => {
    await expect(client.search('Unknown', [])).rejects.toBeInstanceOf(FhirHttpError)
  })
})
