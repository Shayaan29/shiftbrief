import { http, HttpResponse } from 'msw'
import { createTestServer, loadPatient } from '@/test/fixtureData'
import { checkDraft } from './guard'
import { requestLlmDraft } from './llm'
import { buildSourceIndex } from './sourceIndex'

const PROXY = 'http://localhost/draft'
const server = createTestServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function setup() {
  const { patient, detail } = await loadPatient('pat-2')
  const index = buildSourceIndex(patient, detail, (f, v) => `${f} ${v}`)
  const pulseRef = detail.vitals.at(-1)?.sources.pulse
  if (!pulseRef) throw new Error('fixture has no pulse')
  return { patient, detail, index, pulseRef, pulse: detail.vitals.at(-1)?.pulse }
}

describe('requestLlmDraft', () => {
  it('sends no name or birth date, only facts with source ids', async () => {
    const { patient, detail, index, pulseRef } = await setup()
    let sent: unknown
    server.use(
      http.post(PROXY, async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ sections: [] })
      }),
    )
    await requestLlmDraft(PROXY, patient, detail, index, 'en')
    const text = JSON.stringify(sent)
    expect(text).not.toContain(patient.name.split(',')[0])
    expect(text).not.toContain(patient.birthDate ?? 'no-birth-date')
    expect(text).toContain(pulseRef)
  })

  it('keeps cited sentences, drops invented ids, flags invented numbers', async () => {
    const { patient, detail, index, pulseRef, pulse } = await setup()
    server.use(
      http.post(PROXY, () =>
        HttpResponse.json({
          suggestedSeverity: 'unstable',
          sections: [
            {
              section: 'patientSummary',
              sentences: [
                { text: `Pulse ${pulse}/min.`, sources: [pulseRef] },
                { text: 'Lactate 4.1 mmol/L.', sources: ['Observation/lactate-999'] },
                { text: 'Patient looks unwell.', sources: [] },
                { text: 'Pulse 150/min.', sources: [pulseRef] },
              ],
            },
          ],
        }),
      ),
    )
    const checked = checkDraft(await requestLlmDraft(PROXY, patient, detail, index, 'en'), index)
    expect(checked.dropped.map((s) => s.text)).toEqual([
      'Lactate 4.1 mmol/L.',
      'Patient looks unwell.',
    ])
    const kept = checked.sections[0]?.sentences ?? []
    expect(kept.map((s) => s.mismatches)).toEqual([[], ['150']])
  })

  it('rejects a response that breaks the contract', async () => {
    const { patient, detail, index } = await setup()
    server.use(http.post(PROXY, () => HttpResponse.json({ text: 'Here is a handover…' })))
    await expect(requestLlmDraft(PROXY, patient, detail, index, 'en')).rejects.toThrow(/sections/)
  })

  it('rejects a failed proxy call', async () => {
    const { patient, detail, index } = await setup()
    server.use(http.post(PROXY, () => new HttpResponse(null, { status: 429 })))
    await expect(requestLlmDraft(PROXY, patient, detail, index, 'en')).rejects.toThrow(/429/)
  })
})
