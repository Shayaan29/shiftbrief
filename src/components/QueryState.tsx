import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/format'

/**
 * One place for loading, error and stale states. When a refetch fails but older data exists,
 * the data stays visible with a warning instead of disappearing mid-shift.
 */
export function QueryState<T>({
  query,
  children,
  loadingLabel,
}: {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
  loadingLabel?: string
}) {
  const { t } = useTranslation()
  const fmt = useFormat()

  if (query.isPending) {
    return (
      <output className="flex items-center gap-3 p-6 text-slate-600">
        <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700 motion-reduce:animate-none" />
        {loadingLabel ?? t('state.loading')}
      </output>
    )
  }

  if (query.isError && query.data === undefined) {
    return (
      <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-red-900">
        <p className="font-medium">{t('state.error')}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-2 rounded-md border border-red-400 bg-white px-3 py-2 text-sm font-medium hover:bg-red-100"
        >
          {t('state.retry')}
        </button>
      </div>
    )
  }

  return (
    <>
      {query.isError && (
        <output className="mb-3 block rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('state.stale', { time: fmt.time(new Date(query.dataUpdatedAt).toISOString()) })}
        </output>
      )}
      {children(query.data as T)}
    </>
  )
}
