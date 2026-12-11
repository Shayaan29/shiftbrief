export type Consciousness = 'A' | 'C' | 'V' | 'P' | 'U'

export type ResourceRef = `${string}/${string}`

export interface WardPatient {
  patientId: string
  encounterId: string
  name: string
  gender: 'male' | 'female' | 'other' | 'unknown'
  birthDate: string | undefined
  age: number | undefined
  bed: string
  admittedAt: string | undefined
  reason: string | undefined
}

/** The vital fields NEWS2 and the chart use. */
export type VitalField =
  | 'respRate'
  | 'spo2'
  | 'o2FlowLpm'
  | 'systolicBp'
  | 'diastolicBp'
  | 'pulse'
  | 'consciousness'
  | 'temperature'

/** One round of observations taken at the same time. Missing fields were not recorded. */
export interface VitalSet {
  at: string
  respRate?: number | undefined
  spo2?: number | undefined
  o2FlowLpm?: number | undefined
  systolicBp?: number | undefined
  diastolicBp?: number | undefined
  pulse?: number | undefined
  consciousness?: Consciousness | undefined
  temperature?: number | undefined
  /** Which FHIR resource each value came from, for citations. */
  sources: Partial<Record<VitalField, ResourceRef>>
}

export interface MedicationDue {
  id: string
  ref: ResourceRef
  name: string
  instruction: string | undefined
  dueAt: string
}

export interface OpenTask {
  id: string
  ref: ResourceRef
  description: string
  priority: 'routine' | 'urgent' | 'asap' | 'stat'
  status: string
}
