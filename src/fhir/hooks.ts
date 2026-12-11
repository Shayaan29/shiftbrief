import { useQuery } from '@tanstack/react-query'
import { useFhirClient } from './context'
import { getPatientDetail, getWardCensus, getWardVitals } from './queries'

const HOUR = 3_600_000

export function useWardCensus(wardId: string) {
  const client = useFhirClient()
  return useQuery({
    queryKey: ['ward', wardId, 'census'],
    queryFn: ({ signal }) => getWardCensus(client, wardId, new Date(), signal),
  })
}

export function useWardVitals(wardId: string) {
  const client = useFhirClient()
  return useQuery({
    queryKey: ['ward', wardId, 'vitals'],
    queryFn: ({ signal }) =>
      getWardVitals(client, wardId, new Date(Date.now() - 24 * HOUR), signal),
    refetchInterval: 60_000,
  })
}

export function usePatientDetail(patientId: string) {
  const client = useFhirClient()
  return useQuery({
    queryKey: ['patient', patientId, 'detail'],
    queryFn: ({ signal }) =>
      getPatientDetail(client, patientId, new Date(Date.now() - 48 * HOUR), new Date(), signal),
    refetchInterval: 60_000,
  })
}
