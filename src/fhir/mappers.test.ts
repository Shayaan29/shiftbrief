import { ACVPU_SYSTEM, LOINC, VITAL_CODES } from './codes'
import { ageOn, medicationsDue, toOpenTasks, toVitalSets } from './mappers'
import type { MedicationRequest, Observation, Task } from './schemas'

const at = '2026-12-11T08:00:00.000Z'

function quantityObs(id: string, code: string, value: number, ucum: string): Observation {
  return {
    resourceType: 'Observation',
    id,
    status: 'final',
    code: { coding: [{ system: LOINC, code }] },
    subject: { reference: 'Patient/p1' },
    effectiveDateTime: at,
    valueQuantity: { value, code: ucum },
  }
}

describe('toVitalSets', () => {
  it('groups observations taken at the same time into one set with sources', () => {
    const { byPatient, issues } = toVitalSets([
      quantityObs('hr', VITAL_CODES.pulse, 88, '/min'),
      quantityObs('rr', VITAL_CODES.respRate, 18, '/min'),
      {
        resourceType: 'Observation',
        id: 'bp',
        status: 'final',
        code: { coding: [{ system: LOINC, code: VITAL_CODES.bpPanel }] },
        subject: { reference: 'Patient/p1' },
        effectiveDateTime: at,
        component: [
          {
            code: { coding: [{ system: LOINC, code: VITAL_CODES.systolicBp }] },
            valueQuantity: { value: 120, code: 'mm[Hg]' },
          },
          {
            code: { coding: [{ system: LOINC, code: VITAL_CODES.diastolicBp }] },
            valueQuantity: { value: 75, code: 'mm[Hg]' },
          },
        ],
      },
      {
        resourceType: 'Observation',
        id: 'c',
        status: 'final',
        code: { coding: [{ system: LOINC, code: VITAL_CODES.consciousness }] },
        subject: { reference: 'Patient/p1' },
        effectiveDateTime: at,
        valueCodeableConcept: { coding: [{ system: ACVPU_SYSTEM, code: 'A' }] },
      },
    ])
    expect(issues).toEqual([])
    expect(byPatient.get('p1')).toEqual([
      {
        at,
        pulse: 88,
        respRate: 18,
        systolicBp: 120,
        diastolicBp: 75,
        consciousness: 'A',
        sources: {
          pulse: 'Observation/hr',
          respRate: 'Observation/rr',
          systolicBp: 'Observation/bp',
          diastolicBp: 'Observation/bp',
          consciousness: 'Observation/c',
        },
      },
    ])
  })

  it('converts Fahrenheit to Celsius', () => {
    const { byPatient } = toVitalSets([quantityObs('t', VITAL_CODES.temperature, 101.3, '[degF]')])
    expect(byPatient.get('p1')?.[0]?.temperature).toBe(38.5)
  })

  it('rejects a value with the wrong unit and reports it', () => {
    const { byPatient, issues } = toVitalSets([quantityObs('hr', VITAL_CODES.pulse, 1.4, 'Hz')])
    expect(byPatient.get('p1')?.[0]?.pulse).toBeUndefined()
    expect(issues).toEqual([{ ref: 'Observation/hr', message: expect.stringContaining('"Hz"') }])
  })

  it('skips observations entered in error', () => {
    const obs = { ...quantityObs('hr', VITAL_CODES.pulse, 88, '/min'), status: 'entered-in-error' }
    expect(toVitalSets([obs]).byPatient.size).toBe(0)
  })

  it('sorts sets from oldest to newest', () => {
    const later = {
      ...quantityObs('b', VITAL_CODES.pulse, 90, '/min'),
      effectiveDateTime: '2026-12-11T12:00:00Z',
    }
    const { byPatient } = toVitalSets([later, quantityObs('a', VITAL_CODES.pulse, 80, '/min')])
    expect(byPatient.get('p1')?.map((s) => s.pulse)).toEqual([80, 90])
  })
})

describe('ageOn', () => {
  it('counts a birthday that has not happened yet this year', () => {
    expect(ageOn('1950-12-20', new Date(2026, 11, 11))).toBe(75)
    expect(ageOn('1950-12-01', new Date(2026, 11, 11))).toBe(76)
  })
  it('returns undefined without a birth date', () => {
    expect(ageOn(undefined, new Date())).toBeUndefined()
  })
})

describe('medicationsDue', () => {
  const request: MedicationRequest = {
    resourceType: 'MedicationRequest',
    id: 'm1',
    status: 'active',
    intent: 'order',
    medicationCodeableConcept: { text: 'Furosemide 40 mg i.v.' },
    subject: { reference: 'Patient/p1' },
    dosageInstruction: [
      { text: 'Twice daily', timing: { repeat: { timeOfDay: ['08:00:00', '16:00:00'] } } },
    ],
  }

  it('lists doses in the window, including after midnight', () => {
    const from = new Date(2026, 11, 11, 6, 0)
    expect(medicationsDue([request], from, 4).map((d) => new Date(d.dueAt).getHours())).toEqual([8])
    const late = new Date(2026, 11, 11, 15, 0)
    expect(
      medicationsDue(
        [{ ...request, dosageInstruction: [{ timing: { repeat: { timeOfDay: ['00:30:00'] } } }] }],
        new Date(2026, 11, 11, 22, 0),
        4,
      ),
    ).toHaveLength(1)
    expect(medicationsDue([request], late, 4)).toHaveLength(1)
  })

  it('ignores stopped orders', () => {
    expect(
      medicationsDue([{ ...request, status: 'stopped' }], new Date(2026, 11, 11, 6), 4),
    ).toEqual([])
  })
})

describe('toOpenTasks', () => {
  const task = (id: string, priority: Task['priority'], status = 'requested'): Task => ({
    resourceType: 'Task',
    id,
    status,
    intent: 'order',
    description: id,
    ...(priority ? { priority } : {}),
  })
  it('keeps open tasks, most urgent first', () => {
    const result = toOpenTasks([
      task('a', 'routine'),
      task('b', 'urgent'),
      task('c', undefined, 'completed'),
    ])
    expect(result.map((t) => t.id)).toEqual(['b', 'a'])
  })
})
