import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/format'
import type { AuditEntry } from './model'
import { useAuditLog } from './useHandover'

export function AuditLog({ patientId }: { patientId: string }) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const audit = useAuditLog(patientId)
  const entries = audit.data ?? []

  const describe = (e: AuditEntry) => {
    switch (e.type) {
      case 'created':
        return t('handover.audit.created')
      case 'submitted':
        return t('handover.audit.submitted', { actor: e.actor ?? '—' })
      case 'confirmed':
        return t('handover.audit.confirmed', { actor: e.actor ?? '—' })
      case 'reopened':
        return t('handover.audit.reopened', { actor: e.actor ?? '—' })
      case 'draftAccepted':
        return t('handover.audit.draftAccepted', { section: e.detail ?? '' })
    }
  }

  return (
    <details className="mt-4 border-t border-slate-200 pt-3">
      <summary className="cursor-pointer text-sm font-medium text-slate-700">
        {t('handover.audit.title')} ({entries.length})
      </summary>
      <p className="mt-1 text-xs text-slate-600">{t('handover.audit.note')}</p>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">{t('handover.audit.empty')}</p>
      ) : (
        <ol className="mt-2 space-y-1 text-sm">
          {[...entries].reverse().map((e) => (
            <li key={e.id} className="flex gap-3">
              <time dateTime={e.at} className="w-24 shrink-0 font-mono text-xs text-slate-600">
                {fmt.dayTime(e.at)}
              </time>
              <span>{describe(e)}</span>
            </li>
          ))}
        </ol>
      )}
    </details>
  )
}
