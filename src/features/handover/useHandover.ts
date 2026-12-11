import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AuditType, HandoverRecord, HandoverStatus, HandoverValues } from './model'
import { appendAudit, loadAllStatuses, loadAudit, loadHandover, saveHandover } from './storage'

const keys = {
  all: ['handover'] as const,
  record: (id: string) => ['handover', 'record', id] as const,
  audit: (id: string) => ['handover', 'audit', id] as const,
  statuses: ['handover', 'statuses'] as const,
}

export function useHandoverRecord(patientId: string) {
  return useQuery({
    queryKey: keys.record(patientId),
    queryFn: async () => (await loadHandover(patientId)) ?? null,
    staleTime: Infinity,
  })
}

export function useAuditLog(patientId: string) {
  return useQuery({ queryKey: keys.audit(patientId), queryFn: () => loadAudit(patientId) })
}

export function useHandoverStatuses(_patientIds: string[]): Record<string, HandoverStatus> {
  const query = useQuery({ queryKey: keys.statuses, queryFn: loadAllStatuses })
  return query.data ?? {}
}

export function useHandoverActions(patientId: string) {
  const qc = useQueryClient()

  const save = useMutation({
    mutationFn: async (record: HandoverRecord) => {
      await saveHandover(record)
      return record
    },
    onSuccess: (record) => {
      qc.setQueryData(keys.record(patientId), record)
      void qc.invalidateQueries({ queryKey: keys.statuses })
    },
  })

  const audit = useMutation({
    mutationFn: (e: { type: AuditType; actor?: string | undefined; detail?: string | undefined }) =>
      appendAudit(patientId, e.type, { actor: e.actor, detail: e.detail }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.audit(patientId) }),
  })

  return {
    saveDraft: (values: HandoverValues, previous: HandoverRecord | null) =>
      save.mutateAsync({
        ...(previous ?? {}),
        patientId,
        status: previous?.status ?? 'draft',
        values,
        updatedAt: new Date().toISOString(),
      }),
    save: save.mutateAsync,
    log: audit.mutateAsync,
    isSaving: save.isPending,
  }
}
