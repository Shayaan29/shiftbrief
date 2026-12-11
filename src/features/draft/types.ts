import { z } from 'zod'
import type { ResourceRef } from '@/domain/types'
import { SEVERITIES, type Severity } from '@/features/handover/model'

export const DRAFT_SECTIONS = [
  'illnessSeverity',
  'patientSummary',
  'actions',
  'situationAwareness',
] as const
export type DraftSectionName = (typeof DRAFT_SECTIONS)[number]

export interface DraftSentence {
  text: string
  sources: ResourceRef[]
}

export interface CheckedSentence extends DraftSentence {
  /** Numbers in the text that do not appear in any cited source. Shown as warnings. */
  mismatches: string[]
}

export interface Draft {
  engine: 'rules' | 'llm'
  suggestedSeverity: Severity | undefined
  sections: Array<{ section: DraftSectionName; sentences: DraftSentence[] }>
}

export interface CheckedDraft {
  engine: Draft['engine']
  suggestedSeverity: Severity | undefined
  sections: Array<{ section: DraftSectionName; sentences: CheckedSentence[] }>
  /** Sentences removed because they had no source, or cited something that does not exist. */
  dropped: DraftSentence[]
}

/** What the LLM proxy must return. Anything else is rejected before it reaches the screen. */
export const LlmDraftSchema = z.object({
  suggestedSeverity: z.enum(SEVERITIES).optional(),
  sections: z
    .array(
      z.object({
        section: z.enum(DRAFT_SECTIONS),
        sentences: z
          .array(
            z.object({
              text: z.string().min(1).max(400),
              sources: z.array(z.string()).max(12),
            }),
          )
          .max(12),
      }),
    )
    .max(DRAFT_SECTIONS.length),
})
