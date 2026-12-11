import {
  BundleSchema,
  resourceSchemas,
  type KnownResource,
  type KnownResourceType,
} from './schemas'

export interface ParseIssue {
  resourceType: string
  id: string | undefined
  message: string
}

export interface ParsedBundle {
  resources: KnownResource[]
  issues: ParseIssue[]
  nextUrl: string | undefined
}

function isKnownType(type: unknown): type is KnownResourceType {
  return typeof type === 'string' && type in resourceSchemas
}

/**
 * Parses a FHIR searchset Bundle. Invalid resources are dropped and reported as issues instead of
 * failing the whole request: one bad Observation should not hide a ward of patients.
 */
export function parseBundle(json: unknown): ParsedBundle {
  const bundle = BundleSchema.parse(json)
  const resources: KnownResource[] = []
  const issues: ParseIssue[] = []

  for (const entry of bundle.entry ?? []) {
    const raw = entry.resource as { resourceType?: unknown; id?: unknown } | undefined
    const type = raw?.resourceType
    const id = typeof raw?.id === 'string' ? raw.id : undefined
    if (!isKnownType(type)) {
      // OperationOutcome and other types we do not use are ignored silently.
      continue
    }
    const result = resourceSchemas[type].safeParse(raw)
    if (result.success) {
      resources.push(result.data)
    } else {
      issues.push({
        resourceType: type,
        id,
        message: result.error.issues
          .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
          .join('; '),
      })
    }
  }

  const nextUrl = bundle.link?.find((l) => l.relation === 'next')?.url
  return { resources, issues, nextUrl }
}

export function ofType<T extends KnownResourceType>(
  resources: KnownResource[],
  type: T,
): Extract<KnownResource, { resourceType: T }>[] {
  return resources.filter(
    (r): r is Extract<KnownResource, { resourceType: T }> => r.resourceType === type,
  )
}
