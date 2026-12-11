import { getRouteApi, Link } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { QueryState } from '@/components/QueryState'
import { RiskBadge } from '@/components/RiskBadge'
import { config } from '@/config'
import { news2ForSet } from '@/domain/news2'
import { usePatientDetail, useWardCensus } from '@/fhir/hooks'
import { DraftPanel } from '@/features/draft/DraftPanel'
import { HandoverPanel } from '@/features/handover/HandoverPanel'
import { useFormat } from '@/i18n/format'
import { HighlightProvider } from './highlight'
import { MedicationsDueList, OpenTasksList } from './MedsAndTasks'
import { News2Breakdown } from './News2Breakdown'
import { VitalsPanel } from './VitalsPanel'

const route = getRouteApi('/patients/$patientId')

export function PatientPage() {
  const { t } = useTranslation()
  const { patientId } = route.useParams()
  const census = useWardCensus(config.wardId)
  const detail = usePatientDetail(patientId)
  const fmt = useFormat()

  return (
    <HighlightProvider>
      <Link
        to="/"
        className="mb-4 inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-blue-800 hover:underline"
      >
        <Icon name="chevronLeft" /> {t('patient.back')}
      </Link>
      <QueryState query={census}>
        {(c) => {
          const patient = c.patients.find((p) => p.patientId === patientId)
          if (!patient) return <p role="alert">{t('patient.notFound')}</p>
          return (
            <>
              <DocumentTitle title={`${patient.name} · ${patient.bed}`} />
              <QueryState query={detail}>
                {(d) => {
                  const latest = d.vitals[d.vitals.length - 1]
                  const score = latest ? news2ForSet(latest, d.onScale2) : undefined
                  return (
                    <>
                      <header className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
                        <div>
                          <h1 className="text-2xl font-semibold tracking-tight">{patient.name}</h1>
                          <p className="text-slate-700">
                            {patient.bed} ·{' '}
                            {patient.age !== undefined
                              ? t('ward.years', { count: patient.age })
                              : '—'}
                            , {t(`gender.${patient.gender}`)} · {patient.reason}
                            {patient.admittedAt && (
                              <>
                                {' '}
                                · {t('patient.admitted', { date: fmt.date(patient.admittedAt) })}
                              </>
                            )}
                          </p>
                        </div>
                        {score && (
                          <div className="sm:ml-auto">
                            <RiskBadge result={score} />
                          </div>
                        )}
                      </header>
                      {d.vitalIssues.length > 0 && (
                        <output className="block mb-3 text-sm text-amber-800">
                          {t('patient.dataIssues', { count: d.vitalIssues.length })}
                        </output>
                      )}
                      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
                        <div className="space-y-4">
                          {latest && score && <News2Breakdown set={latest} result={score} />}
                          <VitalsPanel sets={d.vitals} scale2={d.onScale2} />
                          <div className="grid gap-4 md:grid-cols-2">
                            <MedicationsDueList meds={d.medicationsDue} />
                            <OpenTasksList tasks={d.tasks} />
                          </div>
                        </div>
                        <div className="lg:sticky lg:top-4">
                          <HandoverPanel
                            patientId={patientId}
                            draftSlot={<DraftPanel patient={patient} detail={d} />}
                          />
                        </div>
                      </div>
                    </>
                  )
                }}
              </QueryState>
            </>
          )
        }}
      </QueryState>
    </HighlightProvider>
  )
}

function DocumentTitle({ title }: { title: string }) {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · ShiftBrief`
    return () => {
      document.title = previous
    }
  }, [title])
  return null
}
