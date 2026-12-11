import { news2ForSet, RISK_ORDER, type News2Result, type RiskBand } from '@/domain/news2'
import type { VitalSet, WardPatient } from '@/domain/types'

export interface BoardRow {
  patient: WardPatient
  latest: VitalSet | undefined
  score: News2Result | undefined
  scale2: boolean
  /** Minutes since the latest observation set. */
  minutesSinceObs: number | undefined
}

export function buildBoardRows(
  patients: WardPatient[],
  vitalsByPatient: Map<string, VitalSet[]>,
  scale2: Set<string>,
  now: Date,
): BoardRow[] {
  const rows = patients.map((patient) => {
    const sets = vitalsByPatient.get(patient.patientId) ?? []
    const latest = sets[sets.length - 1]
    const onScale2 = scale2.has(patient.patientId)
    return {
      patient,
      latest,
      score: latest ? news2ForSet(latest, onScale2) : undefined,
      scale2: onScale2,
      minutesSinceObs: latest
        ? Math.max(0, Math.round((now.getTime() - Date.parse(latest.at)) / 60_000))
        : undefined,
    }
  })
  return rows.sort((a, b) => {
    const ra = RISK_ORDER[a.score?.riskBand ?? 'incomplete']
    const rb = RISK_ORDER[b.score?.riskBand ?? 'incomplete']
    if (ra !== rb) return ra - rb
    const sa = a.score?.total ?? 0
    const sb = b.score?.total ?? 0
    if (sa !== sb) return sb - sa
    return a.patient.bed.localeCompare(b.patient.bed, undefined, { numeric: true })
  })
}

export interface BoardFilter {
  q: string
  risk: RiskBand[]
}

export function filterRows(rows: BoardRow[], { q, risk }: BoardFilter): BoardRow[] {
  const needle = q.trim().toLocaleLowerCase()
  return rows.filter((row) => {
    if (risk.length > 0 && !risk.includes(row.score?.riskBand ?? 'incomplete')) return false
    if (!needle) return true
    const p = row.patient
    return [p.name, p.bed, p.reason ?? ''].some((s) => s.toLocaleLowerCase().includes(needle))
  })
}

export const RISK_BANDS: readonly RiskBand[] = ['high', 'medium', 'low-medium', 'incomplete', 'low']

export function parseRiskParam(value: unknown): RiskBand[] {
  if (typeof value !== 'string') return []
  return value
    .split(',')
    .filter((v): v is RiskBand => (RISK_BANDS as readonly string[]).includes(v))
}
