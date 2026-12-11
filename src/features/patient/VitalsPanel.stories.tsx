import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import type { VitalSet } from '@/domain/types'
import { VitalsPanel } from './VitalsPanel'

function series(): VitalSet[] {
  const start = Date.parse('2026-12-10T10:00:00Z')
  return Array.from({ length: 12 }, (_, i) => {
    const t = i / 11
    const id = (k: string) => `Observation/demo-${i}-${k}` as const
    return {
      at: new Date(start + i * 4 * 3_600_000).toISOString(),
      pulse: Math.round(86 + 38 * t),
      respRate: Math.round(17 + 8 * t),
      spo2: Math.round(97 - 4 * t),
      o2FlowLpm: 0,
      systolicBp: Math.round(130 - 34 * t),
      diastolicBp: Math.round(78 - 18 * t),
      consciousness: i === 11 ? 'C' : 'A',
      temperature: Math.round((37.3 + 2 * t) * 10) / 10,
      sources: {
        pulse: id('hr'),
        respRate: id('rr'),
        spo2: id('spo2'),
        o2FlowLpm: id('o2'),
        systolicBp: id('bp'),
        diastolicBp: id('bp'),
        consciousness: id('c'),
        temperature: id('t'),
      },
    }
  })
}

const meta = {
  title: 'Clinical/VitalsPanel',
  component: VitalsPanel,
  args: { sets: series(), scale2: false },
} satisfies Meta<typeof VitalsPanel>
export default meta
type Story = StoryObj<typeof meta>

export const Deteriorating: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const toggle = canvas.getByRole('button', { name: 'Show as table' })
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // 12 observation rounds plus the header row.
    await expect(canvas.getAllByRole('row')).toHaveLength(13)
  },
}

export const Scale2Target: Story = { args: { scale2: true } }
