import { ConfirmSchema, emptyValues, errorKey, SubmitSchema, type HandoverValues } from './model'

const complete: HandoverValues = {
  ...emptyValues,
  illnessSeverity: 'watcher',
  patientSummary: 'Urosepsis, day 2 of piperacillin/tazobactam.',
  actions: [{ text: 'Blood cultures before next dose', done: false }],
  situationAwareness: 'If NEWS2 reaches 7, call the team.',
  giverName: 'Anna Weber',
}

function messages(result: {
  success: boolean
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> }
}) {
  // The first message per field, which is what the form shows.
  const out: Record<string, string> = {}
  for (const i of result.error?.issues ?? []) out[i.path.join('.')] ??= i.message
  return out
}

describe('SubmitSchema', () => {
  it('accepts a complete handover', () => {
    expect(SubmitSchema.safeParse(complete).success).toBe(true)
  })

  it('reports every missing section with an i18n key', () => {
    expect(messages(SubmitSchema.safeParse(emptyValues))).toEqual({
      illnessSeverity: 'required',
      patientSummary: 'required',
      actions: 'actionRequired',
      situationAwareness: 'required',
      giverName: 'required',
    })
  })

  it('rejects a summary that is too short', () => {
    expect(
      messages(SubmitSchema.safeParse({ ...complete, patientSummary: 'Septic' })).patientSummary,
    ).toBe('tooShort:20')
  })

  it('does not count blank actions', () => {
    const r = SubmitSchema.safeParse({ ...complete, actions: [{ text: '   ', done: false }] })
    expect(messages(r).actions).toBe('actionRequired')
  })
})

describe('ConfirmSchema', () => {
  const received = {
    ...complete,
    synthesis: 'Septic, watch BP and confusion.',
    receiverName: 'Jonas Becker',
    readBack: true,
  }

  it('accepts a confirmed read-back by a different nurse', () => {
    expect(ConfirmSchema.safeParse(received).success).toBe(true)
  })

  it('requires the read-back', () => {
    expect(messages(ConfirmSchema.safeParse({ ...received, readBack: false })).readBack).toBe(
      'readBack',
    )
  })

  it('rejects the same nurse giving and receiving', () => {
    expect(
      messages(ConfirmSchema.safeParse({ ...received, receiverName: ' anna weber ' })).receiverName,
    ).toBe('sameNurse')
  })
})

describe('errorKey', () => {
  it('maps a message to an i18n key and options', () => {
    expect(errorKey('tooShort:20')).toEqual({ key: 'handover.errors.tooShort', min: 20 })
    expect(errorKey('required')).toEqual({ key: 'handover.errors.required' })
    expect(errorKey(undefined)).toBeUndefined()
  })
})

describe('ConfirmSchema reports all problems at once', () => {
  it('shows same-nurse and read-back errors together', () => {
    const r = ConfirmSchema.safeParse({
      ...complete,
      synthesis: 'Fine and stable now.',
      receiverName: 'Anna Weber',
      readBack: false,
    })
    expect(messages(r)).toEqual({ receiverName: 'sameNurse', readBack: 'readBack' })
  })
})
