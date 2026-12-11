import type { Meta, StoryObj } from '@storybook/react-vite'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { expect, userEvent, within } from 'storybook/test'
import type { WardPatient } from '@/domain/types'
import type { PatientDetail } from '@/fhir/queries'
import { emptyValues, type HandoverValues } from '@/features/handover/model'
import { DraftPanel } from './DraftPanel'

const patient: WardPatient = {
  patientId: 'demo',
  encounterId: 'enc-demo',
  name: 'Muster, Erika',
  gender: 'female',
  birthDate: '1951-03-02',
  age: 75,
  bed: 'Bett 4',
  admittedAt: '2026-12-08T09:00:00Z',
  reason: 'Urinary tract infection, suspected urosepsis',
}

const at = (h: number) => `2026-12-11T${String(h).padStart(2, '0')}:00:00.000Z`
const set = (h: number, pulse: number, temperature: number, k: string) => ({
  at: at(h),
  pulse,
  respRate: 24,
  spo2: 94,
  o2FlowLpm: 0,
  systolicBp: 99,
  diastolicBp: 60,
  consciousness: 'A' as const,
  temperature,
  sources: {
    pulse: `Observation/hr-${k}` as const,
    respRate: `Observation/rr-${k}` as const,
    spo2: `Observation/s-${k}` as const,
    o2FlowLpm: `Observation/o-${k}` as const,
    systolicBp: `Observation/bp-${k}` as const,
    diastolicBp: `Observation/bp-${k}` as const,
    consciousness: `Observation/c-${k}` as const,
    temperature: `Observation/t-${k}` as const,
  },
})
const vitals = [
  set(2, 96, 37.9, 'a'),
  set(6, 104, 38.4, 'b'),
  set(10, 112, 38.9, 'c'),
  set(14, 124, 39.3, 'd'),
]

const detail: PatientDetail = {
  vitals,
  onScale2: false,
  scale2Ref: undefined,
  medications: [],
  medicationsDue: [
    {
      id: 'm',
      ref: 'MedicationRequest/pip',
      name: 'Piperacillin/Tazobactam 4.5 g i.v.',
      instruction: 'Every 8 hours',
      dueAt: at(14),
    },
  ],
  tasks: [
    {
      id: 't',
      ref: 'Task/cultures',
      description: 'Blood cultures before next antibiotic dose',
      priority: 'urgent',
      status: 'requested',
    },
  ],
  vitalIssues: [],
}

function WithForm() {
  const form = useForm<HandoverValues>({ defaultValues: emptyValues })
  const summary = useWatch({ control: form.control, name: 'patientSummary' })
  return (
    <FormProvider {...form}>
      <div className="max-w-md">
        <DraftPanel patient={patient} detail={detail} />
        <label className="block text-sm font-medium">
          Patient summary (form)
          <textarea readOnly value={summary} className="mt-1 w-full rounded border p-2" rows={4} />
        </label>
      </div>
    </FormProvider>
  )
}

const meta = {
  title: 'Handover/DraftPanel',
  component: WithForm,
} satisfies Meta<typeof WithForm>
export default meta
type Story = StoryObj<typeof meta>

export const RuleBasedDraft: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Suggest draft' }))
    await expect(canvas.getByText('Draft — review required')).toBeInTheDocument()
    const section = canvas.getByRole('region', { name: 'Patient summary' })
    await userEvent.click(
      within(section).getByRole('button', { name: 'Accept into Patient summary' }),
    )
    const field = canvas.getByRole('textbox', {
      name: 'Patient summary (form)',
    }) as HTMLTextAreaElement
    await expect(field.value).toContain('75 years old')
  },
}
