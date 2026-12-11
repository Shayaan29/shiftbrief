import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory } from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createTestServer, testClient } from '@/test/fixtureData'
import { App } from './App'

const server = createTestServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

function renderApp(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <App
      fhirClient={testClient}
      history={createMemoryHistory({ initialEntries: [path] })}
      queryClient={queryClient}
    />,
  )
}

describe('ward overview', () => {
  it('lists the ward, sickest first, with risk in words', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { level: 1, name: /Station 7A/ })).toBeInTheDocument()
    const rows = await screen.findAllByRole('listitem')
    expect(rows.length).toBeGreaterThan(5)
    expect(within(rows[0] as HTMLElement).getByText(/NEWS2 \d+, High risk/)).toBeInTheDocument()
    expect(
      screen.getByText('Showing 20 of 20 · Sorted by NEWS2 risk, then bed.'),
    ).toBeInTheDocument()
  })

  it('filters by risk band and by search text', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /^High/ }))
    expect(screen.getByText(/^Showing 2 of 20/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.type(screen.getByRole('searchbox'), 'copd')
    expect(screen.getByText(/^Showing 1 of 20/)).toBeInTheDocument()
  })
})

describe('patient handover', () => {
  it('shows NEWS2 and accepts a cited draft into the form', async () => {
    const user = userEvent.setup()
    renderApp('/patients/pat-2')
    expect(
      await screen.findByRole('heading', { name: 'NEWS2 (latest observations)' }),
    ).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Suggest draft' }))
    const summary = screen.getByRole('region', { name: 'Patient summary' })
    expect(within(summary).getAllByRole('button', { name: /^Source:/ }).length).toBeGreaterThan(0)
    await user.click(within(summary).getByRole('button', { name: 'Accept into Patient summary' }))

    expect(
      (screen.getByRole('textbox', { name: /Patient summary/ }) as HTMLTextAreaElement).value,
    ).toMatch(/admitted on \w+ with Urinary tract infection/)
    expect(within(summary).getByRole('button', { name: /Accepted/ })).toBeDisabled()
  })

  it('blocks submit until required sections are filled, then runs give → receive → confirm', async () => {
    const user = userEvent.setup()
    renderApp('/patients/pat-7')
    await screen.findByRole('heading', { name: 'Handover (I-PASS)' })
    await screen.findByRole('button', { name: 'Submit handover' })

    await user.click(screen.getByRole('button', { name: 'Submit handover' }))
    const alert = await screen.findByRole('alert')
    expect(
      within(alert)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([
      'Illness severity',
      'Patient summary',
      'Action list',
      'Situation awareness and contingency',
      'Handed over by',
    ])

    await user.click(screen.getByRole('radio', { name: 'Stable' }))
    await user.type(
      screen.getByRole('textbox', { name: /Patient summary/ }),
      'Diabetic foot ulcer, on clindamycin, improving.',
    )
    await user.type(screen.getByRole('textbox', { name: 'Action 1' }), 'Blood glucose before meals')
    await user.type(
      screen.getByRole('textbox', { name: /Situation awareness/ }),
      'Watch for fever or spreading redness.',
    )
    await user.type(screen.getByRole('textbox', { name: /Handed over by/ }), 'Anna Weber')
    await user.click(screen.getByRole('button', { name: 'Submit handover' }))

    expect(await screen.findByText('Waiting for receiver')).toBeInTheDocument()
    await user.type(
      screen.getByRole('textbox', { name: /Synthesis by receiver/ }),
      'Stable foot ulcer, check sugars.',
    )
    await user.type(screen.getByRole('textbox', { name: /Received by/ }), 'Anna Weber')
    await user.click(screen.getByRole('button', { name: 'Confirm receipt' }))
    expect((await screen.findAllByText(/Confirm the read-back first/)).length).toBe(2)
    expect((await screen.findAllByText(/must be a different person/)).length).toBe(2)
    expect(screen.getByRole('alert')).toHaveFocus()

    await user.clear(screen.getByRole('textbox', { name: /Received by/ }))
    await user.type(screen.getByRole('textbox', { name: /Received by/ }), 'Jonas Becker')
    await user.click(screen.getByRole('checkbox', { name: /read back/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm receipt' }))

    expect(await screen.findByText(/Received by Jonas Becker at/)).toBeInTheDocument()
    await user.click(screen.getByText(/^Audit log/))
    await waitFor(() =>
      expect(screen.getByText('Receipt confirmed by Jonas Becker')).toBeInTheDocument(),
    )
    expect(screen.getByText('Handover submitted by Anna Weber')).toBeInTheDocument()
  })

  it('switches the whole interface to German', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'de' }))
    expect(await screen.findByRole('button', { name: /^Hoch/ })).toBeInTheDocument()
    expect(
      screen.getByRole('searchbox', { name: 'Nach Name, Bett oder Diagnose suchen' }),
    ).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('de')
    await user.click(screen.getByRole('button', { name: 'en' }))
  })
})
