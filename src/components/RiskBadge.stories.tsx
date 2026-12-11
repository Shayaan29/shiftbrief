import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { news2 } from '@/domain/news2'
import { RiskBadge } from './RiskBadge'

const base = {
  respRate: 16,
  spo2: 97,
  o2FlowLpm: 0,
  systolicBp: 125,
  pulse: 72,
  consciousness: 'A' as const,
  temperature: 36.8,
}

const meta = {
  title: 'Clinical/RiskBadge',
  component: RiskBadge,
  args: { result: news2(base) },
} satisfies Meta<typeof RiskBadge>
export default meta
type Story = StoryObj<typeof meta>

export const Low: Story = {
  play: async ({ canvasElement }) => {
    // The band is announced in words, not only by colour.
    await expect(within(canvasElement).getByText('NEWS2 0, Low risk')).toBeInTheDocument()
  },
}
export const LowMedium: Story = { args: { result: news2({ ...base, consciousness: 'C' }) } }
export const Medium: Story = {
  args: { result: news2({ ...base, respRate: 22, o2FlowLpm: 2, pulse: 95 }) },
}
export const High: Story = {
  args: { result: news2({ ...base, respRate: 26, o2FlowLpm: 2, pulse: 135, systolicBp: 88 }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/High risk/)).toBeInTheDocument()
  },
}
export const Incomplete: Story = {
  args: { result: news2({ ...base, temperature: undefined }) },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('NEWS2 incomplete: Temperature missing'),
    ).toBeInTheDocument()
  },
}
export const Small: Story = { args: { result: news2({ ...base, pulse: 115 }), size: 'sm' } }
