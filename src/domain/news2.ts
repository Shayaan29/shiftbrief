import type { Consciousness, VitalSet } from './types'

/**
 * National Early Warning Score 2 (NEWS2).
 *
 * Source: Royal College of Physicians. National Early Warning Score (NEWS) 2: Standardising the
 * assessment of acute-illness severity in the NHS. Updated report of a working party. London:
 * RCP, 2017. Chart 1 (scoring) and Chart 2 (clinical response thresholds).
 *
 * Values are rounded the way they are charted (whole numbers, temperature to 0.1 °C) before
 * scoring, so 35.04 °C scores like 35.0 °C.
 */

export type News2Parameter =
  'respRate' | 'spo2' | 'airOrOxygen' | 'systolicBp' | 'pulse' | 'consciousness' | 'temperature'

export const NEWS2_PARAMETERS: readonly News2Parameter[] = [
  'respRate',
  'spo2',
  'airOrOxygen',
  'systolicBp',
  'pulse',
  'consciousness',
  'temperature',
]

/**
 * - `low`: total 0–4 with no single parameter scoring 3
 * - `low-medium`: total 0–4 but one parameter scored 3 (urgent ward-based response)
 * - `medium`: total 5–6
 * - `high`: total 7 or more
 * - `incomplete`: at least one parameter was not recorded, so no band is given
 */
export type RiskBand = 'low' | 'low-medium' | 'medium' | 'high' | 'incomplete'

export interface News2Result {
  /** Sum of the parameters that were recorded. */
  total: number
  perParameter: Partial<Record<News2Parameter, number>>
  missing: News2Parameter[]
  riskBand: RiskBand
  scale: 1 | 2
}

export interface News2Input {
  respRate?: number | undefined
  spo2?: number | undefined
  /** Supplemental oxygen flow. 0 means room air. Undefined means not recorded. */
  o2FlowLpm?: number | undefined
  systolicBp?: number | undefined
  pulse?: number | undefined
  consciousness?: Consciousness | undefined
  temperature?: number | undefined
}

const whole = (v: number) => Math.round(v)
const oneDecimal = (v: number) => Math.round(v * 10) / 10

export function scoreRespRate(raw: number): number {
  const v = whole(raw)
  if (v <= 8) return 3
  if (v <= 11) return 1
  if (v <= 20) return 0
  if (v <= 24) return 2
  return 3
}

export function scoreSpo2Scale1(raw: number): number {
  const v = whole(raw)
  if (v <= 91) return 3
  if (v <= 93) return 2
  if (v <= 95) return 1
  return 0
}

/**
 * Scale 2 is for patients with hypercapnic respiratory failure whose target is 88–92%. Values of
 * 93% or more score only when the patient is on oxygen; on room air they score 0.
 */
export function scoreSpo2Scale2(raw: number, onOxygen: boolean): number {
  const v = whole(raw)
  if (v <= 83) return 3
  if (v <= 85) return 2
  if (v <= 87) return 1
  if (v <= 92) return 0
  if (!onOxygen) return 0
  if (v <= 94) return 1
  if (v <= 96) return 2
  return 3
}

export function scoreAirOrOxygen(onOxygen: boolean): number {
  return onOxygen ? 2 : 0
}

export function scoreSystolicBp(raw: number): number {
  const v = whole(raw)
  if (v <= 90) return 3
  if (v <= 100) return 2
  if (v <= 110) return 1
  if (v <= 219) return 0
  return 3
}

export function scorePulse(raw: number): number {
  const v = whole(raw)
  if (v <= 40) return 3
  if (v <= 50) return 1
  if (v <= 90) return 0
  if (v <= 110) return 1
  if (v <= 130) return 2
  return 3
}

/** Alert scores 0. New confusion, or response to voice, pain or unresponsive, scores 3. */
export function scoreConsciousness(value: Consciousness): number {
  return value === 'A' ? 0 : 3
}

export function scoreTemperature(raw: number): number {
  const v = oneDecimal(raw)
  if (v <= 35.0) return 3
  if (v <= 36.0) return 1
  if (v <= 38.0) return 0
  if (v <= 39.0) return 1
  return 2
}

export function news2(input: News2Input, options: { scale2?: boolean } = {}): News2Result {
  const scale: 1 | 2 = options.scale2 ? 2 : 1
  const perParameter: Partial<Record<News2Parameter, number>> = {}
  const onOxygen = input.o2FlowLpm === undefined ? undefined : input.o2FlowLpm > 0

  if (input.respRate !== undefined) perParameter.respRate = scoreRespRate(input.respRate)
  if (input.spo2 !== undefined) {
    if (scale === 1) perParameter.spo2 = scoreSpo2Scale1(input.spo2)
    // Scale 2 needs to know about oxygen for values ≥ 93%.
    else if (onOxygen !== undefined || whole(input.spo2) <= 92) {
      perParameter.spo2 = scoreSpo2Scale2(input.spo2, onOxygen ?? false)
    }
  }
  if (onOxygen !== undefined) perParameter.airOrOxygen = scoreAirOrOxygen(onOxygen)
  if (input.systolicBp !== undefined) perParameter.systolicBp = scoreSystolicBp(input.systolicBp)
  if (input.pulse !== undefined) perParameter.pulse = scorePulse(input.pulse)
  if (input.consciousness !== undefined) {
    perParameter.consciousness = scoreConsciousness(input.consciousness)
  }
  if (input.temperature !== undefined) {
    perParameter.temperature = scoreTemperature(input.temperature)
  }

  const missing = NEWS2_PARAMETERS.filter((p) => perParameter[p] === undefined)
  const scores = Object.values(perParameter)
  const total = scores.reduce((sum, s) => sum + s, 0)

  let riskBand: RiskBand
  if (missing.length > 0) riskBand = 'incomplete'
  else if (total >= 7) riskBand = 'high'
  else if (total >= 5) riskBand = 'medium'
  else if (scores.some((s) => s === 3)) riskBand = 'low-medium'
  else riskBand = 'low'

  return { total, perParameter, missing, riskBand, scale }
}

export function news2ForSet(set: VitalSet, scale2: boolean): News2Result {
  return news2(set, { scale2 })
}

/**
 * Sort order for the ward list: sickest first. Incomplete sets rank above `low`, because a
 * missing value on a ward round is itself something the next shift needs to see.
 */
export const RISK_ORDER: Record<RiskBand, number> = {
  high: 0,
  medium: 1,
  'low-medium': 2,
  incomplete: 3,
  low: 4,
}
