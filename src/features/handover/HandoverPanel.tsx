import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  type FieldErrors,
  type Resolver,
} from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { useFormat } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { AuditLog } from './AuditLog'
import { HandoverStatusBadge } from './HandoverStatusBadge'
import {
  ConfirmSchema,
  emptyValues,
  errorKey,
  SEVERITIES,
  SubmitSchema,
  type HandoverRecord,
  type HandoverValues,
} from './model'
import { useHandoverActions, useHandoverRecord } from './useHandover'

const AUTOSAVE_MS = 700

export function HandoverPanel({
  patientId,
  draftSlot,
}: {
  patientId: string
  draftSlot?: ReactNode
}) {
  const { t } = useTranslation()
  const record = useHandoverRecord(patientId)
  return (
    <section
      aria-labelledby="handover-heading"
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      {record.isPending ? (
        <output className="block">{t('state.loading')}</output>
      ) : (
        <HandoverForm
          key={patientId}
          patientId={patientId}
          record={record.data ?? null}
          draftSlot={draftSlot}
        />
      )}
      {!record.isPending && <AuditLog patientId={patientId} />}
    </section>
  )
}

function HandoverForm({
  patientId,
  record,
  draftSlot,
}: {
  patientId: string
  record: HandoverRecord | null
  draftSlot: ReactNode
}) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const actions = useHandoverActions(patientId)
  const status = record?.status ?? 'draft'
  // Latest values for the autosave timer and the resolver, which run outside render.
  const statusRef = useRef(status)
  const recordRef = useRef(record)
  useLayoutEffect(() => {
    statusRef.current = status
    recordRef.current = record
  })

  // Giver rules while drafting, receiver rules once submitted.
  const resolver: Resolver<HandoverValues> = (values, ctx, options) =>
    statusRef.current === 'draft'
      ? (zodResolver(SubmitSchema) as unknown as Resolver<HandoverValues>)(values, ctx, options)
      : (zodResolver(ConfirmSchema) as unknown as Resolver<HandoverValues>)(values, ctx, options)

  const form = useForm<HandoverValues>({
    defaultValues: record?.values ?? emptyValues,
    resolver,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })

  // Autosave: debounce changes into IndexedDB. The first save starts the audit trail.
  const [saveState, setSaveState] = useState<{ pending: boolean; savedAt?: string | undefined }>({
    pending: false,
    savedAt: record?.updatedAt,
  })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingRef = useRef(false)
  useLayoutEffect(() => {
    pendingRef.current = saveState.pending
  })
  const { saveDraft, log, save } = actions

  useEffect(() => {
    return form.subscribe({
      formState: { values: true },
      callback: () => {
        if (statusRef.current === 'confirmed') return
        setSaveState((s) => ({ ...s, pending: true }))
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          const isNew = recordRef.current === null
          void saveDraft(form.getValues(), recordRef.current).then((saved) => {
            setSaveState({ pending: false, savedAt: saved.updatedAt })
            if (isNew) void log({ type: 'created' })
          })
        }, AUTOSAVE_MS)
      },
    })
  }, [form, saveDraft, log])

  // Flush a pending save on unmount, and warn before closing the tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingRef.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const onValid = async (values: HandoverValues) => {
    clearTimeout(timer.current)
    const now = new Date().toISOString()
    if (status === 'draft') {
      await save({
        patientId,
        status: 'submitted',
        values,
        updatedAt: now,
        submittedBy: values.giverName.trim(),
        submittedAt: now,
      })
      await log({ type: 'submitted', actor: values.giverName.trim() })
    } else if (status === 'submitted') {
      await save({
        ...(record ?? {}),
        patientId,
        status: 'confirmed',
        values,
        updatedAt: now,
        confirmedBy: values.receiverName.trim(),
        confirmedAt: now,
      })
      await log({ type: 'confirmed', actor: values.receiverName.trim() })
    }
    setSaveState({ pending: false, savedAt: now })
  }

  const reopen = async () => {
    const values = { ...form.getValues(), readBack: false }
    form.reset(values)
    const now = new Date().toISOString()
    await save({ patientId, status: 'draft', values, updatedAt: now })
    await log({ type: 'reopened', actor: values.giverName.trim() || undefined })
  }

  const errorCount = Object.keys(form.formState.errors).length
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  // Move focus to the error summary only when a submit fails, never while the nurse is typing.
  const onInvalid = () => requestAnimationFrame(() => errorSummaryRef.current?.focus())

  return (
    <FormProvider {...form}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="handover-heading" className="text-lg font-semibold">
          {t('handover.title')}
        </h2>
        <HandoverStatusBadge status={record ? status : 'none'} />
        <output className="ml-auto block text-xs text-slate-600" aria-live="polite">
          {saveState.pending
            ? t('handover.saving')
            : saveState.savedAt
              ? t('handover.savedAt', { time: fmt.time(saveState.savedAt) })
              : ''}
        </output>
      </div>

      {status === 'draft' && draftSlot}

      <form
        onSubmit={(e) => void form.handleSubmit(onValid, onInvalid)(e)}
        noValidate
        className="space-y-4"
      >
        {errorCount > 0 && (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
          >
            <ErrorSummary errors={form.formState.errors} />
          </div>
        )}

        {status === 'draft' ? <GiverFields /> : <GiverSummary record={record} />}

        {status === 'draft' && (
          <button
            type="submit"
            className="min-h-11 w-full rounded-md bg-blue-800 px-4 font-semibold text-white hover:bg-blue-900"
          >
            {t('handover.submit')}
          </button>
        )}

        {status === 'submitted' && (
          <>
            <ReceiverFields />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="min-h-11 flex-1 rounded-md bg-emerald-800 px-4 font-semibold text-white hover:bg-emerald-900"
              >
                {t('handover.confirm')}
              </button>
              <button
                type="button"
                onClick={() => void reopen()}
                className="min-h-11 rounded-md border border-slate-300 px-4 font-medium hover:bg-slate-100"
              >
                {t('handover.reopen')}
              </button>
            </div>
          </>
        )}

        {status === 'confirmed' && (
          <>
            <ReadOnlyField label={t('handover.synthesis')} value={record?.values.synthesis ?? ''} />
            <p className="flex items-center gap-2 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
              <Icon name="lock" />
              {t('handover.confirmedBy', {
                name: record?.confirmedBy ?? '',
                time: record?.confirmedAt ? fmt.dayTime(record.confirmedAt) : '',
              })}
            </p>
            <button
              type="button"
              onClick={() => void reopen()}
              className="min-h-11 rounded-md border border-slate-300 px-4 font-medium hover:bg-slate-100"
            >
              {t('handover.reopen')}
            </button>
          </>
        )}
      </form>
    </FormProvider>
  )
}

function ErrorSummary({ errors }: { errors: FieldErrors<HandoverValues> }) {
  const { t } = useTranslation()
  const labels: Record<string, string> = {
    illnessSeverity: t('handover.illnessSeverity'),
    patientSummary: t('handover.patientSummary'),
    actions: t('handover.actionList'),
    situationAwareness: t('handover.situationAwareness'),
    giverName: t('handover.giverName'),
    synthesis: t('handover.synthesis'),
    receiverName: t('handover.receiverName'),
    readBack: t('handover.readBack'),
  }
  return (
    <ul className="list-disc space-y-1 pl-5">
      {Object.entries(errors).map(([name, error]) => {
        const message = error as { message?: string; root?: { message?: string } } | undefined
        const e = errorKey(message?.message ?? message?.root?.message)
        return (
          <li key={name}>
            <a href={`#field-${name}`} className="underline">
              {labels[name] ?? name}
            </a>
            : {e ? t(e.key as 'handover.errors.required', e.min ? { min: e.min } : {}) : ''}
          </li>
        )
      })}
    </ul>
  )
}

function FieldError({ name, id }: { name: keyof HandoverValues; id: string }) {
  const { t } = useTranslation()
  const { formState } = useFormContext<HandoverValues>()
  const error = formState.errors[name] as
    { message?: string; root?: { message?: string } } | undefined
  const e = errorKey(error?.message ?? error?.root?.message)
  if (!e) return null
  return (
    <p id={id} className="mt-1 text-sm font-medium text-red-800">
      {t(e.key as 'handover.errors.required', e.min ? { min: e.min } : {})}
    </p>
  )
}

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base aria-invalid:border-red-600 aria-invalid:ring-1 aria-invalid:ring-red-600'

function TextArea({
  name,
  label,
  hint,
  rows = 3,
}: {
  name: 'patientSummary' | 'situationAwareness' | 'synthesis'
  label: string
  hint: string
  rows?: number
}) {
  const { register, formState } = useFormContext<HandoverValues>()
  const hintId = useId()
  const errorId = useId()
  const invalid = Boolean(formState.errors[name])
  return (
    <div>
      <label htmlFor={`field-${name}`} className="block font-medium">
        {label}{' '}
        <span aria-hidden="true" className="text-red-800">
          *
        </span>
      </label>
      <p id={hintId} className="text-sm text-slate-600">
        {hint}
      </p>
      <textarea
        id={`field-${name}`}
        rows={rows}
        aria-required="true"
        aria-invalid={invalid || undefined}
        aria-describedby={cn(hintId, invalid && errorId) || undefined}
        className={cn(inputClass, 'mt-1')}
        {...register(name)}
      />
      <FieldError name={name} id={errorId} />
    </div>
  )
}

function NameInput({ name, label }: { name: 'giverName' | 'receiverName'; label: string }) {
  const { register, formState } = useFormContext<HandoverValues>()
  const errorId = useId()
  const invalid = Boolean(formState.errors[name])
  return (
    <div>
      <label htmlFor={`field-${name}`} className="block font-medium">
        {label}{' '}
        <span aria-hidden="true" className="text-red-800">
          *
        </span>
      </label>
      <input
        id={`field-${name}`}
        type="text"
        autoComplete="name"
        aria-required="true"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        className={cn(inputClass, 'mt-1 min-h-11')}
        {...register(name)}
      />
      <FieldError name={name} id={errorId} />
    </div>
  )
}

function GiverFields() {
  const { t } = useTranslation()
  const { register, formState, control } = useFormContext<HandoverValues>()
  const { fields, append, remove } = useFieldArray({ control, name: 'actions' })
  const severityError = useId()
  const actionsError = useId()
  const actionsHint = useId()

  return (
    <>
      <fieldset
        id="field-illnessSeverity"
        tabIndex={-1}
        aria-describedby={formState.errors.illnessSeverity ? severityError : undefined}
      >
        <legend className="font-medium">
          {t('handover.illnessSeverity')}{' '}
          <span aria-hidden="true" className="text-red-800">
            *
          </span>
        </legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {SEVERITIES.map((s) => (
            <label
              key={s}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 px-2 text-sm font-medium has-checked:border-slate-900 has-checked:bg-slate-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-blue-700"
            >
              <input type="radio" value={s} className="sr-only" {...register('illnessSeverity')} />
              {t(`handover.severity.${s}`)}
            </label>
          ))}
        </div>
        <FieldError name="illnessSeverity" id={severityError} />
      </fieldset>

      <TextArea
        name="patientSummary"
        label={t('handover.patientSummary')}
        hint={t('handover.patientSummaryHint')}
        rows={4}
      />

      <fieldset
        id="field-actions"
        tabIndex={-1}
        aria-describedby={cn(actionsHint, formState.errors.actions && actionsError)}
      >
        <legend className="font-medium">
          {t('handover.actionList')}{' '}
          <span aria-hidden="true" className="text-red-800">
            *
          </span>
        </legend>
        <p id={actionsHint} className="text-sm text-slate-600">
          {t('handover.actionListHint')}
        </p>
        <ol className="mt-1 space-y-2">
          {fields.map((field, i) => (
            <li key={field.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                aria-label={`${t('handover.actionDone')}: ${t('handover.actionText', { n: i + 1 })}`}
                className="size-5 shrink-0 accent-slate-800"
                {...register(`actions.${i}.done`)}
              />
              <input
                type="text"
                aria-label={t('handover.actionText', { n: i + 1 })}
                className={cn(inputClass, 'min-h-11')}
                {...register(`actions.${i}.text`)}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                disabled={fields.length === 1}
                aria-label={t('handover.removeAction', { n: i + 1 })}
                className="flex size-11 shrink-0 items-center justify-center rounded-md border border-slate-300 hover:bg-slate-100 disabled:opacity-40"
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => append({ text: '', done: false })}
          className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
        >
          <Icon name="plus" /> {t('handover.addAction')}
        </button>
        <FieldError name="actions" id={actionsError} />
      </fieldset>

      <TextArea
        name="situationAwareness"
        label={t('handover.situationAwareness')}
        hint={t('handover.situationAwarenessHint')}
      />
      <NameInput name="giverName" label={t('handover.giverName')} />
    </>
  )
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="whitespace-pre-wrap">{value || '—'}</p>
    </div>
  )
}

function GiverSummary({ record }: { record: HandoverRecord | null }) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const v = record?.values ?? emptyValues
  return (
    <div className="space-y-3 rounded-md bg-slate-50 p-3">
      <ReadOnlyField
        label={t('handover.illnessSeverity')}
        value={v.illnessSeverity ? t(`handover.severity.${v.illnessSeverity}`) : ''}
      />
      <ReadOnlyField label={t('handover.patientSummary')} value={v.patientSummary} />
      <div>
        <p className="text-sm font-medium text-slate-600">{t('handover.actionList')}</p>
        <ol className="list-decimal pl-5">
          {v.actions
            .filter((a) => a.text.trim())
            .map((a, i) => (
              <li key={i} className={a.done ? 'text-slate-500 line-through' : ''}>
                {a.text}
              </li>
            ))}
        </ol>
      </div>
      <ReadOnlyField label={t('handover.situationAwareness')} value={v.situationAwareness} />
      {record?.submittedBy && (
        <p className="text-sm text-slate-700">
          {t('handover.submittedBy', {
            name: record.submittedBy,
            time: record.submittedAt ? fmt.dayTime(record.submittedAt) : '',
          })}
        </p>
      )}
    </div>
  )
}

function ReceiverFields() {
  const { t } = useTranslation()
  const { register, formState } = useFormContext<HandoverValues>()
  const readBackError = useId()
  return (
    <>
      <TextArea
        name="synthesis"
        label={t('handover.synthesis')}
        hint={t('handover.synthesisHint')}
      />
      <NameInput name="receiverName" label={t('handover.receiverName')} />
      <div>
        <label className="flex items-start gap-3">
          <input
            id="field-readBack"
            type="checkbox"
            aria-invalid={formState.errors.readBack ? true : undefined}
            aria-describedby={formState.errors.readBack ? readBackError : undefined}
            className="mt-1 size-5 shrink-0 accent-emerald-800"
            {...register('readBack')}
          />
          <span>{t('handover.readBack')}</span>
        </label>
        <FieldError name="readBack" id={readBackError} />
      </div>
    </>
  )
}
