import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import type { HandoverStatus } from './model'

const STYLE: Record<HandoverStatus, string> = {
  none: 'text-slate-600',
  draft: 'bg-sky-50 text-sky-900 border border-sky-300',
  submitted: 'bg-amber-50 text-amber-900 border border-amber-400',
  confirmed: 'bg-emerald-50 text-emerald-900 border border-emerald-400',
}

const MARK: Record<HandoverStatus, string> = {
  none: '○',
  draft: '◐',
  submitted: '◑',
  confirmed: '●',
}

export function HandoverStatusBadge({ status }: { status: HandoverStatus }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        STYLE[status],
      )}
    >
      <span aria-hidden="true">{MARK[status]}</span>
      {t(`handover.status.${status}`)}
    </span>
  )
}
