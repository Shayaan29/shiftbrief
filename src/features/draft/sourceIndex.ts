import { news2ForSet } from '@/domain/news2'
import type { ResourceRef, VitalField, WardPatient } from '@/domain/types'
import type { PatientDetail } from '@/fhir/queries'

export interface SourceInfo {
  /** Short human label for the citation chip, e.g. "Pulse 124 /min · Thu 14:00". */
  label: string
  /** Every number a sentence citing this source may state. */
  numbers: number[]
  /** Times (HH:MM, local) a sentence citing this source may state. */
  times: string[]
}

export type SourceIndex = Map<ResourceRef, SourceInfo>

export function hhmm(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const TIME_IN_TEXT = /\b(\d{1,2}):(\d{2})\b/g

/** Times written in free text, normalised to HH:MM. */
export function timesIn(text: string): string[] {
  return [...text.matchAll(TIME_IN_TEXT)].map(
    (m) => `${(m[1] ?? '').padStart(2, '0')}:${m[2] ?? ''}`,
  )
}

/** Numbers in free text. Digits inside a word (NEWS2, SpO2) are part of a name, not a value. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(/(?<![A-Za-z\d])\d+(?:[.,]\d+)?/g)].map((m) =>
    Number(m[0].replace(',', '.')),
  )
}

/**
 * Indexes every FHIR resource on the patient page with the facts a sentence may cite from it.
 * The guard checks drafts against this index, and the UI uses the labels for citations.
 */
/** Formats one vital for a citation label, e.g. "Pulse 124 /min" or "Oxygen: room air". */
export type VitalLabel = (field: VitalField, value: number | string) => string

export function buildSourceIndex(
  patient: WardPatient,
  detail: PatientDetail,
  labelFor: VitalLabel,
): SourceIndex {
  const index: SourceIndex = new Map()
  const add = (ref: ResourceRef, info: Partial<SourceInfo> & { label: string }) => {
    const existing = index.get(ref)
    if (existing) {
      existing.numbers.push(...(info.numbers ?? []))
      existing.times.push(...(info.times ?? []))
      if (!existing.label.includes(info.label)) existing.label += `, ${info.label}`
    } else {
      index.set(ref, {
        label: info.label,
        numbers: [...(info.numbers ?? [])],
        times: [...(info.times ?? [])],
      })
    }
  }

  add(`Patient/${patient.patientId}`, {
    label: patient.name,
    numbers: patient.age === undefined ? [] : [patient.age],
  })
  add(`Encounter/${patient.encounterId}`, {
    label: patient.reason ?? patient.encounterId,
    numbers: patient.reason ? numbersIn(patient.reason) : [],
    times: patient.admittedAt ? [hhmm(patient.admittedAt)] : [],
  })
  if (detail.scale2Ref) {
    add(detail.scale2Ref, { label: 'SpO2 scale 2 (88–92%)', numbers: [2, 88, 92] })
  }

  for (const set of detail.vitals) {
    const score = news2ForSet(set, detail.onScale2)
    const scoreNumbers = [score.total, ...Object.values(score.perParameter)]
    for (const [field, ref] of Object.entries(set.sources) as Array<[VitalField, ResourceRef]>) {
      const value = set[field]
      if (value === undefined) continue
      add(ref, {
        label: `${labelFor(field, value)} · ${hhmm(set.at)}`,
        numbers: [...(typeof value === 'number' ? [value] : []), ...scoreNumbers],
        times: [hhmm(set.at)],
      })
    }
  }

  for (const med of detail.medications) {
    const ref: ResourceRef = `MedicationRequest/${med.id}`
    const name = med.medicationCodeableConcept.text ?? med.id
    const times = (med.dosageInstruction ?? [])
      .flatMap((d) => d.timing?.repeat?.timeOfDay ?? [])
      .map((t) => t.slice(0, 5))
    add(ref, {
      label: name,
      numbers: [
        ...numbersIn(name),
        ...(med.dosageInstruction ?? []).flatMap((d) => numbersIn(d.text ?? '')),
      ],
      times,
    })
  }

  for (const task of detail.tasks) {
    add(task.ref, {
      label: task.description,
      numbers: numbersIn(task.description.replace(TIME_IN_TEXT, ' ')),
      times: timesIn(task.description),
    })
  }

  return index
}
