import type { ResourceRef } from '@/domain/types'
import { numbersIn, type SourceIndex } from './sourceIndex'
import type { CheckedDraft, CheckedSentence, Draft, DraftSentence } from './types'

/**
 * Numbers a sentence may use without a source: the NEWS2 response thresholds (5 and 7) and the
 * scale 2 target range (88–92%), all from the RCP NEWS2 chart.
 */
const ALLOWED_CONSTANTS = new Set([5, 7, 88, 92])

const TIME = /\b(\d{1,2}):(\d{2})\b/g

function isRef(value: string): value is ResourceRef {
  return /^[A-Z][A-Za-z]+\/[A-Za-z0-9\-.]{1,64}$/.test(value)
}

/**
 * The guardrail between any draft (rules or LLM) and the screen:
 * 1. A sentence with no source, or with a source that is not on this patient's page, is dropped.
 * 2. Every number and time in a kept sentence must appear in one of its cited sources. Any that
 *    do not are flagged for the nurse to check. They are not silently corrected.
 */
export function checkDraft(draft: Draft, index: SourceIndex): CheckedDraft {
  const dropped: DraftSentence[] = []
  const sections = draft.sections.map(({ section, sentences }) => ({
    section,
    sentences: sentences.flatMap((sentence): CheckedSentence[] => {
      const sources = [...new Set(sentence.sources)]
      if (sources.length === 0 || !sources.every((s) => isRef(s) && index.has(s))) {
        dropped.push(sentence)
        return []
      }
      return [
        {
          text: sentence.text.trim(),
          sources,
          mismatches: findMismatches(sentence.text, sources, index),
        },
      ]
    }),
  }))

  return {
    engine: draft.engine,
    suggestedSeverity: draft.suggestedSeverity,
    sections: sections.filter((s) => s.sentences.length > 0 || s.section === 'illnessSeverity'),
    dropped,
  }
}

export function findMismatches(text: string, sources: ResourceRef[], index: SourceIndex): string[] {
  const infos = sources.map((s) => index.get(s)).filter((i) => i !== undefined)
  const allowedNumbers = new Set([...ALLOWED_CONSTANTS, ...infos.flatMap((i) => i.numbers)])
  const allowedTimes = new Set(infos.flatMap((i) => i.times))
  const mismatches: string[] = []

  for (const match of text.matchAll(TIME)) {
    const time = `${match[1]?.padStart(2, '0')}:${match[2]}`
    if (!allowedTimes.has(time)) mismatches.push(match[0])
  }
  const withoutTimes = text.replace(TIME, ' ')
  for (const n of numbersIn(withoutTimes)) {
    const ok = [...allowedNumbers].some((a) => Math.abs(a - n) < 0.05)
    if (!ok) mismatches.push(String(n))
  }
  return mismatches
}
