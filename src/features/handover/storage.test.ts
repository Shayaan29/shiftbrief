import * as storage from './storage'
import { emptyValues } from './model'

describe('handover storage', () => {
  it('saves and loads a handover, and lists statuses', async () => {
    await storage.saveHandover({
      patientId: 's1',
      status: 'submitted',
      values: emptyValues,
      updatedAt: '2026-12-11T10:00:00Z',
    })
    expect((await storage.loadHandover('s1'))?.status).toBe('submitted')
    expect(await storage.loadAllStatuses()).toMatchObject({ s1: 'submitted' })
  })

  it('only appends to the audit log', async () => {
    await storage.appendAudit('s2', 'created')
    await storage.appendAudit('s2', 'submitted', { actor: 'Anna' })
    const log = await storage.loadAudit('s2')
    expect(log.map((e) => e.type)).toEqual(['created', 'submitted'])
    expect(log[1]?.actor).toBe('Anna')
    // No update or delete function exists, and returned entries are frozen.
    expect(Object.keys(storage).filter((k) => /delete|remove|clear|update/i.test(k))).toEqual([])
    expect(Object.isFrozen(await storage.appendAudit('s2', 'reopened'))).toBe(true)
  })
})
