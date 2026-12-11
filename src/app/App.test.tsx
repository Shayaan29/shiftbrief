import { render, screen } from '@testing-library/react'
import { App } from '@/app/App'

describe('App', () => {
  it('shows the product name as the page heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'ShiftBrief' })).toBeInTheDocument()
  })

  it('warns that this is not a medical device', () => {
    render(<App />)
    expect(screen.getByRole('note')).toHaveTextContent(/not a medical device/i)
  })
})
