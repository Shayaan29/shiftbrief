import { useTranslation } from 'react-i18next'
import type { MedicationDue, OpenTask } from '@/domain/types'
import { useFormat } from '@/i18n/format'
import { useSourceProps } from './highlight'

const card = 'rounded-lg border border-slate-200 bg-white p-4 shadow-sm'
const target =
  'rounded-md data-highlighted:bg-yellow-100 data-highlighted:outline-2 data-highlighted:outline-yellow-500'

export function MedicationsDueList({ meds }: { meds: MedicationDue[] }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="meds-heading" className={card}>
      <h2 id="meds-heading" className="mb-2 text-lg font-semibold">
        {t('patient.medsTitle')}
      </h2>
      {meds.length === 0 ? (
        <p className="text-sm text-slate-600">{t('patient.noMedsDue')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {meds.map((m) => (
            <MedItem key={m.id} med={m} />
          ))}
        </ul>
      )}
    </section>
  )
}

function MedItem({ med }: { med: MedicationDue }) {
  const fmt = useFormat()
  const sourceProps = useSourceProps([med.ref])
  return (
    <li {...sourceProps} className={`flex gap-3 py-2 ${target}`}>
      <span className="w-14 shrink-0 font-mono text-sm font-semibold">{fmt.time(med.dueAt)}</span>
      <span>
        <span className="block font-medium">{med.name}</span>
        {med.instruction && <span className="block text-sm text-slate-600">{med.instruction}</span>}
      </span>
    </li>
  )
}

export function OpenTasksList({ tasks }: { tasks: OpenTask[] }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="tasks-heading" className={card}>
      <h2 id="tasks-heading" className="mb-2 text-lg font-semibold">
        {t('patient.tasksTitle')}
      </h2>
      {tasks.length === 0 ? (
        <p className="text-sm text-slate-600">{t('patient.noTasks')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TaskItem({ task }: { task: OpenTask }) {
  const { t } = useTranslation()
  const sourceProps = useSourceProps([task.ref])
  const urgent = task.priority !== 'routine'
  return (
    <li {...sourceProps} className={`flex items-start gap-3 py-2 ${target}`}>
      <span
        className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold ${urgent ? 'bg-red-100 text-red-900' : 'bg-slate-100 text-slate-700'}`}
      >
        {t(`patient.priority.${task.priority}`)}
      </span>
      <span>{task.description}</span>
    </li>
  )
}
