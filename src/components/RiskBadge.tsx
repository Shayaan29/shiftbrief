import { useTranslation } from 'react-i18next'
import type { News2Result, RiskBand } from '@/domain/news2'
import { cn } from '@/lib/cn'
import { Icon, type IconName } from './Icon'

const STYLE: Record<RiskBand, { icon: IconName; className: string }> = {
  high: { icon: 'alertOctagon', className: 'bg-red-700 text-white border-red-800' },
  medium: { icon: 'alertTriangle', className: 'bg-orange-100 text-orange-900 border-orange-400' },
  'low-medium': { icon: 'alertCircle', className: 'bg-amber-50 text-amber-900 border-amber-400' },
  low: { icon: 'checkCircle', className: 'bg-emerald-50 text-emerald-900 border-emerald-300' },
  incomplete: {
    icon: 'helpCircle',
    className: 'bg-slate-100 text-slate-800 border-slate-400 border-dashed',
  },
}

/**
 * Shows NEWS2 with an icon, the score and the band in words, so it never relies on colour alone.
 */
export function RiskBadge({ result, size = 'md' }: { result: News2Result; size?: 'sm' | 'md' }) {
  const { t } = useTranslation()
  const style = STYLE[result.riskBand]
  const label =
    result.riskBand === 'incomplete'
      ? t('risk.badgeIncomplete', {
          missing: result.missing.map((m) => t(`vitals.${m}`)).join(', '),
        })
      : t('risk.badge', { score: result.total, band: t(`risk.${result.riskBand}`) })

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm',
        style.className,
      )}
      title={label}
    >
      <Icon name={style.icon} className="shrink-0" />
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">
        {result.riskBand === 'incomplete' ? '?' : result.total} · {t(`risk.${result.riskBand}`)}
      </span>
    </span>
  )
}
