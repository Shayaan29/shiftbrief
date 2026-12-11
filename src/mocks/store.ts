/**
 * A tiny in-memory FHIR search engine for the mock server. It supports only the search
 * parameters ShiftBrief sends, with FHIR semantics: comma means OR, repeated _include adds.
 */

type Json = Record<string, unknown>

function refOf(value: unknown): string | undefined {
  return (value as { reference?: string } | undefined)?.reference
}

function codesOf(value: unknown): string[] {
  const concepts = Array.isArray(value) ? value : [value]
  return concepts.flatMap((c) =>
    ((c as { coding?: Array<{ code?: string }> })?.coding ?? []).map((x) => x.code ?? ''),
  )
}

function matchesDate(value: unknown, filter: string): boolean {
  if (typeof value !== 'string') return false
  const prefix = filter.slice(0, 2)
  const hasPrefix = ['ge', 'le', 'gt', 'lt', 'eq'].includes(prefix)
  const target = Date.parse(hasPrefix ? filter.slice(2) : filter)
  const actual = Date.parse(value)
  switch (hasPrefix ? prefix : 'eq') {
    case 'ge':
      return actual >= target
    case 'le':
      return actual <= target
    case 'gt':
      return actual > target
    case 'lt':
      return actual < target
    default:
      return actual === target
  }
}

export class FhirStore {
  private readonly byKey = new Map<string, Json>()

  constructor(resources: Json[]) {
    for (const r of resources) this.byKey.set(`${String(r.resourceType)}/${String(r.id)}`, r)
  }

  get(ref: string | undefined): Json | undefined {
    return ref ? this.byKey.get(ref) : undefined
  }

  all(type: string): Json[] {
    return [...this.byKey.values()].filter((r) => r.resourceType === type)
  }

  private encounterAtLocation(encRef: string | undefined, locRefs: string[]): boolean {
    const enc = this.get(encRef)
    const locations = (enc?.location as Array<{ location: unknown }> | undefined) ?? []
    return locations.some((l) => locRefs.includes(refOf(l.location) ?? ''))
  }

  private matches(r: Json, name: string, value: string): boolean {
    const any = value.split(',')
    switch (name) {
      case '_id':
        return any.includes(String(r.id))
      case 'status':
        return any.includes(String(r.status))
      case 'subject':
      case 'patient': {
        const subject = refOf(r.subject) ?? refOf(r.for)
        return any.some((v) => subject === v || subject === `Patient/${v}`)
      }
      case 'location':
        return ((r.location as Array<{ location: unknown }> | undefined) ?? []).some((l) =>
          any.includes(refOf(l.location) ?? ''),
        )
      case 'encounter.location':
        return this.encounterAtLocation(refOf(r.encounter), any)
      case 'category':
        return codesOf(r.category).some((c) => any.includes(c))
      case 'code':
        return codesOf(r.code).some((c) => any.some((v) => v.endsWith(`|${c}`) || v === c))
      case 'date':
        return matchesDate(r.effectiveDateTime, value)
      default:
        return true
    }
  }

  search(type: string, params: URLSearchParams): Json | undefined {
    const known = [
      'Patient',
      'Location',
      'Encounter',
      'Observation',
      'MedicationRequest',
      'Task',
      'Flag',
    ]
    if (!known.includes(type)) return undefined
    const filters = [...params.entries()].filter(([k]) => !k.startsWith('_') || k === '_id')
    const matches = this.all(type).filter((r) => filters.every(([k, v]) => this.matches(r, k, v)))

    const included: Json[] = []
    const seen = new Set(matches.map((r) => `${String(r.resourceType)}/${String(r.id)}`))
    const add = (ref: string | undefined) => {
      const res = this.get(ref)
      if (res && ref && !seen.has(ref)) {
        seen.add(ref)
        included.push(res)
      }
    }
    for (const include of params.getAll('_include')) {
      for (const r of matches) {
        if (include === 'Encounter:subject' || include === 'Encounter:patient')
          add(refOf(r.subject))
        if (include === 'Encounter:location') {
          for (const l of (r.location as Array<{ location: unknown }> | undefined) ?? [])
            add(refOf(l.location))
        }
      }
    }

    return {
      resourceType: 'Bundle',
      type: 'searchset',
      total: matches.length,
      entry: [
        ...matches.map((resource) => ({ resource, search: { mode: 'match' } })),
        ...included.map((resource) => ({ resource, search: { mode: 'include' } })),
      ],
    }
  }
}
