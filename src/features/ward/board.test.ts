import type { VitalSet, WardPatient } from '@/domain/types'
import { buildBoardRows, filterRows, parseRiskParam } from './board'

const now = new Date('2026-12-11T12:00:00Z')
const patient = (
  id: string,
  bed: string,
  name = `Name ${id}`,
  reason = 'Pneumonia',
): WardPatient => ({
  patientId: id,
  encounterId: `e-${id}`,
  name,
  gender: 'female',
  birthDate: undefined,
  age: 70,
  bed,
  admittedAt: undefined,
  reason,
})
const set = (overrides: Partial<VitalSet>): VitalSet => ({
  at: '2026-12-11T11:30:00Z',
  respRate: 16,
  spo2: 97,
  o2FlowLpm: 0,
  systolicBp: 125,
  pulse: 72,
  consciousness: 'A',
  temperature: 36.8,
  sources: {},
  ...overrides,
})

describe('buildBoardRows', () => {
  const vitals = new Map([
    ['a', [set({})]],
    ['b', [set({ pulse: 135, respRate: 26, systolicBp: 88 })]],
    ['c', [set({ temperature: undefined })]],
    ['d', [set({ consciousness: 'C' })]],
  ])
  const rows = buildBoardRows(
    [
      patient('a', 'Bett 1'),
      patient('b', 'Bett 2'),
      patient('c', 'Bett 3'),
      patient('d', 'Bett 10'),
      patient('e', 'Bett 4'),
    ],
    vitals,
    new Set(),
    now,
  )

  it('sorts sickest first, incomplete above low, then by bed', () => {
    expect(rows.map((r) => r.patient.patientId)).toEqual(['b', 'd', 'c', 'e', 'a'])
  })

  it('counts minutes since the last observations', () => {
    expect(rows.find((r) => r.patient.patientId === 'a')?.minutesSinceObs).toBe(30)
    expect(rows.find((r) => r.patient.patientId === 'e')?.minutesSinceObs).toBeUndefined()
  })

  it('filters by risk and by search text', () => {
    expect(filterRows(rows, { q: '', risk: ['high'] }).map((r) => r.patient.patientId)).toEqual([
      'b',
    ])
    expect(filterRows(rows, { q: 'bett 1', risk: [] }).map((r) => r.patient.patientId)).toEqual([
      'd',
      'a',
    ])
    expect(filterRows(rows, { q: 'pneu', risk: ['incomplete'] })).toHaveLength(2)
  })
})

describe('parseRiskParam', () => {
  it('keeps only known bands', () => {
    expect(parseRiskParam('high,nonsense,low')).toEqual(['high', 'low'])
    expect(parseRiskParam(undefined)).toEqual([])
  })
})
