import { getRouteApi, Link } from '@tanstack/react-router'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useMemo, useRef, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { QueryState } from '@/components/QueryState'
import { RiskBadge } from '@/components/RiskBadge'
import { config } from '@/config'
import type { RiskBand } from '@/domain/news2'
import { useWardCensus, useWardVitals } from '@/fhir/hooks'
import { HandoverStatusBadge } from '@/features/handover/HandoverStatusBadge'
import { useHandoverStatuses } from '@/features/handover/useHandover'
import { useFormat } from '@/i18n/format'
import { useNow } from '@/lib/useNow'
import { buildBoardRows, filterRows, parseRiskParam, RISK_BANDS, type BoardRow } from './board'

const route = getRouteApi('/')

/** Row height in px, including the 8 px gap. Fits three lines on a phone. */
const ROW_HEIGHT = 100

export function WardListPage() {
  const { t } = useTranslation()
  const census = useWardCensus(config.wardId)
  const vitals = useWardVitals(config.wardId)

  return (
    <QueryState query={census}>
      {(c) => (
        <>
          <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{c.wardName}</h1>
            <p className="text-slate-600">
              {t('ward.title')} · {t('ward.patientCount', { count: c.patients.length })}
            </p>
          </div>
          {c.invalidCount > 0 && (
            <output className="block mb-3 text-sm text-amber-800">
              {t('state.invalidSkipped', { count: c.invalidCount })}
            </output>
          )}
          <QueryState query={vitals}>
            {(v) => <Board rows={buildBoardRows(c.patients, v.byPatient, v.scale2, new Date())} />}
          </QueryState>
        </>
      )}
    </QueryState>
  )
}

function Board({ rows }: { rows: BoardRow[] }) {
  const { t } = useTranslation()
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const risk = useMemo(() => parseRiskParam(search.risk), [search.risk])
  const q = search.q ?? ''
  const filtered = useMemo(() => filterRows(rows, { q, risk }), [rows, q, risk])
  const counts = useMemo(() => {
    const c: Partial<Record<RiskBand, number>> = {}
    for (const r of rows) {
      const band = r.score?.riskBand ?? 'incomplete'
      c[band] = (c[band] ?? 0) + 1
    }
    return c
  }, [rows])

  const setSearch = (next: { q?: string; risk?: RiskBand[] }) => {
    const nq = next.q ?? q
    const nr = next.risk ?? risk
    void navigate({
      search: { ...(nq ? { q: nq } : {}), ...(nr.length ? { risk: nr.join(',') } : {}) },
      replace: true,
    })
  }

  const toggleRisk = (band: RiskBand) =>
    setSearch({ risk: risk.includes(band) ? risk.filter((b) => b !== band) : [...risk, band] })

  return (
    <section aria-labelledby="board-heading">
      <h2 id="board-heading" className="sr-only">
        {t('ward.title')}
      </h2>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="flex-1">
          <span className="mb-1 block text-sm font-medium text-slate-700">{t('ward.search')}</span>
          <span className="relative block">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setSearch({ q: e.target.value })}
              className="min-h-11 w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-base"
            />
          </span>
        </label>
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-slate-700">
            {t('ward.filterRisk')}
          </legend>
          <div className="flex flex-wrap gap-2">
            {RISK_BANDS.map((band) => (
              <button
                key={band}
                type="button"
                aria-pressed={risk.includes(band)}
                onClick={() => toggleRisk(band)}
                className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 aria-pressed:border-slate-800 aria-pressed:bg-slate-800 aria-pressed:text-white"
              >
                {t(`risk.${band}`)} <span className="opacity-70">({counts[band] ?? 0})</span>
              </button>
            ))}
            {(risk.length > 0 || q) && (
              <button
                type="button"
                onClick={() => void navigate({ search: {}, replace: true })}
                className="min-h-11 rounded-md px-3 text-sm font-medium text-blue-800 underline underline-offset-2"
              >
                {t('ward.clearFilters')}
              </button>
            )}
          </div>
        </fieldset>
      </div>

      <p className="mb-2 text-sm text-slate-600" aria-live="polite">
        {t('ward.showing', { shown: filtered.length, total: rows.length })} · {t('ward.sortedBy')}
      </p>

      {filtered.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
          {t('ward.noMatches')}
        </p>
      ) : (
        <VirtualList rows={filtered} />
      )}
    </section>
  )
}

function VirtualList({ rows }: { rows: BoardRow[] }) {
  const listRef = useRef<HTMLUListElement>(null)
  const [offset, setOffset] = useState(0)
  useLayoutEffect(() => {
    setOffset(listRef.current?.offsetTop ?? 0)
  }, [])
  const statuses = useHandoverStatuses(rows.map((r) => r.patient.patientId))

  // TanStack Virtual returns fresh functions each render; this app does not use React Compiler.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    scrollMargin: offset,
    // Render the first rows before layout is known (first paint and tests).
    initialRect: { width: 1024, height: 900 },
  })

  return (
    <ul
      ref={listRef}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
      aria-label={undefined}
    >
      {virtualizer.getVirtualItems().map((item) => {
        const row = rows[item.index]
        if (!row) return null
        return (
          <li
            key={row.patient.patientId}
            aria-setsize={rows.length}
            aria-posinset={item.index + 1}
            className="absolute top-0 left-0 w-full pb-2"
            // Fixed row height: measuring rows after render would shift the list (CLS).
            style={{
              height: ROW_HEIGHT,
              transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)`,
            }}
          >
            <PatientRow row={row} status={statuses[row.patient.patientId] ?? 'none'} />
          </li>
        )
      })}
    </ul>
  )
}

function PatientRow({
  row,
  status,
}: {
  row: BoardRow
  status: Parameters<typeof HandoverStatusBadge>[0]['status']
}) {
  const { t } = useTranslation()
  const now = useNow()
  const fmt = useFormat()
  const p = row.patient
  const minutes = row.latest
    ? Math.max(0, Math.round((now.getTime() - Date.parse(row.latest.at)) / 60_000))
    : undefined
  const ago =
    minutes === undefined
      ? t('ward.noObs')
      : minutes < 90
        ? t('ward.minutesAgo', { count: minutes })
        : t('ward.hoursAgo', { count: Math.round(minutes / 60) })
  const overdue = minutes !== undefined && minutes > 6 * 60

  return (
    <Link
      to="/patients/$patientId"
      params={{ patientId: p.patientId }}
      className="grid h-full grid-cols-[auto_1fr_auto] content-center items-center gap-x-4 gap-y-1 overflow-hidden rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-slate-400 hover:bg-slate-50 md:grid-cols-[8rem_5rem_1fr_10rem_10rem_auto]"
    >
      <span className="col-span-3 md:col-span-1">
        {row.score ? (
          <RiskBadge result={row.score} size="sm" />
        ) : (
          <span className="text-sm text-slate-600">{t('ward.noObs')}</span>
        )}
      </span>
      <span className="font-mono text-sm text-slate-700">
        <span className="sr-only">{t('ward.bed')} </span>
        {p.bed.replace(/^\D+/, '')}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">
          {p.name}{' '}
          <span className="font-normal text-slate-600">
            ({p.age !== undefined ? t('ward.years', { count: p.age }) : '—'},{' '}
            {t(`gender.${p.gender}`)})
          </span>
        </span>
        <span className="block truncate text-sm text-slate-600">{p.reason}</span>
      </span>
      <span className="hidden text-sm md:block">
        <span className="sr-only">{t('ward.lastObs')}: </span>
        <span className={overdue ? 'font-medium text-red-800' : 'text-slate-700'}>{ago}</span>
        {row.latest && (
          <span className="block text-xs text-slate-500">{fmt.time(row.latest.at)}</span>
        )}
        {row.scale2 && <span className="block text-xs text-slate-600">{t('risk.scale2')}</span>}
      </span>
      <span className="hidden md:block">
        <span className="sr-only">{t('ward.handover')}: </span>
        <HandoverStatusBadge status={status} />
      </span>
      <Icon name="chevronRight" className="text-slate-400" />
    </Link>
  )
}
