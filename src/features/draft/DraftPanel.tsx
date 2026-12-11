import { useMemo, useState } from 'react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { config } from '@/config'
import type { ResourceRef, WardPatient } from '@/domain/types'
import type { PatientDetail } from '@/fhir/queries'
import type { HandoverValues } from '@/features/handover/model'
import { useHandoverActions } from '@/features/handover/useHandover'
import { useHighlight } from '@/features/patient/highlight'
import { useFormat } from '@/i18n/format'
import { checkDraft } from './guard'
import { requestLlmDraft } from './llm'
import { buildRuleDraft } from './rules'
import { buildSourceIndex, type SourceIndex } from './sourceIndex'
import type { CheckedDraft, DraftSectionName } from './types'

const SECTION_LABEL_KEY = {
  illnessSeverity: 'handover.illnessSeverity',
  patientSummary: 'handover.patientSummary',
  actions: 'handover.actionList',
  situationAwareness: 'handover.situationAwareness',
} as const

export function DraftPanel({ patient, detail }: { patient: WardPatient; detail: PatientDetail }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.startsWith('de') ? 'de' : 'en'
  const fmt = useFormat()
  const index = useMemo(
    () =>
      buildSourceIndex(patient, detail, (field, value) => {
        const name = t(`vitals.${field}`)
        if (field === 'consciousness') return `${name}: ${t(`vitals.acvpu.${value as 'A'}`)}`
        if (field === 'o2FlowLpm') {
          return Number(value) > 0
            ? t('vitals.oxygen', { flow: fmt.number(Number(value)) })
            : `${name}: ${t('vitals.air')}`
        }
        const unit = field === 'diastolicBp' ? 'mmHg' : t(`vitals.unit.${field as 'pulse'}`)
        const n =
          typeof value === 'number' ? fmt.number(value, field === 'temperature' ? 1 : 0) : value
        return `${name} ${n} ${unit}`
      }),
    [patient, detail, t, fmt],
  )
  const [draft, setDraft] = useState<CheckedDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<Set<DraftSectionName>>(new Set())

  const runRules = () => {
    setNotice(null)
    setAccepted(new Set())
    setDraft(checkDraft(buildRuleDraft(patient, detail, lang), index))
  }

  const runLlm = async () => {
    if (!config.draftApiUrl) return
    setBusy(true)
    setNotice(null)
    setAccepted(new Set())
    try {
      const llmDraft = await requestLlmDraft(config.draftApiUrl, patient, detail, index, lang)
      setDraft(checkDraft(llmDraft, index))
    } catch {
      setNotice(t('draft.error'))
      setDraft(checkDraft(buildRuleDraft(patient, detail, lang), index))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-4 rounded-md border border-violet-200 bg-violet-50/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-1.5 font-semibold text-violet-950">
          <Icon name="sparkles" /> {t('draft.title')}
        </h3>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={runRules}
            className="min-h-11 rounded-md border border-violet-400 bg-white px-3 text-sm font-medium text-violet-950 hover:bg-violet-100"
          >
            {draft ? t('draft.regenerate') : t('draft.generate')}
          </button>
          {config.draftApiUrl && (
            <button
              type="button"
              onClick={() => void runLlm()}
              disabled={busy}
              className="min-h-11 rounded-md bg-violet-800 px-3 text-sm font-medium text-white hover:bg-violet-900 disabled:opacity-60"
            >
              {busy ? t('draft.generating') : t('draft.generateAi')}
            </button>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-violet-950/80">{t('draft.explain')}</p>
      {!config.draftApiUrl && (
        <p className="mt-1 text-xs text-slate-600">{t('draft.aiUnavailable')}</p>
      )}
      {notice && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800">
          {notice}
        </p>
      )}

      <div aria-live="polite">
        {draft && (
          <DraftView
            draft={draft}
            index={index}
            accepted={accepted}
            patientId={patient.patientId}
            onAccepted={(s) => setAccepted((prev) => new Set(prev).add(s))}
            onDismiss={() => setDraft(null)}
          />
        )}
      </div>
    </div>
  )
}

function DraftView({
  draft,
  index,
  accepted,
  patientId,
  onAccepted,
  onDismiss,
}: {
  draft: CheckedDraft
  index: SourceIndex
  accepted: Set<DraftSectionName>
  patientId: string
  onAccepted: (s: DraftSectionName) => void
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const { getValues, setValue } = useFormContext<HandoverValues>()
  const { log } = useHandoverActions(patientId)

  const accept = (section: DraftSectionName, sentences: string[]) => {
    const opts = { shouldDirty: true, shouldValidate: false } as const
    if (section === 'illnessSeverity') {
      if (draft.suggestedSeverity) setValue('illnessSeverity', draft.suggestedSeverity, opts)
    } else if (section === 'actions') {
      const existing = getValues('actions').filter((a) => a.text.trim())
      setValue('actions', [...existing, ...sentences.map((text) => ({ text, done: false }))], opts)
    } else {
      const current = getValues(section).trim()
      setValue(section, [current, sentences.join(' ')].filter(Boolean).join('\n'), opts)
    }
    onAccepted(section)
    void log({ type: 'draftAccepted', detail: t(SECTION_LABEL_KEY[section]) })
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
          {t('draft.reviewRequired')}
        </span>
        <span className="text-slate-600">{t(`draft.engine.${draft.engine}`)}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto min-h-9 rounded px-2 font-medium text-slate-700 underline"
        >
          {t('draft.dismiss')}
        </button>
      </div>
      {draft.dropped.length > 0 && (
        <output className="block text-sm text-amber-900">
          {t('draft.dropped', { count: draft.dropped.length })}
        </output>
      )}
      {draft.sections.map(({ section, sentences }) => {
        const label = t(SECTION_LABEL_KEY[section])
        const isAccepted = accepted.has(section)
        const canAccept =
          section === 'illnessSeverity' ? Boolean(draft.suggestedSeverity) : sentences.length > 0
        return (
          <section
            key={section}
            aria-label={label}
            className="rounded-md border border-slate-200 bg-white p-3"
          >
            <h4 className="text-sm font-semibold text-slate-800">{label}</h4>
            {section === 'illnessSeverity' && draft.suggestedSeverity && (
              <p className="mt-1 font-medium">
                {t(`handover.severity.${draft.suggestedSeverity}`)}
              </p>
            )}
            <ul className="mt-1 space-y-2">
              {sentences.map((s, i) => (
                <li key={i} className="text-sm">
                  <span>{s.text}</span> <Citations sources={s.sources} index={index} />
                  {s.mismatches.map((m) => (
                    <span
                      key={m}
                      className="mt-1 flex items-center gap-1 text-xs font-medium text-red-800"
                    >
                      <Icon name="alertTriangle" /> {t('draft.mismatch', { value: m })}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={isAccepted || !canAccept}
              onClick={() =>
                accept(
                  section,
                  sentences.map((s) => s.text),
                )
              }
              className="mt-2 min-h-11 rounded-md border border-slate-300 px-3 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAccepted ? `✓ ${t('draft.accepted')}` : t('draft.accept', { section: label })}
            </button>
          </section>
        )
      })}
    </div>
  )
}

const VISIBLE_CHIPS = 2

function Citations({ sources, index }: { sources: ResourceRef[]; index: SourceIndex }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const shown = open ? sources : sources.slice(0, VISIBLE_CHIPS)
  const hidden = sources.length - shown.length
  return (
    <span className="inline-flex flex-wrap gap-1 align-middle">
      {shown.map((ref) => (
        <CitationChip key={ref} sourceRef={ref} label={index.get(ref)?.label ?? ref} />
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-100"
        >
          {t('draft.moreSources', { count: hidden })}
        </button>
      )}
    </span>
  )
}

function CitationChip({ sourceRef, label }: { sourceRef: ResourceRef; label: string }) {
  const { t } = useTranslation()
  const { highlight } = useHighlight()
  return (
    <button
      type="button"
      onClick={() => highlight(sourceRef)}
      title={sourceRef}
      aria-label={t('draft.source', { label })}
      className="inline-flex max-w-full items-center gap-1 rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-xs text-sky-900 hover:bg-sky-100"
    >
      <Icon name="link" className="shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}
