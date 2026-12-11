import { ofType, parseBundle } from './bundle'

const patient = {
  resourceType: 'Patient',
  id: 'p1',
  name: [{ family: 'Weber', given: ['Anna'] }],
  gender: 'female',
  birthDate: '1950-04-02',
}

function bundle(...resources: unknown[]) {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: resources.map((resource) => ({ resource })),
  }
}

describe('parseBundle', () => {
  it('keeps valid resources', () => {
    const result = parseBundle(bundle(patient))
    expect(ofType(result.resources, 'Patient')).toEqual([patient])
    expect(result.issues).toEqual([])
  })

  it('drops a resource with a missing required field and reports it', () => {
    const { resources, issues } = parseBundle(
      bundle(patient, { resourceType: 'Patient', id: 'p2' }),
    )
    expect(resources).toHaveLength(1)
    expect(issues).toEqual([
      expect.objectContaining({
        resourceType: 'Patient',
        id: 'p2',
        message: expect.stringContaining('name'),
      }),
    ])
  })

  it('rejects an invalid birth date instead of guessing', () => {
    const { issues } = parseBundle(bundle({ ...patient, birthDate: '02.04.1950' }))
    expect(issues[0]?.message).toMatch(/birthDate/)
  })

  it('ignores resource types the app does not use', () => {
    const { resources, issues } = parseBundle(
      bundle({ resourceType: 'OperationOutcome', issue: [] }),
    )
    expect(resources).toEqual([])
    expect(issues).toEqual([])
  })

  it('returns the next page link', () => {
    const json = { ...bundle(), link: [{ relation: 'next', url: 'https://x/fhir?page=2' }] }
    expect(parseBundle(json).nextUrl).toBe('https://x/fhir?page=2')
  })

  it('throws when the response is not a Bundle', () => {
    expect(() => parseBundle({ resourceType: 'Patient' })).toThrow(/resourceType/)
  })
})
