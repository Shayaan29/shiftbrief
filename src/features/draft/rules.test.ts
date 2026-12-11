import { news2 } from '@/domain/news2'
import { createTestServer, loadPatient } from '@/test/fixtureData'
import { checkDraft } from './guard'
import { buildRuleDraft, suggestSeverity } from './rules'
import { buildSourceIndex } from './sourceIndex'

const server = createTestServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

const label = (field: string, value: number | string) => `${field} ${value}`

describe('rule-based draft', () => {
  it.each(['en', 'de'] as const)(
    'passes its own guard for every patient on the ward (%s): no dropped sentences, no mismatches',
    async (lang) => {
      for (let n = 1; n <= 20; n++) {
        const { patient, detail } = await loadPatient(`pat-${n}`)
        const index = buildSourceIndex(patient, detail, label)
        const checked = checkDraft(buildRuleDraft(patient, detail, lang), index)
        expect(checked.dropped, `pat-${n}`).toEqual([])
        for (const section of checked.sections) {
          for (const sentence of section.sentences) {
            expect(sentence.mismatches, `pat-${n}: ${sentence.text}`).toEqual([])
          }
        }
      }
    },
  )

  it('suggests unstable and an hourly-observation action for the septic patient', async () => {
    const { patient, detail } = await loadPatient('pat-2')
    const draft = buildRuleDraft(patient, detail, 'en')
    expect(draft.suggestedSeverity).toBe('unstable')
    const actions = draft.sections
      .find((s) => s.section === 'actions')
      ?.sentences.map((s) => s.text)
    expect(actions).toContain('Repeat observations at least hourly and inform the doctor on call.')
    expect(actions).toContain('Blood cultures before next antibiotic dose.')
  })

  it('asks for the missing temperature for patient 5', async () => {
    const { patient, detail } = await loadPatient('pat-5')
    const actions = buildRuleDraft(patient, detail, 'en').sections.find(
      (s) => s.section === 'actions',
    )
    expect(actions?.sentences[0]?.text).toMatch(
      /^Temperature missing from the \d{2}:\d{2} observations/,
    )
  })

  it('cites the scale 2 flag for the COPD patient', async () => {
    const { patient, detail } = await loadPatient('pat-3')
    const awareness = buildRuleDraft(patient, detail, 'de').sections.find(
      (s) => s.section === 'situationAwareness',
    )
    const scale2 = awareness?.sentences.find((s) => s.text.includes('88–92'))
    expect(scale2?.sources).toEqual(['Flag/flag-3'])
  })
})

describe('suggestSeverity', () => {
  const healthy = news2({
    respRate: 16,
    spo2: 97,
    o2FlowLpm: 0,
    systolicBp: 125,
    pulse: 72,
    consciousness: 'A',
    temperature: 36.8,
  })
  const rising = news2({
    respRate: 22,
    spo2: 97,
    o2FlowLpm: 0,
    systolicBp: 125,
    pulse: 95,
    consciousness: 'A',
    temperature: 36.8,
  })
  it('is stable for a steady low score and watcher when it rises by 2 or more', () => {
    expect(suggestSeverity(healthy, healthy)).toBe('stable')
    expect(suggestSeverity(rising, healthy)).toBe('watcher')
  })
  it('is watcher when there is no score yet', () => {
    expect(suggestSeverity(undefined, undefined)).toBe('watcher')
  })
})
