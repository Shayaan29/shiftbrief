import {
  news2ForSet,
  NEWS2_PARAMETERS,
  type News2Parameter,
  type News2Result,
  type RiskBand,
} from '@/domain/news2'
import type { ResourceRef, VitalField, VitalSet, WardPatient } from '@/domain/types'
import type { PatientDetail } from '@/fhir/queries'
import type { Severity } from '@/features/handover/model'
import { hhmm } from './sourceIndex'
import type { Draft, DraftSentence } from './types'

/**
 * The rule-based draft. It always works, needs no network and no API key, and every sentence it
 * writes cites the FHIR resources it was built from.
 */

type Lang = 'de' | 'en'

const PARAM_FIELD: Record<News2Parameter, VitalField> = {
  respRate: 'respRate',
  spo2: 'spo2',
  airOrOxygen: 'o2FlowLpm',
  systolicBp: 'systolicBp',
  pulse: 'pulse',
  consciousness: 'consciousness',
  temperature: 'temperature',
}

const NAMES: Record<Lang, Record<News2Parameter, string>> = {
  en: {
    respRate: 'Respiration rate',
    spo2: 'SpO2',
    airOrOxygen: 'Oxygen',
    systolicBp: 'Systolic BP',
    pulse: 'Pulse',
    consciousness: 'Consciousness',
    temperature: 'Temperature',
  },
  de: {
    respRate: 'Atemfrequenz',
    spo2: 'SpO2',
    airOrOxygen: 'Sauerstoff',
    systolicBp: 'Systolischer RR',
    pulse: 'Puls',
    consciousness: 'Bewusstsein',
    temperature: 'Temperatur',
  },
}

const BAND: Record<Lang, Record<RiskBand, string>> = {
  en: {
    high: 'high risk',
    medium: 'medium risk',
    'low-medium': 'low–medium risk',
    low: 'low risk',
    incomplete: 'incomplete',
  },
  de: {
    high: 'hohes Risiko',
    medium: 'mittleres Risiko',
    'low-medium': 'niedrig–mittleres Risiko',
    low: 'niedriges Risiko',
    incomplete: 'unvollständig',
  },
}

const ACVPU: Record<Lang, Record<string, string>> = {
  en: {
    A: 'alert',
    C: 'newly confused',
    V: 'responds to voice',
    P: 'responds to pain',
    U: 'unresponsive',
  },
  de: {
    A: 'wach',
    C: 'neu verwirrt',
    V: 'reagiert auf Ansprache',
    P: 'reagiert auf Schmerz',
    U: 'reagiert nicht',
  },
}

const WEEKDAY: Record<Lang, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
}

function valueText(set: VitalSet, p: News2Parameter, lang: Lang): string {
  const de = lang === 'de'
  const num = (n: number, digits = 0) =>
    de ? n.toFixed(digits).replace('.', ',') : n.toFixed(digits)
  switch (p) {
    case 'respRate':
      return `${set.respRate}/min`
    case 'spo2':
      return `${set.spo2} %`
    case 'airOrOxygen':
      return set.o2FlowLpm && set.o2FlowLpm > 0
        ? `${num(set.o2FlowLpm)} L/min`
        : de
          ? 'Raumluft'
          : 'room air'
    case 'systolicBp':
      return `${set.systolicBp} mmHg`
    case 'pulse':
      return `${set.pulse}/min`
    case 'consciousness':
      return ACVPU[lang][set.consciousness ?? 'A'] ?? ''
    case 'temperature':
      return `${num(set.temperature ?? 0, 1)} °C`
  }
}

function refsOf(set: VitalSet): ResourceRef[] {
  return [...new Set(Object.values(set.sources))]
}

function refOf(set: VitalSet, p: News2Parameter): ResourceRef[] {
  const ref = set.sources[PARAM_FIELD[p]]
  return ref ? [ref] : []
}

export function suggestSeverity(
  latest: News2Result | undefined,
  earlier: News2Result | undefined,
): Severity {
  if (!latest) return 'watcher'
  if (latest.riskBand === 'high' || latest.riskBand === 'medium') return 'unstable'
  if (latest.riskBand === 'low-medium' || latest.riskBand === 'incomplete') return 'watcher'
  if (earlier && earlier.riskBand !== 'incomplete' && latest.total - earlier.total >= 2)
    return 'watcher'
  return 'stable'
}

export function buildRuleDraft(patient: WardPatient, detail: PatientDetail, lang: Lang): Draft {
  const de = lang === 'de'
  const sets = detail.vitals
  const latest = sets[sets.length - 1]
  // Compare with the round about 12 hours earlier (three 4-hourly rounds back).
  const earlier = sets.length > 1 ? sets[Math.max(0, sets.length - 4)] : undefined
  const scoreNow = latest ? news2ForSet(latest, detail.onScale2) : undefined
  const scoreBefore = earlier ? news2ForSet(earlier, detail.onScale2) : undefined
  const severity = suggestSeverity(scoreNow, scoreBefore)
  const patientRef: ResourceRef = `Patient/${patient.patientId}`
  const encounterRef: ResourceRef = `Encounter/${patient.encounterId}`

  // Illness severity
  const severitySentences: DraftSentence[] = []
  if (latest && scoreNow && scoreNow.riskBand !== 'incomplete') {
    const trend =
      earlier &&
      scoreBefore &&
      scoreBefore.riskBand !== 'incomplete' &&
      scoreBefore.total !== scoreNow.total
        ? de
          ? `, ${scoreNow.total > scoreBefore.total ? 'gestiegen' : 'gesunken'} von ${scoreBefore.total} um ${hhmm(earlier.at)}`
          : `, ${scoreNow.total > scoreBefore.total ? 'up' : 'down'} from ${scoreBefore.total} at ${hhmm(earlier.at)}`
        : ''
    severitySentences.push({
      text: de
        ? `NEWS2 ist ${scoreNow.total} (${BAND.de[scoreNow.riskBand]}) um ${hhmm(latest.at)}${trend}.`
        : `NEWS2 is ${scoreNow.total} (${BAND.en[scoreNow.riskBand]}) at ${hhmm(latest.at)}${trend}.`,
      sources: [...refsOf(latest), ...(trend && earlier ? refsOf(earlier) : [])],
    })
  }

  // Patient summary
  const summary: DraftSentence[] = []
  const admittedDay = patient.admittedAt
    ? WEEKDAY[lang][new Date(patient.admittedAt).getDay()]
    : undefined
  summary.push({
    text: de
      ? `${patient.age ?? '?'} Jahre, aufgenommen${admittedDay ? ` am ${admittedDay}` : ''} mit: ${patient.reason ?? 'unbekannt'}.`
      : `${patient.age ?? '?'} years old, admitted${admittedDay ? ` on ${admittedDay}` : ''} with ${patient.reason ?? 'unknown reason'}.`,
    sources: [patientRef, encounterRef],
  })
  if (latest && scoreNow) {
    for (const p of NEWS2_PARAMETERS) {
      const score = scoreNow.perParameter[p]
      if (!score) continue
      const field = PARAM_FIELD[p]
      const before =
        earlier &&
        earlier !== latest &&
        earlier[field] !== undefined &&
        earlier[field] !== latest[field]
          ? earlier
          : undefined
      const name = NAMES[lang][p]
      const was = before
        ? de
          ? `, vorher ${valueText(before, p, lang)} um ${hhmm(before.at)}`
          : `, was ${valueText(before, p, lang)} at ${hhmm(before.at)}`
        : ''
      summary.push({
        text: de
          ? `${name} ${valueText(latest, p, lang)} (NEWS2-Punkte ${score})${was}.`
          : `${name} ${valueText(latest, p, lang)} (NEWS2 score ${score})${was}.`,
        sources: [...refOf(latest, p), ...(before ? refOf(before, p) : [])],
      })
    }
  }

  // Action list
  const actions: DraftSentence[] = []
  if (latest && scoreNow && scoreNow.missing.length > 0) {
    const missing = scoreNow.missing.map((p) => NAMES[lang][p]).join(', ')
    actions.push({
      text: de
        ? `${missing} fehlt in der Messung von ${hhmm(latest.at)}: nachmessen.`
        : `${missing} missing from the ${hhmm(latest.at)} observations: record it.`,
      sources: refsOf(latest),
    })
  }
  if (latest && scoreNow && (scoreNow.riskBand === 'high' || scoreNow.riskBand === 'medium')) {
    actions.push({
      text: de
        ? 'Vitalwerte mindestens stündlich messen und ärztlichen Dienst informieren.'
        : 'Repeat observations at least hourly and inform the doctor on call.',
      sources: refsOf(latest),
    })
  }
  for (const task of detail.tasks) {
    actions.push({ text: `${task.description}.`.replace(/\.\.$/, '.'), sources: [task.ref] })
  }
  for (const med of detail.medicationsDue) {
    actions.push({
      text: de
        ? `${med.name} um ${hhmm(med.dueAt)} geben.`
        : `Give ${med.name} at ${hhmm(med.dueAt)}.`,
      sources: [med.ref],
    })
  }

  // Situation awareness and contingency
  const awareness: DraftSentence[] = []
  if (latest && scoreNow) {
    const band = scoreNow.riskBand
    const text =
      band === 'high'
        ? de
          ? 'NEWS2 ist 7 oder höher: kontinuierliche Überwachung und Notfallteam hinzuziehen.'
          : 'NEWS2 is 7 or more: keep continuous monitoring and involve the emergency response team.'
        : band === 'medium'
          ? de
            ? 'Wenn NEWS2 auf 7 oder mehr steigt, Notfallteam rufen.'
            : 'If NEWS2 reaches 7 or more, call the emergency response team.'
          : band === 'low-medium'
            ? de
              ? 'Ein Parameter hat 3 Punkte: dringende ärztliche Beurteilung anfordern.'
              : 'One parameter scores 3: ask for an urgent review by a doctor.'
            : de
              ? 'Wenn NEWS2 auf 5 oder mehr steigt, ärztlichen Dienst dringend informieren.'
              : 'If NEWS2 reaches 5 or more, inform the doctor urgently.'
    awareness.push({ text, sources: refsOf(latest) })

    if (earlier && scoreBefore && earlier !== latest) {
      for (const p of NEWS2_PARAMETERS) {
        const now = scoreNow.perParameter[p]
        const before = scoreBefore.perParameter[p]
        if (now === undefined || before === undefined || now <= before) continue
        awareness.push({
          text: de
            ? `${NAMES.de[p]} verschlechtert sich: ${valueText(latest, p, lang)} jetzt, ${valueText(earlier, p, lang)} um ${hhmm(earlier.at)}.`
            : `${NAMES.en[p]} is getting worse: ${valueText(latest, p, lang)} now, ${valueText(earlier, p, lang)} at ${hhmm(earlier.at)}.`,
          sources: [...refOf(latest, p), ...refOf(earlier, p)],
        })
      }
    }
  }
  if (detail.scale2Ref) {
    awareness.push({
      text: de
        ? 'Ziel-SpO2 88–92 % (Skala 2): Sauerstoff nicht erhöhen, nur um höhere Werte zu erreichen.'
        : 'Target SpO2 is 88–92% (scale 2): do not raise oxygen just to reach higher saturations.',
      sources: [detail.scale2Ref],
    })
  }

  return {
    engine: 'rules',
    suggestedSeverity: severity,
    sections: [
      { section: 'illnessSeverity', sentences: severitySentences },
      { section: 'patientSummary', sentences: summary },
      { section: 'actions', sentences: actions },
      { section: 'situationAwareness', sentences: awareness },
    ],
  }
}
