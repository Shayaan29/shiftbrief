import type { MedicationDue, OpenTask, ResourceRef, VitalSet, WardPatient } from '@/domain/types'
import { ofType } from './bundle'
import type { FhirClient, SearchResult } from './client'
import {
  medicationsDue,
  patientsOnScale2,
  scale2FlagRef,
  toOpenTasks,
  toVitalSets,
  toWardPatients,
  type VitalIssue,
} from './mappers'
import type { MedicationRequest } from './schemas'

export interface WardCensus {
  wardId: string
  wardName: string
  patients: WardPatient[]
  invalidCount: number
}

export async function getWardCensus(
  client: FhirClient,
  wardId: string,
  now: Date,
  signal?: AbortSignal,
): Promise<WardCensus> {
  const [census, wardResult]: [SearchResult, SearchResult] = await Promise.all([
    client.search(
      'Encounter',
      [
        ['location', `Location/${wardId}`],
        ['status', 'in-progress'],
        ['_include', 'Encounter:subject'],
        ['_include', 'Encounter:location'],
        ['_count', '1000'],
      ],
      signal,
    ),
    client.search('Location', [['_id', wardId]], signal),
  ])
  const ward = ofType(wardResult.resources, 'Location')[0]
  return {
    wardId,
    wardName: ward?.name ?? wardId,
    patients: toWardPatients(
      wardId,
      ofType(census.resources, 'Encounter'),
      ofType(census.resources, 'Patient'),
      ofType(census.resources, 'Location'),
      now,
    ),
    invalidCount: census.issues.length,
  }
}

export interface VitalsResult {
  byPatient: Map<string, VitalSet[]>
  scale2: Set<string>
  issues: VitalIssue[]
}

/** Vitals and SpO2-scale flags for the whole ward in two requests (chained search). */
export async function getWardVitals(
  client: FhirClient,
  wardId: string,
  since: Date,
  signal?: AbortSignal,
): Promise<VitalsResult> {
  const [obs, flags] = await Promise.all([
    client.search(
      'Observation',
      [
        ['category', 'vital-signs'],
        ['encounter.location', `Location/${wardId}`],
        ['date', `ge${since.toISOString()}`],
        ['_count', '1000'],
      ],
      signal,
    ),
    client.search(
      'Flag',
      [
        ['status', 'active'],
        ['encounter.location', `Location/${wardId}`],
      ],
      signal,
    ),
  ])
  const { byPatient, issues } = toVitalSets(ofType(obs.resources, 'Observation'))
  return { byPatient, scale2: patientsOnScale2(ofType(flags.resources, 'Flag')), issues }
}

export interface PatientDetail {
  vitals: VitalSet[]
  onScale2: boolean
  scale2Ref: ResourceRef | undefined
  medications: MedicationRequest[]
  medicationsDue: MedicationDue[]
  tasks: OpenTask[]
  vitalIssues: VitalIssue[]
}

export async function getPatientDetail(
  client: FhirClient,
  patientId: string,
  since: Date,
  now: Date,
  signal?: AbortSignal,
): Promise<PatientDetail> {
  const subject = `Patient/${patientId}`
  const [obs, flags, meds, tasks] = await Promise.all([
    client.search(
      'Observation',
      [
        ['subject', subject],
        ['category', 'vital-signs'],
        ['date', `ge${since.toISOString()}`],
        ['_count', '1000'],
      ],
      signal,
    ),
    client.search(
      'Flag',
      [
        ['subject', subject],
        ['status', 'active'],
      ],
      signal,
    ),
    client.search(
      'MedicationRequest',
      [
        ['subject', subject],
        ['status', 'active'],
      ],
      signal,
    ),
    client.search(
      'Task',
      [
        ['patient', subject],
        ['status', 'requested,ready,in-progress'],
      ],
      signal,
    ),
  ])
  const { byPatient, issues } = toVitalSets(ofType(obs.resources, 'Observation'))
  const medications = ofType(meds.resources, 'MedicationRequest')
  return {
    vitals: byPatient.get(patientId) ?? [],
    onScale2: patientsOnScale2(ofType(flags.resources, 'Flag')).has(patientId),
    scale2Ref: scale2FlagRef(ofType(flags.resources, 'Flag'), patientId),
    medications,
    medicationsDue: medicationsDue(medications, now, 4),
    tasks: toOpenTasks(ofType(tasks.resources, 'Task')),
    vitalIssues: issues,
  }
}
