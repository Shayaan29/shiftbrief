import type { Meta, StoryObj } from '@storybook/react-vite'
import { HandoverStatusBadge } from './HandoverStatusBadge'

const meta = {
  title: 'Handover/StatusBadge',
  component: HandoverStatusBadge,
  args: { status: 'none' },
  argTypes: {
    status: { control: 'inline-radio', options: ['none', 'draft', 'submitted', 'confirmed'] },
  },
} satisfies Meta<typeof HandoverStatusBadge>
export default meta
type Story = StoryObj<typeof meta>

export const NotStarted: Story = {}
export const Draft: Story = { args: { status: 'draft' } }
export const WaitingForReceiver: Story = { args: { status: 'submitted' } }
export const HandedOver: Story = { args: { status: 'confirmed' } }
