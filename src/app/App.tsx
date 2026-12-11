const phases = [
  'FHIR data layer',
  'NEWS2 early-warning score',
  'Ward list and patient view',
  'Structured I-PASS handover',
  'Guarded AI draft',
] as const

export function App() {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-6 py-4">
          <span aria-hidden="true" className="text-2xl">
            🩺
          </span>
          <h1 className="text-xl font-semibold tracking-tight">ShiftBrief</h1>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <p className="text-lg text-slate-700">
          A shift-handover workspace for ward nurses, built on HL7 FHIR R4 with synthetic patient
          data.
        </p>

        <section aria-labelledby="roadmap-heading" className="mt-8">
          <h2 id="roadmap-heading" className="text-base font-semibold">
            Coming next
          </h2>
          <ol className="mt-3 list-decimal space-y-1 pl-6 text-slate-700">
            {phases.map((phase) => (
              <li key={phase}>{phase}</li>
            ))}
          </ol>
        </section>

        <p
          role="note"
          className="mt-10 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <strong>Not a medical device.</strong> Demo with synthetic data only. Not for clinical
          use.
        </p>
      </main>
    </div>
  )
}
