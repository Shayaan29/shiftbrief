import {
  ACVPU_SYSTEM,
  ICD10,
  LOINC,
  NEWS2_FLAG_SYSTEM,
  OBSERVATION_CATEGORY,
  SPO2_SCALE_2_CODE,
  VITAL_CODES,
} from '@/fhir/codes'

/**
 * Generates a synthetic ward as FHIR R4 resources. Names, diagnoses and values are invented.
 * The output is deterministic for a given seed and `now`, so tests and screenshots are stable.
 */

export const WARD_ID = 'ward-7a'
export const WARD_NAME = 'Station 7A – Innere Medizin'

type Json = Record<string, unknown>

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = {
  female: ['Anna', 'Maria', 'Sophie', 'Lena', 'Emma', 'Hannah', 'Ingrid', 'Helga', 'Clara', 'Elif'],
  male: [
    'Lukas',
    'Jonas',
    'Felix',
    'Paul',
    'Karl',
    'Dieter',
    'Jürgen',
    'Wolfgang',
    'Ahmet',
    'Piotr',
  ],
} as const
const LAST = [
  'Müller',
  'Schmidt',
  'Schneider',
  'Fischer',
  'Weber',
  'Meyer',
  'Wagner',
  'Becker',
  'Schulz',
  'Hoffmann',
  'Koch',
  'Richter',
  'Klein',
  'Wolf',
  'Neumann',
  'Schwarz',
  'Zimmermann',
  'Braun',
  'Krüger',
  'Hartmann',
  'Yilmaz',
  'Kaya',
  'Nowak',
  'Lange',
] as const

interface Trend {
  pulse: [number, number]
  respRate: [number, number]
  spo2: [number, number]
  temperature: [number, number]
  systolicBp: [number, number]
  o2FlowLpm: [number, number]
  /** ACVPU for all sets, and optionally a different value for the latest set. */
  consciousness: ['A' | 'C' | 'V', ('A' | 'C' | 'V')?]
}

interface Scenario {
  key: string
  reason: string
  icd10: string
  trend: Trend
  scale2?: boolean
  meds: Array<[string, string, string[]]>
  tasks: Array<[string, 'routine' | 'urgent']>
}

const SCENARIOS: Scenario[] = [
  {
    key: 'stable-pneumonia',
    reason: 'Community-acquired pneumonia, improving',
    icd10: 'J18.9',
    trend: {
      pulse: [92, 78],
      respRate: [20, 16],
      spo2: [94, 97],
      temperature: [38.2, 36.9],
      systolicBp: [122, 128],
      o2FlowLpm: [2, 0],
      consciousness: ['A'],
    },
    meds: [
      ['Ampicillin/Sulbactam 3 g i.v.', 'Every 8 hours', ['06:00', '14:00', '22:00']],
      ['Enoxaparin 40 mg s.c.', 'Once daily', ['18:00']],
    ],
    tasks: [['Mobilise with physiotherapy', 'routine']],
  },
  {
    key: 'urosepsis-deteriorating',
    reason: 'Urinary tract infection, suspected urosepsis',
    icd10: 'N39.0',
    trend: {
      pulse: [86, 124],
      respRate: [17, 25],
      spo2: [97, 93],
      temperature: [37.3, 39.3],
      systolicBp: [130, 96],
      o2FlowLpm: [0, 0],
      consciousness: ['A', 'C'],
    },
    meds: [
      ['Piperacillin/Tazobactam 4.5 g i.v.', 'Every 8 hours', ['06:00', '14:00', '22:00']],
      ['Paracetamol 1 g p.o.', 'Up to 4 times daily', ['06:00', '12:00', '18:00', '00:00']],
    ],
    tasks: [
      ['Blood cultures before next antibiotic dose', 'urgent'],
      ['Repeat lactate in 2 hours', 'urgent'],
      ['Fluid balance chart every 4 hours', 'routine'],
    ],
  },
  {
    key: 'copd-scale2',
    reason: 'COPD exacerbation with hypercapnic respiratory failure',
    icd10: 'J44.1',
    scale2: true,
    trend: {
      pulse: [96, 92],
      respRate: [24, 21],
      spo2: [86, 89],
      temperature: [37.1, 36.8],
      systolicBp: [138, 134],
      o2FlowLpm: [2, 1],
      consciousness: ['A'],
    },
    meds: [
      ['Salbutamol 2.5 mg inhaled', '4 times daily', ['08:00', '12:00', '16:00', '20:00']],
      ['Prednisolone 40 mg p.o.', 'Once daily', ['08:00']],
    ],
    tasks: [['Blood gas check at 20:00', 'routine']],
  },
  {
    key: 'post-op-hip',
    reason: 'Day 1 after total hip replacement',
    icd10: 'M16.1',
    trend: {
      pulse: [98, 94],
      respRate: [18, 17],
      spo2: [95, 96],
      temperature: [37.6, 37.4],
      systolicBp: [108, 112],
      o2FlowLpm: [0, 0],
      consciousness: ['A'],
    },
    meds: [
      ['Metamizole 1 g i.v.', 'Every 6 hours', ['06:00', '12:00', '18:00', '00:00']],
      ['Enoxaparin 40 mg s.c.', 'Once daily', ['18:00']],
    ],
    tasks: [
      ['Wound check and dressing change', 'routine'],
      ['Mobilise with physiotherapy', 'routine'],
    ],
  },
  {
    key: 'heart-failure',
    reason: 'Acute decompensated heart failure',
    icd10: 'I50.0',
    trend: {
      pulse: [104, 92],
      respRate: [24, 21],
      spo2: [91, 94],
      temperature: [36.7, 36.8],
      systolicBp: [146, 132],
      o2FlowLpm: [3, 2],
      consciousness: ['A'],
    },
    meds: [
      ['Furosemide 40 mg i.v.', 'Twice daily', ['08:00', '16:00']],
      ['Bisoprolol 2.5 mg p.o.', 'Once daily', ['08:00']],
    ],
    tasks: [
      ['Daily weight before breakfast', 'routine'],
      ['Fluid balance chart every 4 hours', 'routine'],
    ],
  },
  {
    key: 'stroke',
    reason: 'Ischaemic stroke, left MCA territory',
    icd10: 'I63.9',
    trend: {
      pulse: [72, 76],
      respRate: [16, 16],
      spo2: [96, 96],
      temperature: [36.8, 37.0],
      systolicBp: [168, 158],
      o2FlowLpm: [0, 0],
      consciousness: ['C'],
    },
    meds: [
      ['Acetylsalicylic acid 100 mg p.o.', 'Once daily', ['08:00']],
      ['Atorvastatin 40 mg p.o.', 'Once daily', ['20:00']],
    ],
    tasks: [
      ['Neuro observations every 2 hours', 'urgent'],
      ['Swallow screen before any oral intake', 'urgent'],
    ],
  },
  {
    key: 'diabetic-foot',
    reason: 'Diabetic foot ulcer, right hallux',
    icd10: 'E11.5',
    trend: {
      pulse: [78, 76],
      respRate: [15, 15],
      spo2: [97, 97],
      temperature: [37.0, 36.8],
      systolicBp: [134, 130],
      o2FlowLpm: [0, 0],
      consciousness: ['A'],
    },
    meds: [
      ['Insulin glargine 20 units s.c.', 'Once daily', ['22:00']],
      ['Clindamycin 600 mg p.o.', 'Every 8 hours', ['06:00', '14:00', '22:00']],
    ],
    tasks: [['Blood glucose before meals', 'routine']],
  },
  {
    key: 'gi-bleed',
    reason: 'Upper gastrointestinal bleed',
    icd10: 'K92.2',
    trend: {
      pulse: [102, 114],
      respRate: [19, 21],
      spo2: [96, 95],
      temperature: [36.6, 36.5],
      systolicBp: [108, 98],
      o2FlowLpm: [0, 0],
      consciousness: ['A'],
    },
    meds: [['Pantoprazole 40 mg i.v.', 'Twice daily', ['08:00', '20:00']]],
    tasks: [
      ['Crossmatch 2 units, check Hb at 18:00', 'urgent'],
      ['Nil by mouth until endoscopy', 'routine'],
    ],
  },
]

/** Scenario order for the first patients. After that the generator picks at random. */
const SCENARIO_PLAN = [0, 1, 2, 3, 4, 5, 6, 7, 0, 3, 6, 0, 4, 6, 3, 0, 6, 7, 0, 3]

const SET_INTERVAL_H = 4
const SET_COUNT = 12

export interface FixtureOptions {
  now: Date
  patientCount?: number
  seed?: number
}

export function createWardFixture({ now, patientCount = 20, seed = 7 }: FixtureOptions): Json[] {
  const rand = mulberry32(seed)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T
  const noise = (scale: number) => (rand() - 0.5) * 2 * scale
  const resources: Json[] = []
  const wardRef = { reference: `Location/${WARD_ID}`, display: WARD_NAME }
  const vitalsCategory = [
    { coding: [{ system: OBSERVATION_CATEGORY, code: 'vital-signs', display: 'Vital Signs' }] },
  ]

  resources.push({ resourceType: 'Location', id: WARD_ID, name: WARD_NAME, mode: 'instance' })

  const anchor = new Date(now)
  anchor.setMinutes(0, 0, 0)

  for (let i = 0; i < patientCount; i++) {
    const n = i + 1
    const scenario =
      SCENARIOS[(SCENARIO_PLAN[i] ?? Math.floor(rand() * SCENARIOS.length)) % SCENARIOS.length] ??
      SCENARIOS[0]
    if (!scenario) throw new Error('No scenarios defined')
    const gender = rand() < 0.5 ? 'female' : 'male'
    const age = 38 + Math.floor(rand() * 52)
    const birth = new Date(now)
    birth.setFullYear(now.getFullYear() - age, Math.floor(rand() * 12), 1 + Math.floor(rand() * 27))

    const patientId = `pat-${n}`
    const encounterId = `enc-${n}`
    const bedId = `bed-${n}`
    const patientRef = { reference: `Patient/${patientId}` }
    const encounterRef = { reference: `Encounter/${encounterId}` }

    resources.push({
      resourceType: 'Patient',
      id: patientId,
      name: [{ use: 'official', family: pick(LAST), given: [pick(FIRST[gender])] }],
      gender,
      birthDate: birth.toISOString().slice(0, 10),
    })
    resources.push({
      resourceType: 'Location',
      id: bedId,
      name: `Bett ${n}`,
      partOf: wardRef,
    })
    const admitted = new Date(anchor.getTime() - (2 + Math.floor(rand() * 6)) * 86_400_000)
    resources.push({
      resourceType: 'Encounter',
      id: encounterId,
      status: 'in-progress',
      class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'IMP' },
      subject: patientRef,
      period: { start: admitted.toISOString() },
      location: [
        { location: wardRef },
        { location: { reference: `Location/${bedId}`, display: `Bett ${n}` } },
      ],
      reasonCode: [{ coding: [{ system: ICD10, code: scenario.icd10 }], text: scenario.reason }],
    })

    if (scenario.scale2) {
      resources.push({
        resourceType: 'Flag',
        id: `flag-${n}`,
        status: 'active',
        code: {
          coding: [{ system: NEWS2_FLAG_SYSTEM, code: SPO2_SCALE_2_CODE }],
          text: 'Use NEWS2 SpO2 Scale 2 (target 88–92%)',
        },
        subject: patientRef,
        encounter: encounterRef,
      })
    }

    // Each patient's rounds start at a slightly different minute, like a real ward.
    const offsetMin = Math.floor(rand() * 40)
    for (let s = 0; s < SET_COUNT; s++) {
      const t = s / (SET_COUNT - 1)
      const isLatest = s === SET_COUNT - 1
      const at = new Date(
        anchor.getTime() - (SET_COUNT - 1 - s) * SET_INTERVAL_H * 3_600_000 - offsetMin * 60_000,
      ).toISOString()
      const lerp = ([a, b]: [number, number]) => a + (b - a) * t
      const base = {
        resourceType: 'Observation',
        status: 'final',
        category: vitalsCategory,
        subject: patientRef,
        encounter: encounterRef,
        effectiveDateTime: at,
      }
      const id = (k: string) => `obs-${n}-${s}-${k}`
      const quantity = (
        k: string,
        code: string,
        display: string,
        value: number,
        unit: string,
        ucum: string,
      ) =>
        resources.push({
          ...base,
          id: id(k),
          code: { coding: [{ system: LOINC, code, display }], text: display },
          valueQuantity: { value, unit, system: 'http://unitsofmeasure.org', code: ucum },
        })

      const tr = scenario.trend
      quantity(
        'hr',
        VITAL_CODES.pulse,
        'Heart rate',
        Math.round(lerp(tr.pulse) + noise(3)),
        'beats/minute',
        '/min',
      )
      quantity(
        'rr',
        VITAL_CODES.respRate,
        'Respiratory rate',
        Math.round(lerp(tr.respRate) + noise(1)),
        'breaths/minute',
        '/min',
      )
      quantity(
        'spo2',
        VITAL_CODES.spo2,
        'Oxygen saturation',
        Math.min(100, Math.round(lerp(tr.spo2) + noise(1))),
        '%',
        '%',
      )
      // Patient 5 has no temperature in the latest round, to show how missing data is handled.
      if (!(isLatest && n === 5)) {
        quantity(
          'temp',
          VITAL_CODES.temperature,
          'Body temperature',
          Math.round((lerp(tr.temperature) + noise(0.2)) * 10) / 10,
          '°C',
          'Cel',
        )
      }
      const flow = Math.round(lerp(tr.o2FlowLpm))
      quantity('o2', VITAL_CODES.o2Flow, 'Inhaled oxygen flow rate', flow, 'L/min', 'L/min')

      const sbp = Math.round(lerp(tr.systolicBp) + noise(4))
      resources.push({
        ...base,
        id: id('bp'),
        code: {
          coding: [{ system: LOINC, code: VITAL_CODES.bpPanel, display: 'Blood pressure panel' }],
          text: 'Blood pressure',
        },
        component: [
          {
            code: { coding: [{ system: LOINC, code: VITAL_CODES.systolicBp }] },
            valueQuantity: {
              value: sbp,
              unit: 'mmHg',
              system: 'http://unitsofmeasure.org',
              code: 'mm[Hg]',
            },
          },
          {
            code: { coding: [{ system: LOINC, code: VITAL_CODES.diastolicBp }] },
            valueQuantity: {
              value: Math.round(sbp * 0.6 + noise(4)),
              unit: 'mmHg',
              system: 'http://unitsofmeasure.org',
              code: 'mm[Hg]',
            },
          },
        ],
      })

      const acvpu = isLatest && tr.consciousness[1] ? tr.consciousness[1] : tr.consciousness[0]
      resources.push({
        ...base,
        id: id('acvpu'),
        code: {
          coding: [
            { system: LOINC, code: VITAL_CODES.consciousness, display: 'Level of responsiveness' },
          ],
          text: 'ACVPU',
        },
        valueCodeableConcept: { coding: [{ system: ACVPU_SYSTEM, code: acvpu }] },
      })
    }

    scenario.meds.forEach(([name, text, times], m) => {
      resources.push({
        resourceType: 'MedicationRequest',
        id: `med-${n}-${m}`,
        status: 'active',
        intent: 'order',
        medicationCodeableConcept: { text: name },
        subject: patientRef,
        encounter: encounterRef,
        dosageInstruction: [
          { text, timing: { repeat: { timeOfDay: times.map((x) => `${x}:00`) } } },
        ],
      })
    })

    scenario.tasks.forEach(([description, priority], k) => {
      resources.push({
        resourceType: 'Task',
        id: `task-${n}-${k}`,
        status: 'requested',
        intent: 'order',
        priority,
        description,
        for: patientRef,
        encounter: encounterRef,
        authoredOn: new Date(anchor.getTime() - 3_600_000 * (k + 1)).toISOString(),
      })
    })
  }

  return resources
}
