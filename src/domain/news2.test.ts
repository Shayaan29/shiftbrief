import {
  news2,
  news2ForSet,
  RISK_ORDER,
  scoreAirOrOxygen,
  scoreConsciousness,
  scorePulse,
  scoreRespRate,
  scoreSpo2Scale1,
  scoreSpo2Scale2,
  scoreSystolicBp,
  scoreTemperature,
} from './news2'

// Each row: value → expected score, taken from RCP NEWS2 Chart 1 at every band boundary.

describe('respiration rate', () => {
  it.each([
    [0, 3],
    [8, 3],
    [9, 1],
    [11, 1],
    [12, 0],
    [20, 0],
    [21, 2],
    [24, 2],
    [25, 3],
    [40, 3],
  ])('%d breaths/min scores %d', (v, s) => expect(scoreRespRate(v)).toBe(s))
})

describe('SpO2 scale 1', () => {
  it.each([
    [80, 3],
    [91, 3],
    [92, 2],
    [93, 2],
    [94, 1],
    [95, 1],
    [96, 0],
    [100, 0],
  ])('%d%% scores %d', (v, s) => expect(scoreSpo2Scale1(v)).toBe(s))
})

describe('SpO2 scale 2', () => {
  it.each([
    [83, false, 3],
    [84, false, 2],
    [85, false, 2],
    [86, false, 1],
    [87, false, 1],
    [88, false, 0],
    [92, false, 0],
    [93, false, 0],
    [97, false, 0],
    [88, true, 0],
    [92, true, 0],
    [93, true, 1],
    [94, true, 1],
    [95, true, 2],
    [96, true, 2],
    [97, true, 3],
    [100, true, 3],
  ])('%d%% (on oxygen: %s) scores %d', (v, o2, s) => expect(scoreSpo2Scale2(v, o2)).toBe(s))
})

describe('air or oxygen', () => {
  it('scores 2 on oxygen and 0 on air', () => {
    expect(scoreAirOrOxygen(true)).toBe(2)
    expect(scoreAirOrOxygen(false)).toBe(0)
  })
})

describe('systolic blood pressure', () => {
  it.each([
    [60, 3],
    [90, 3],
    [91, 2],
    [100, 2],
    [101, 1],
    [110, 1],
    [111, 0],
    [219, 0],
    [220, 3],
  ])('%d mmHg scores %d', (v, s) => expect(scoreSystolicBp(v)).toBe(s))
})

describe('pulse', () => {
  it.each([
    [30, 3],
    [40, 3],
    [41, 1],
    [50, 1],
    [51, 0],
    [90, 0],
    [91, 1],
    [110, 1],
    [111, 2],
    [130, 2],
    [131, 3],
    [180, 3],
  ])('%d/min scores %d', (v, s) => expect(scorePulse(v)).toBe(s))
})

describe('consciousness (ACVPU)', () => {
  it.each([
    ['A', 0],
    ['C', 3],
    ['V', 3],
    ['P', 3],
    ['U', 3],
  ] as const)('%s scores %d', (v, s) => expect(scoreConsciousness(v)).toBe(s))
})

describe('temperature', () => {
  it.each([
    [34.0, 3],
    [35.0, 3],
    [35.04, 3],
    [35.1, 1],
    [36.0, 1],
    [36.1, 0],
    [38.0, 0],
    [38.1, 1],
    [39.0, 1],
    [39.1, 2],
    [41.0, 2],
  ])('%d °C scores %d', (v, s) => expect(scoreTemperature(v)).toBe(s))
})

describe('rounding before scoring', () => {
  it('rounds to the charted precision', () => {
    expect(scoreRespRate(20.4)).toBe(0)
    expect(scoreRespRate(20.5)).toBe(2)
    expect(scoreTemperature(38.04)).toBe(0)
    expect(scoreTemperature(38.05)).toBe(1)
  })
})

const normal = {
  respRate: 16,
  spo2: 97,
  o2FlowLpm: 0,
  systolicBp: 125,
  pulse: 72,
  consciousness: 'A' as const,
  temperature: 36.8,
}

describe('news2 total and risk band', () => {
  it('scores a healthy set as 0, low risk', () => {
    expect(news2(normal)).toEqual({
      total: 0,
      perParameter: {
        respRate: 0,
        spo2: 0,
        airOrOxygen: 0,
        systolicBp: 0,
        pulse: 0,
        consciousness: 0,
        temperature: 0,
      },
      missing: [],
      riskBand: 'low',
      scale: 1,
    })
  })

  it('gives low-medium when one parameter scores 3, even with a low total', () => {
    const r = news2({ ...normal, consciousness: 'C' })
    expect(r.total).toBe(3)
    expect(r.riskBand).toBe('low-medium')
  })

  it('gives low for a total of 4 made of smaller scores', () => {
    const r = news2({ ...normal, respRate: 22, o2FlowLpm: 2 })
    expect(r.total).toBe(4)
    expect(r.riskBand).toBe('low')
  })

  it.each([
    [{ respRate: 22, o2FlowLpm: 2, pulse: 95 }, 5, 'medium'],
    [{ respRate: 22, o2FlowLpm: 2, pulse: 115 }, 6, 'medium'],
    [{ respRate: 22, o2FlowLpm: 2, pulse: 115, temperature: 38.5 }, 7, 'high'],
  ] as const)('total %#: %o', (change, total, band) => {
    const r = news2({ ...normal, ...change })
    expect(r.total).toBe(total)
    expect(r.riskBand).toBe(band)
  })

  it('reports missing parameters and gives no band', () => {
    const { temperature: _t, ...noTemp } = normal
    const r = news2(noTemp)
    expect(r.missing).toEqual(['temperature'])
    expect(r.riskBand).toBe('incomplete')
    expect(r.total).toBe(0)
  })

  it('treats unknown oxygen status as missing', () => {
    const { o2FlowLpm: _o, ...noO2 } = normal
    expect(news2(noO2).missing).toEqual(['airOrOxygen'])
  })

  it('uses scale 2 for a COPD patient on target', () => {
    const copd = { ...normal, spo2: 89, o2FlowLpm: 1 }
    expect(news2(copd, { scale2: true }).perParameter.spo2).toBe(0)
    expect(news2(copd).perParameter.spo2).toBe(3)
    expect(news2(copd, { scale2: true }).scale).toBe(2)
  })

  it('cannot score scale 2 above 92% without knowing oxygen status', () => {
    const { o2FlowLpm: _o, ...noO2 } = normal
    const r = news2({ ...noO2, spo2: 95 }, { scale2: true })
    expect(r.missing).toEqual(['spo2', 'airOrOxygen'])
  })

  it('can score scale 2 at 92% or below without oxygen status', () => {
    const { o2FlowLpm: _o, ...noO2 } = normal
    expect(news2({ ...noO2, spo2: 85 }, { scale2: true }).perParameter.spo2).toBe(2)
  })
})

describe('RISK_ORDER', () => {
  it('sorts sickest first and incomplete above low', () => {
    const bands = ['low', 'incomplete', 'high', 'low-medium', 'medium'] as const
    expect([...bands].sort((a, b) => RISK_ORDER[a] - RISK_ORDER[b])).toEqual([
      'high',
      'medium',
      'low-medium',
      'incomplete',
      'low',
    ])
  })
})

describe('news2ForSet', () => {
  it('scores a VitalSet with its scale', () => {
    const set = { at: '2026-12-11T08:00:00Z', sources: {}, ...normal, spo2: 95, o2FlowLpm: 2 }
    expect(news2ForSet(set, true).perParameter.spo2).toBe(2)
    expect(news2ForSet(set, false).perParameter.spo2).toBe(1)
  })
})

describe('empty input', () => {
  it('lists every parameter as missing', () => {
    const r = news2({})
    expect(r.missing).toEqual([
      'respRate',
      'spo2',
      'airOrOxygen',
      'systolicBp',
      'pulse',
      'consciousness',
      'temperature',
    ])
    expect(r).toMatchObject({ total: 0, riskBand: 'incomplete', perParameter: {} })
  })
})
