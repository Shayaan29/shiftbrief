import { useTranslation } from 'react-i18next'
import { RiskBadge } from '@/components/RiskBadge'
import { NEWS2_PARAMETERS, type News2Parameter, type News2Result } from '@/domain/news2'
import type { ResourceRef, VitalSet } from '@/domain/types'
import { useFormat } from '@/i18n/format'
import { useSourceProps } from './highlight'

export function News2Breakdown({ set, result }: { set: VitalSet; result: News2Result }) {
  const { t } = useTranslation()
  const fmt = useFormat()

  const valueOf = (p: News2Parameter): { text: string; refs: Array<ResourceRef | undefined> } => {
    switch (p) {
      case 'respRate':
        return {
          text: set.respRate === undefined ? '' : `${set.respRate} ${t('vitals.unit.respRate')}`,
          refs: [set.sources.respRate],
        }
      case 'spo2':
        return { text: set.spo2 === undefined ? '' : `${set.spo2} %`, refs: [set.sources.spo2] }
      case 'airOrOxygen':
        return {
          text:
            set.o2FlowLpm === undefined
              ? ''
              : set.o2FlowLpm > 0
                ? t('vitals.oxygen', { flow: fmt.number(set.o2FlowLpm) })
                : t('vitals.air'),
          refs: [set.sources.o2FlowLpm],
        }
      case 'systolicBp':
        return {
          text:
            set.systolicBp === undefined
              ? ''
              : `${set.systolicBp}${set.diastolicBp ? `/${set.diastolicBp}` : ''} mmHg`,
          refs: [set.sources.systolicBp],
        }
      case 'pulse':
        return {
          text: set.pulse === undefined ? '' : `${set.pulse} ${t('vitals.unit.pulse')}`,
          refs: [set.sources.pulse],
        }
      case 'consciousness':
        return {
          text: set.consciousness ? t(`vitals.acvpu.${set.consciousness}`) : '',
          refs: [set.sources.consciousness],
        }
      case 'temperature':
        return {
          text: set.temperature === undefined ? '' : `${fmt.number(set.temperature, 1)} °C`,
          refs: [set.sources.temperature],
        }
    }
  }

  return (
    <section
      aria-labelledby="news2-heading"
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="news2-heading" className="text-lg font-semibold">
          {t('patient.news2Title')}
        </h2>
        <RiskBadge result={result} />
        {result.scale === 2 && (
          <span className="text-sm text-slate-700">{t('risk.scale2Long')}</span>
        )}
        <span className="text-sm text-slate-600 sm:ml-auto">
          {t('patient.news2At', { time: fmt.dayTime(set.at) })}
        </span>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('patient.news2Title')}</caption>
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-600">
            <th scope="col" className="py-2 font-medium">
              {t('patient.parameter')}
            </th>
            <th scope="col" className="py-2 font-medium">
              {t('patient.value')}
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {t('patient.score')}
            </th>
          </tr>
        </thead>
        <tbody>
          {NEWS2_PARAMETERS.map((p) => (
            <BreakdownRow
              key={p}
              label={t(`vitals.${p}`)}
              {...valueOf(p)}
              score={result.perParameter[p]}
            />
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" colSpan={2} className="pt-2 text-left">
              {t('patient.total')}
            </th>
            <td className="pt-2 text-right">{result.total}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  )
}

function BreakdownRow({
  label,
  text,
  refs,
  score,
}: {
  label: string
  text: string
  refs: Array<ResourceRef | undefined>
  score: number | undefined
}) {
  const { t } = useTranslation()
  const sourceProps = useSourceProps(refs)
  return (
    <tr
      {...sourceProps}
      className="border-b border-slate-100 data-highlighted:bg-yellow-100 data-highlighted:outline-2 data-highlighted:outline-yellow-500"
    >
      <th scope="row" className="py-1.5 text-left font-normal">
        {label}
      </th>
      <td className="py-1.5">
        {text || <span className="text-slate-500 italic">{t('patient.notRecorded')}</span>}
      </td>
      <td
        className={`py-1.5 text-right tabular-nums ${score === 3 ? 'font-bold text-red-800' : score ? 'font-semibold' : ''}`}
      >
        {score ?? '—'}
      </td>
    </tr>
  )
}
