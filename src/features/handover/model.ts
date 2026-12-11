import { z } from 'zod'

/**
 * I-PASS handover (Starmer et al., N Engl J Med 2014): Illness severity, Patient summary,
 * Action list, Situation awareness and contingency planning, Synthesis by receiver.
 *
 * Validation messages are i18n keys. `tooShort:20` means "handover.errors.tooShort" with min 20.
 */

export const SEVERITIES = ['stable', 'watcher', 'unstable'] as const
export type Severity = (typeof SEVERITIES)[number]

const ActionSchema = z.object({ text: z.string(), done: z.boolean() })

/** What autosave stores. Anything goes, so a half-written draft is never lost. */
export const DraftValuesSchema = z.object({
  illnessSeverity: z.enum(SEVERITIES).or(z.literal('')),
  patientSummary: z.string(),
  actions: z.array(ActionSchema),
  situationAwareness: z.string(),
  synthesis: z.string(),
  giverName: z.string(),
  receiverName: z.string(),
  readBack: z.boolean(),
})
export type HandoverValues = z.infer<typeof DraftValuesSchema>

export const emptyValues: HandoverValues = {
  illnessSeverity: '',
  patientSummary: '',
  actions: [{ text: '', done: false }],
  situationAwareness: '',
  synthesis: '',
  giverName: '',
  receiverName: '',
  readBack: false,
}

const required = (min: number) => z.string().trim().min(1, 'required').min(min, `tooShort:${min}`)

/** Rules for the giving nurse to submit. */
export const SubmitSchema = DraftValuesSchema.extend({
  illnessSeverity: z.enum(SEVERITIES, { message: 'required' }),
  patientSummary: required(20),
  situationAwareness: required(10),
  giverName: required(2),
  actions: z
    .array(ActionSchema)
    .refine((list) => list.some((a) => a.text.trim().length > 0), 'actionRequired'),
})

/**
 * Rules for the receiving nurse to confirm. Written as one check over the whole object, so the
 * nurse sees every problem at once (Zod skips object-level refinements while a field fails).
 */
export const ConfirmSchema = DraftValuesSchema.superRefine((v, ctx) => {
  const synthesis = v.synthesis.trim()
  if (!synthesis) ctx.addIssue({ code: 'custom', path: ['synthesis'], message: 'required' })
  else if (synthesis.length < 10) {
    ctx.addIssue({ code: 'custom', path: ['synthesis'], message: 'tooShort:10' })
  }
  const receiver = v.receiverName.trim()
  if (!receiver) ctx.addIssue({ code: 'custom', path: ['receiverName'], message: 'required' })
  else if (receiver.length < 2) {
    ctx.addIssue({ code: 'custom', path: ['receiverName'], message: 'tooShort:2' })
  } else if (receiver.toLocaleLowerCase() === v.giverName.trim().toLocaleLowerCase()) {
    ctx.addIssue({ code: 'custom', path: ['receiverName'], message: 'sameNurse' })
  }
  if (!v.readBack) ctx.addIssue({ code: 'custom', path: ['readBack'], message: 'readBack' })
})

export type HandoverStatus = 'none' | 'draft' | 'submitted' | 'confirmed'

export interface HandoverRecord {
  patientId: string
  status: Exclude<HandoverStatus, 'none'>
  values: HandoverValues
  updatedAt: string
  submittedBy?: string | undefined
  submittedAt?: string | undefined
  confirmedBy?: string | undefined
  confirmedAt?: string | undefined
}

export type AuditType = 'created' | 'submitted' | 'confirmed' | 'reopened' | 'draftAccepted'

export interface AuditEntry {
  id: string
  patientId: string
  at: string
  type: AuditType
  actor?: string | undefined
  detail?: string | undefined
}

/** Turns a schema message into an i18n key and options. */
export function errorKey(message: string | undefined): { key: string; min?: number } | undefined {
  if (!message) return undefined
  const [key, min] = message.split(':')
  return { key: `handover.errors.${key ?? 'required'}`, ...(min ? { min: Number(min) } : {}) }
}
