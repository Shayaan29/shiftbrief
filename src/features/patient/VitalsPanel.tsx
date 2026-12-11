import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { news2ForSet } from '@/domain/news2'
import type { VitalSet } from '@/domain/types'
import { useFormat } from '@/i18n/format'
import { useHighlight, useSourceProps } from './highlight'

type ChartField = 'respRate' | 'spo2' | 'pulse' | 'systolicBp' | 'temperature'

/** The range that scores 0 on NEWS2 scale 1, shaded behind each chart. */
const NORMAL: Record<ChartField, [number, number]> = {
  respRate: [12, 20],
  spo2: [96, 100],
  pulse: [51, 90],
  systolicBp: [111, 219],
  temperature: [36.1, 38.0],
}
const DOMAIN: Record<ChartField, [number, number]> = {
  respRate: [5, 35],
  spo2: [80, 100],
  pulse: [35, 150],
  systolicBp: [70, 200],
  temperature: [34.5, 40.5],
}
const FIELDS: ChartField[] = ['pulse', 'respRate', 'spo2', 'systolicBp', 'temperature']

export function VitalsPanel({ sets, scale2 }: { sets: VitalSet[]; scale2: boolean }) {
  const { t } = useTranslation()
  const { revealCount } = useHighlight()
  const tableId = useId()
  // The user's last choice wins, unless a citation to an observation was clicked after it:
  // then the table opens so the cited value can be shown.
  const [choice, setChoice] = useState({ open: false, atReveal: 0 })
  const showTable = revealCount > choice.atReveal ? true : choice.open
  const setShowTable = (open: boolean) => setChoice({ open, atReveal: revealCount })

  return (
    <section
      aria-labelledby="vitals-heading"
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="vitals-heading" className="text-lg font-semibold">
          {t('patient.vitalsTitle')}
        </h2>
        <button
          type="button"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable(!showTable)}
          className="ml-auto min-h-11 rounded-md border border-slate-300 px-3 text-sm font-medium hover:bg-slate-100"
        >
          {showTable ? t('patient.hideTable') : t('patient.showTable')}
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {FIELDS.map((field) => (
          <VitalChart key={field} field={field} sets={sets} scale2={scale2} />
        ))}
      </div>
      <div id={tableId} hidden={!showTable} className="mt-4 overflow-x-auto">
        {showTable && <VitalsTable sets={sets} scale2={scale2} />}
      </div>
    </section>
  )
}

function VitalChart({
  field,
  sets,
  scale2,
}: {
  field: ChartField
  sets: VitalSet[]
  scale2: boolean
}) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const data = sets
    .filter((s) => s[field] !== undefined)
    .map((s) => ({ at: Date.parse(s.at), value: s[field] as number }))
  const latest = data[data.length - 1]
  const unit = t(`vitals.unit.${field}`)
  const [lo, hi] = field === 'spo2' && scale2 ? ([88, 92] as [number, number]) : NORMAL[field]
  const summary = latest
    ? `${t(`vitals.${field}`)}: ${fmt.number(latest.value, field === 'temperature' ? 1 : 0)} ${unit}`
    : `${t(`vitals.${field}`)}: ${t('patient.notRecorded')}`

  return (
    <figure className="rounded-md border border-slate-100 p-2">
      <figcaption className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-medium">{t(`vitals.${field}`)}</span>
        <span className="tabular-nums text-slate-700">
          {latest ? `${fmt.number(latest.value, field === 'temperature' ? 1 : 0)} ${unit}` : '—'}
        </span>
      </figcaption>
      <p className="sr-only">{summary}</p>
      <div aria-hidden="true" className="h-32">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 300, height: 128 }}
        >
          <LineChart
            accessibilityLayer={false}
            data={data}
            margin={{ top: 4, right: 8, bottom: 0, left: -20 }}
          >
            <ReferenceArea y1={lo} y2={hi} fill="#d1fae5" fillOpacity={0.7} ifOverflow="hidden" />
            <XAxis
              dataKey="at"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(v: number) => fmt.time(new Date(v).toISOString())}
              tick={{ fontSize: 11, fill: '#475569' }}
              minTickGap={24}
            />
            <YAxis
              domain={DOMAIN[field]}
              tick={{ fontSize: 11, fill: '#475569' }}
              width={44}
              allowDataOverflow
            />
            <Tooltip
              labelFormatter={(v) => fmt.dayTime(new Date(Number(v)).toISOString())}
              formatter={(v) => [`${String(v)} ${unit}`, t(`vitals.${field}`)]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#1e3a8a"
              strokeWidth={2}
              dot={{ r: 2.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

function VitalsTable({ sets, scale2 }: { sets: VitalSet[]; scale2: boolean }) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const rows = [...sets].reverse()
  return (
    <table className="w-full min-w-[44rem] text-sm">
      <caption className="sr-only">{t('patient.vitalsTitle')}</caption>
      <thead>
        <tr className="border-b border-slate-200 text-left text-slate-600">
          <th scope="col" className="py-2 font-medium">
            {t('patient.time')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.respRate')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.spo2')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.o2FlowLpm')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.systolicBp')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.pulse')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.consciousness')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('vitals.temperature')}
          </th>
          <th scope="col" className="py-2 text-right font-medium">
            NEWS2
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const score = news2ForSet(s, scale2)
          return (
            <tr key={s.at} className="border-b border-slate-100">
              <th scope="row" className="py-1.5 text-left font-normal whitespace-nowrap">
                {fmt.dayTime(s.at)}
              </th>
              <Cell set={s} field="respRate" text={s.respRate?.toString()} />
              <Cell set={s} field="spo2" text={s.spo2 === undefined ? undefined : `${s.spo2} %`} />
              <Cell
                set={s}
                field="o2FlowLpm"
                text={
                  s.o2FlowLpm === undefined
                    ? undefined
                    : s.o2FlowLpm > 0
                      ? `${fmt.number(s.o2FlowLpm)} L/min`
                      : t('vitals.air')
                }
              />
              <Cell
                set={s}
                field="systolicBp"
                text={
                  s.systolicBp === undefined ? undefined : `${s.systolicBp}/${s.diastolicBp ?? '—'}`
                }
              />
              <Cell set={s} field="pulse" text={s.pulse?.toString()} />
              <Cell set={s} field="consciousness" text={s.consciousness} />
              <Cell
                set={s}
                field="temperature"
                text={s.temperature === undefined ? undefined : fmt.number(s.temperature, 1)}
              />
              <td className="py-1.5 text-right font-semibold tabular-nums">
                {score.riskBand === 'incomplete' ? '?' : score.total}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Cell({
  set,
  field,
  text,
}: {
  set: VitalSet
  field: keyof VitalSet['sources']
  text: string | undefined
}) {
  const sourceProps = useSourceProps([set.sources[field]])
  return (
    <td
      {...sourceProps}
      className="py-1.5 tabular-nums data-highlighted:bg-yellow-100 data-highlighted:outline-2 data-highlighted:outline-yellow-500"
    >
      {text ?? '—'}
    </td>
  )
}
