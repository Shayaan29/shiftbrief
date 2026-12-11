import type { WardPatient } from '@/domain/types'
import type { PatientDetail } from '@/fhir/queries'
import type { SourceIndex } from './sourceIndex'
import { LlmDraftSchema, type Draft } from './types'

/**
 * Asks the draft proxy (see /proxy) for an AI draft. The browser never holds an API key. The
 * request carries no name or birth date: only age, sex, reason for admission and the cited
 * sources, each with its ID. The response is validated with Zod and then goes through the same
 * guard as the rule-based draft.
 */
export async function requestLlmDraft(
  apiUrl: string,
  patient: WardPatient,
  detail: PatientDetail,
  index: SourceIndex,
  language: 'de' | 'en',
  signal?: AbortSignal,
): Promise<Draft> {
  const payload = {
    language,
    patient: {
      age: patient.age,
      sex: patient.gender,
      reason: patient.reason,
      onSpo2Scale2: detail.onScale2,
    },
    sources: [...index.entries()]
      .filter(([ref]) => !ref.startsWith('Patient/'))
      .map(([ref, info]) => ({ id: ref, fact: info.label })),
  }
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  })
  if (!response.ok) throw new Error(`Draft proxy returned ${response.status}`)
  const parsed = LlmDraftSchema.parse(await response.json())
  return {
    engine: 'llm',
    suggestedSeverity: parsed.suggestedSeverity,
    sections: parsed.sections.map((s) => ({
      section: s.section,
      sentences: s.sentences.map((x) => ({
        text: x.text,
        sources: x.sources as Draft['sections'][number]['sentences'][number]['sources'],
      })),
    })),
  }
}
