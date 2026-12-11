import { z } from 'zod'

/**
 * Zod schemas for the subset of FHIR R4 that ShiftBrief reads. Each resource is parsed at the
 * network boundary, so the rest of the app only sees data that matches these shapes.
 */

export const ReferenceSchema = z.object({
  reference: z.string().optional(),
  display: z.string().optional(),
})

export const CodingSchema = z.object({
  system: z.string().optional(),
  code: z.string().optional(),
  display: z.string().optional(),
})

export const CodeableConceptSchema = z.object({
  coding: z.array(CodingSchema).optional(),
  text: z.string().optional(),
})

export const QuantitySchema = z.object({
  value: z.number(),
  unit: z.string().optional(),
  system: z.string().optional(),
  code: z.string().optional(),
})

const HumanNameSchema = z.object({
  use: z.string().optional(),
  family: z.string().optional(),
  given: z.array(z.string()).optional(),
  text: z.string().optional(),
})

const fhirDate = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'Invalid FHIR date')
const fhirDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid FHIR dateTime')

export const PatientSchema = z.object({
  resourceType: z.literal('Patient'),
  id: z.string(),
  name: z.array(HumanNameSchema).min(1),
  gender: z.enum(['male', 'female', 'other', 'unknown']).optional(),
  birthDate: fhirDate.optional(),
})

export const LocationSchema = z.object({
  resourceType: z.literal('Location'),
  id: z.string(),
  name: z.string(),
  partOf: ReferenceSchema.optional(),
})

export const EncounterSchema = z.object({
  resourceType: z.literal('Encounter'),
  id: z.string(),
  status: z.string(),
  subject: ReferenceSchema,
  period: z.object({ start: fhirDateTime.optional() }).optional(),
  location: z.array(z.object({ location: ReferenceSchema })).optional(),
  reasonCode: z.array(CodeableConceptSchema).optional(),
})

export const ObservationSchema = z.object({
  resourceType: z.literal('Observation'),
  id: z.string(),
  status: z.string(),
  category: z.array(CodeableConceptSchema).optional(),
  code: CodeableConceptSchema,
  subject: ReferenceSchema,
  encounter: ReferenceSchema.optional(),
  effectiveDateTime: fhirDateTime,
  valueQuantity: QuantitySchema.optional(),
  valueCodeableConcept: CodeableConceptSchema.optional(),
  component: z
    .array(
      z.object({
        code: CodeableConceptSchema,
        valueQuantity: QuantitySchema.optional(),
      }),
    )
    .optional(),
})

export const MedicationRequestSchema = z.object({
  resourceType: z.literal('MedicationRequest'),
  id: z.string(),
  status: z.string(),
  intent: z.string(),
  medicationCodeableConcept: CodeableConceptSchema,
  subject: ReferenceSchema,
  dosageInstruction: z
    .array(
      z.object({
        text: z.string().optional(),
        timing: z
          .object({
            repeat: z
              .object({
                timeOfDay: z.array(z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/)).optional(),
              })
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
})

export const TaskSchema = z.object({
  resourceType: z.literal('Task'),
  id: z.string(),
  status: z.string(),
  intent: z.string(),
  priority: z.enum(['routine', 'urgent', 'asap', 'stat']).optional(),
  description: z.string(),
  for: ReferenceSchema.optional(),
  authoredOn: fhirDateTime.optional(),
})

export const FlagSchema = z.object({
  resourceType: z.literal('Flag'),
  id: z.string(),
  status: z.string(),
  code: CodeableConceptSchema,
  subject: ReferenceSchema,
  encounter: ReferenceSchema.optional(),
})

export const BundleSchema = z.object({
  resourceType: z.literal('Bundle'),
  type: z.string(),
  total: z.number().optional(),
  link: z.array(z.object({ relation: z.string(), url: z.string() })).optional(),
  entry: z.array(z.object({ resource: z.unknown() })).optional(),
})

export type Patient = z.infer<typeof PatientSchema>
export type Location = z.infer<typeof LocationSchema>
export type Encounter = z.infer<typeof EncounterSchema>
export type Observation = z.infer<typeof ObservationSchema>
export type MedicationRequest = z.infer<typeof MedicationRequestSchema>
export type Task = z.infer<typeof TaskSchema>
export type Flag = z.infer<typeof FlagSchema>
export type Bundle = z.infer<typeof BundleSchema>
export type CodeableConcept = z.infer<typeof CodeableConceptSchema>

export const resourceSchemas = {
  Patient: PatientSchema,
  Location: LocationSchema,
  Encounter: EncounterSchema,
  Observation: ObservationSchema,
  MedicationRequest: MedicationRequestSchema,
  Task: TaskSchema,
  Flag: FlagSchema,
} as const

export type KnownResourceType = keyof typeof resourceSchemas
export type KnownResource = z.infer<(typeof resourceSchemas)[KnownResourceType]>
