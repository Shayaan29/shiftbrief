import type {
  Consciousness,
  MedicationDue,
  OpenTask,
  ResourceRef,
  VitalField,
  VitalSet,
  WardPatient,
} from '@/domain/types'
import { ACVPU_SYSTEM, LOINC, NEWS2_FLAG_SYSTEM, SPO2_SCALE_2_CODE, VITAL_CODES } from './codes'
import type {
  CodeableConcept,
  Encounter,
  Flag,
  Location,
  MedicationRequest,
  Observation,
  Patient,
  Task,
} from './schemas'

export function idFromRef(reference: string | undefined): string | undefined {
  if (!reference) return undefined
  const parts = reference.split('/')
  return parts[parts.length - 1] || undefined
}

export function hasCode(concept: CodeableConcept | undefined, system: string, code: string) {
  return concept?.coding?.some((c) => c.system === system && c.code === code) ?? false
}

export function formatName(patient: Patient): string {
  const name = patient.name.find((n) => n.use === 'official') ?? patient.name[0]
  if (!name) return 'Unknown'
  if (name.text) return name.text
  const given = name.given?.join(' ') ?? ''
  return [name.family, given].filter(Boolean).join(', ') || 'Unknown'
}

export function ageOn(birthDate: string | undefined, now: Date): number | undefined {
  if (!birthDate) return undefined
  const [y, m = 1, d = 1] = birthDate.split('-').map(Number)
  if (y === undefined || Number.isNaN(y)) return undefined
  let age = now.getFullYear() - y
  const beforeBirthday = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)
  if (beforeBirthday) age -= 1
  return age
}

function conceptText(concept: CodeableConcept | undefined): string | undefined {
  return concept?.text ?? concept?.coding?.find((c) => c.display)?.display
}

/** Joins Encounters with their Patient and bed Location. Sorted by bed number. */
export function toWardPatients(
  wardId: string,
  encounters: Encounter[],
  patients: Patient[],
  locations: Location[],
  now: Date,
): WardPatient[] {
  const patientById = new Map(patients.map((p) => [p.id, p]))
  const locationById = new Map(locations.map((l) => [l.id, l]))

  const rows: WardPatient[] = []
  for (const enc of encounters) {
    const patientId = idFromRef(enc.subject.reference)
    const patient = patientId ? patientById.get(patientId) : undefined
    if (!patientId || !patient) continue

    const bedLocation = enc.location
      ?.map((l) => {
        const id = idFromRef(l.location.reference)
        return { id, loc: id ? locationById.get(id) : undefined, display: l.location.display }
      })
      .find((l) => l.id !== wardId)
    const bed = bedLocation?.loc?.name ?? bedLocation?.display ?? '—'

    rows.push({
      patientId,
      encounterId: enc.id,
      name: formatName(patient),
      gender: patient.gender ?? 'unknown',
      birthDate: patient.birthDate,
      age: ageOn(patient.birthDate, now),
      bed,
      admittedAt: enc.period?.start,
      reason: conceptText(enc.reasonCode?.[0]),
    })
  }
  return rows.sort((a, b) => a.bed.localeCompare(b.bed, undefined, { numeric: true }))
}

/** Units we accept per vital, as UCUM codes. Anything else is rejected, not guessed. */
const ACCEPTED_UNITS: Record<string, readonly string[]> = {
  [VITAL_CODES.pulse]: ['/min'],
  [VITAL_CODES.respRate]: ['/min'],
  [VITAL_CODES.spo2]: ['%'],
  [VITAL_CODES.temperature]: ['Cel', '[degF]'],
  [VITAL_CODES.o2Flow]: ['L/min'],
  [VITAL_CODES.systolicBp]: ['mm[Hg]'],
  [VITAL_CODES.diastolicBp]: ['mm[Hg]'],
}

export interface VitalIssue {
  ref: ResourceRef
  message: string
}

function quantityValue(
  code: string,
  q: { value: number; code?: string | undefined; unit?: string | undefined } | undefined,
): { value: number } | { error: string } | undefined {
  if (!q) return undefined
  const unit = q.code ?? q.unit
  const accepted = ACCEPTED_UNITS[code]
  if (!accepted || !unit || !accepted.includes(unit)) {
    return { error: `Unexpected unit "${unit ?? 'none'}" for LOINC ${code}` }
  }
  if (unit === '[degF]') return { value: Math.round(((q.value - 32) * 5 * 10) / 9) / 10 }
  return { value: q.value }
}

const SINGLE_VALUE_FIELDS: Array<[string, VitalField]> = [
  [VITAL_CODES.pulse, 'pulse'],
  [VITAL_CODES.respRate, 'respRate'],
  [VITAL_CODES.spo2, 'spo2'],
  [VITAL_CODES.temperature, 'temperature'],
  [VITAL_CODES.o2Flow, 'o2FlowLpm'],
]

/**
 * Groups vital-sign Observations into sets by patient and time. Observations with unexpected
 * units are skipped and reported, never converted by guesswork.
 */
export function toVitalSets(observations: Observation[]): {
  byPatient: Map<string, VitalSet[]>
  issues: VitalIssue[]
} {
  const sets = new Map<string, Map<string, VitalSet>>()
  const issues: VitalIssue[] = []

  for (const obs of observations) {
    if (obs.status === 'entered-in-error' || obs.status === 'cancelled') continue
    const patientId = idFromRef(obs.subject.reference)
    if (!patientId) continue
    const ref: ResourceRef = `Observation/${obs.id}`
    const at = new Date(obs.effectiveDateTime).toISOString()

    let patientSets = sets.get(patientId)
    if (!patientSets) sets.set(patientId, (patientSets = new Map()))
    let set = patientSets.get(at)
    if (!set) patientSets.set(at, (set = { at, sources: {} }))

    const assign = (field: VitalField, value: number | Consciousness) => {
      ;(set as unknown as Record<VitalField, number | Consciousness>)[field] = value
      set.sources[field] = ref
    }

    let matched = false
    for (const [code, field] of SINGLE_VALUE_FIELDS) {
      if (!hasCode(obs.code, LOINC, code)) continue
      matched = true
      const result = quantityValue(code, obs.valueQuantity)
      if (result && 'error' in result) issues.push({ ref, message: result.error })
      else if (result) assign(field, result.value)
    }

    if (hasCode(obs.code, LOINC, VITAL_CODES.bpPanel)) {
      matched = true
      for (const comp of obs.component ?? []) {
        for (const [code, field] of [
          [VITAL_CODES.systolicBp, 'systolicBp'],
          [VITAL_CODES.diastolicBp, 'diastolicBp'],
        ] as const) {
          if (!hasCode(comp.code, LOINC, code)) continue
          const result = quantityValue(code, comp.valueQuantity)
          if (result && 'error' in result) issues.push({ ref, message: result.error })
          else if (result) assign(field, result.value)
        }
      }
    }

    if (hasCode(obs.code, LOINC, VITAL_CODES.consciousness)) {
      matched = true
      const code = obs.valueCodeableConcept?.coding?.find((c) => c.system === ACVPU_SYSTEM)?.code
      if (code === 'A' || code === 'C' || code === 'V' || code === 'P' || code === 'U') {
        assign('consciousness', code)
      } else {
        issues.push({ ref, message: `Unknown ACVPU value "${code ?? 'none'}"` })
      }
    }

    if (!matched) issues.push({ ref, message: 'Not a vital sign ShiftBrief understands' })
  }

  const byPatient = new Map<string, VitalSet[]>()
  for (const [patientId, patientSets] of sets) {
    byPatient.set(
      patientId,
      [...patientSets.values()].sort((a, b) => a.at.localeCompare(b.at)),
    )
  }
  return { byPatient, issues }
}

export function scale2FlagRef(flags: Flag[], patientId: string): ResourceRef | undefined {
  const flag = flags.find(
    (f) =>
      f.status === 'active' &&
      hasCode(f.code, NEWS2_FLAG_SYSTEM, SPO2_SCALE_2_CODE) &&
      idFromRef(f.subject.reference) === patientId,
  )
  return flag ? `Flag/${flag.id}` : undefined
}

export function patientsOnScale2(flags: Flag[]): Set<string> {
  const ids = new Set<string>()
  for (const flag of flags) {
    if (flag.status !== 'active') continue
    if (!hasCode(flag.code, NEWS2_FLAG_SYSTEM, SPO2_SCALE_2_CODE)) continue
    const id = idFromRef(flag.subject.reference)
    if (id) ids.add(id)
  }
  return ids
}

/** Doses due between `from` and `from + hours`, from `timeOfDay` schedules in local time. */
export function medicationsDue(
  requests: MedicationRequest[],
  from: Date,
  hours: number,
): MedicationDue[] {
  const until = from.getTime() + hours * 3_600_000
  const due: MedicationDue[] = []
  for (const req of requests) {
    if (req.status !== 'active') continue
    const name = conceptText(req.medicationCodeableConcept) ?? 'Unnamed medication'
    for (const dosage of req.dosageInstruction ?? []) {
      for (const time of dosage.timing?.repeat?.timeOfDay ?? []) {
        const [h = 0, m = 0] = time.split(':').map(Number)
        for (const dayOffset of [0, 1]) {
          const at = new Date(from)
          at.setDate(at.getDate() + dayOffset)
          at.setHours(h, m, 0, 0)
          if (at.getTime() >= from.getTime() && at.getTime() <= until) {
            due.push({
              id: `${req.id}@${at.toISOString()}`,
              ref: `MedicationRequest/${req.id}`,
              name,
              instruction: dosage.text,
              dueAt: at.toISOString(),
            })
          }
        }
      }
    }
  }
  return due.sort((a, b) => a.dueAt.localeCompare(b.dueAt))
}

const PRIORITY_ORDER = { stat: 0, asap: 1, urgent: 2, routine: 3 } as const

export function toOpenTasks(tasks: Task[]): OpenTask[] {
  return tasks
    .filter((t) => t.status === 'requested' || t.status === 'in-progress' || t.status === 'ready')
    .map((t) => ({
      id: t.id,
      ref: `Task/${t.id}` as ResourceRef,
      description: t.description,
      priority: t.priority ?? 'routine',
      status: t.status,
    }))
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
}
