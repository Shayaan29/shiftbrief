import type { ResourceRef } from '@/domain/types'
import { checkDraft, findMismatches } from './guard'
import type { SourceIndex } from './sourceIndex'
import { LlmDraftSchema, type Draft } from './types'

const index: SourceIndex = new Map<
  ResourceRef,
  { label: string; numbers: number[]; times: string[] }
>([
  ['Observation/hr-1', { label: 'Pulse 124 /min · 14:00', numbers: [124, 2], times: ['14:00'] }],
  [
    'Observation/t-1',
    { label: 'Temperature 39.3 °C · 14:00', numbers: [39.3, 2], times: ['14:00'] },
  ],
  ['MedicationRequest/m1', { label: 'Furosemide 40 mg', numbers: [40], times: ['16:00'] }],
])

const draft = (sentences: Array<{ text: string; sources: string[] }>): Draft => ({
  engine: 'llm',
  suggestedSeverity: 'unstable',
  sections: [
    { section: 'patientSummary', sentences: sentences as Draft['sections'][number]['sentences'] },
  ],
})

describe('checkDraft', () => {
  it('keeps a sentence whose numbers all come from its sources', () => {
    const result = checkDraft(
      draft([{ text: 'Pulse 124/min, score 2, at 14:00.', sources: ['Observation/hr-1'] }]),
      index,
    )
    expect(result.dropped).toEqual([])
    expect(result.sections[0]?.sentences[0]?.mismatches).toEqual([])
  })

  it('drops a sentence with no sources', () => {
    const result = checkDraft(draft([{ text: 'Patient is improving.', sources: [] }]), index)
    expect(result.dropped).toHaveLength(1)
    expect(result.sections).toEqual([])
  })

  it('drops a sentence that cites a resource not on the page (hallucinated ID)', () => {
    const result = checkDraft(
      draft([{ text: 'Pulse 124/min.', sources: ['Observation/hr-1', 'Observation/made-up'] }]),
      index,
    )
    expect(result.dropped).toHaveLength(1)
  })

  it('drops a sentence whose source is not a FHIR reference at all', () => {
    const result = checkDraft(draft([{ text: 'Pulse 124/min.', sources: ['see chart'] }]), index)
    expect(result.dropped).toHaveLength(1)
  })

  it('flags a number that is not in the cited source', () => {
    const result = checkDraft(
      draft([{ text: 'Pulse 132/min.', sources: ['Observation/hr-1'] }]),
      index,
    )
    expect(result.sections[0]?.sentences[0]?.mismatches).toEqual(['132'])
  })

  it('flags a number that only exists in a source the sentence did not cite', () => {
    expect(findMismatches('Temperature 39.3 °C.', ['Observation/hr-1'], index)).toEqual(['39.3'])
  })

  it('flags a time that is not in the cited source', () => {
    expect(
      findMismatches('Give furosemide 40 mg at 18:00.', ['MedicationRequest/m1'], index),
    ).toEqual(['18:00'])
    expect(
      findMismatches('Give furosemide 40 mg at 16:00.', ['MedicationRequest/m1'], index),
    ).toEqual([])
  })

  it('accepts German decimal commas', () => {
    expect(findMismatches('Temperatur 39,3 °C.', ['Observation/t-1'], index)).toEqual([])
  })

  it('allows the NEWS2 thresholds without a source', () => {
    expect(
      findMismatches('If NEWS2 reaches 7 or more, call the team.', ['Observation/hr-1'], index),
    ).toEqual([])
  })

  it('removes duplicate sources', () => {
    const result = checkDraft(
      draft([{ text: 'Pulse 124.', sources: ['Observation/hr-1', 'Observation/hr-1'] }]),
      index,
    )
    expect(result.sections[0]?.sentences[0]?.sources).toEqual(['Observation/hr-1'])
  })
})

describe('LlmDraftSchema', () => {
  it('rejects a response that does not match the contract', () => {
    expect(
      LlmDraftSchema.safeParse({ sections: [{ section: 'diagnosis', sentences: [] }] }).success,
    ).toBe(false)
    expect(
      LlmDraftSchema.safeParse({ sections: [{ section: 'actions', sentences: [{ text: 'x' }] }] })
        .success,
    ).toBe(false)
    expect(LlmDraftSchema.safeParse('Here is your draft!').success).toBe(false)
  })

  it('accepts a well-formed response', () => {
    const ok = {
      suggestedSeverity: 'watcher',
      sections: [
        { section: 'actions', sentences: [{ text: 'Check BP.', sources: ['Observation/x'] }] },
      ],
    }
    expect(LlmDraftSchema.safeParse(ok).success).toBe(true)
  })
})

describe('numbers inside names', () => {
  it('ignores the 2 in NEWS2 and SpO2', () => {
    expect(findMismatches('NEWS2 and SpO2 are stable.', ['Observation/hr-1'], index)).toEqual([])
  })
})
