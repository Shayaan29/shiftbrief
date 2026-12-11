/** Code systems and codes used by ShiftBrief. LOINC codes follow the FHIR R4 vital-signs profile. */
export const LOINC = 'http://loinc.org'
export const ICD10 = 'http://hl7.org/fhir/sid/icd-10'
export const OBSERVATION_CATEGORY = 'http://terminology.hl7.org/CodeSystem/observation-category'

/**
 * ACVPU has no single LOINC answer list that all systems share, so ShiftBrief uses its own code
 * system. A production system would map this to the hospital's terminology server.
 */
export const ACVPU_SYSTEM = 'https://shiftbrief.example/fhir/CodeSystem/acvpu'

/** Marks a patient whose target SpO2 is 88–92% (NEWS2 SpO2 Scale 2). Set by a clinician. */
export const NEWS2_FLAG_SYSTEM = 'https://shiftbrief.example/fhir/CodeSystem/news2'
export const SPO2_SCALE_2_CODE = 'spo2-scale-2'

export const VITAL_CODES = {
  pulse: '8867-4',
  respRate: '9279-1',
  spo2: '59408-5',
  temperature: '8310-5',
  bpPanel: '85354-9',
  systolicBp: '8480-6',
  diastolicBp: '8462-4',
  o2Flow: '3151-8',
  consciousness: '67775-7',
} as const
