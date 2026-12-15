import type {
  DNSPoliciesState,
  DNSRecord,
  QuickDNSPolicyRequest,
  UpdateDNSPoliciesRequest,
} from '@/types'
import { ref } from 'vue'
import { driver } from './driver'
import type { Subscription } from './driver/types'

const MAX_DNS_RECORDS = 500

export const dnsRecords = ref<DNSRecord[]>([])
export const dnsRecordsPaused = ref(false)
export const dnsPoliciesState = ref<DNSPoliciesState | null>(null)

let dnsStreamSub: Subscription | undefined

export const fetchDNSRecords = async (params?: { limit?: number; q?: string; type?: string }) => {
  const fn = driver().dns?.fetchRecords

  if (!fn) {
    dnsRecords.value = []
    return []
  }
  const records = await fn(params)

  dnsRecords.value = records.slice(0, MAX_DNS_RECORDS)
  return dnsRecords.value
}

export const clearDNSRecords = async () => {
  const fn = driver().dns?.clearRecords

  if (fn) {
    await fn()
  }
  dnsRecords.value = []
}

export const startDNSRecordsStream = async () => {
  stopDNSRecordsStream()
  await fetchDNSRecords({ limit: 200 }).catch(() => {})

  const subscribe = driver().dns?.subscribeRecords

  if (!subscribe) return
  dnsStreamSub = subscribe((rec) => {
    if (dnsRecordsPaused.value) return
    if (dnsRecords.value.length > 0 && dnsRecords.value[0].id === rec.id) return
    dnsRecords.value = [rec, ...dnsRecords.value].slice(0, MAX_DNS_RECORDS)
  })
}

export const stopDNSRecordsStream = () => {
  dnsStreamSub?.close()
  dnsStreamSub = undefined
}

export const fetchDNSPolicies = async (): Promise<DNSPoliciesState> => {
  const fn = driver().dns?.fetchPolicies

  if (!fn) throw new Error('Backend does not support DNS policy editing')
  const state = await fn()

  dnsPoliciesState.value = state
  return state
}

export const updateDNSPolicies = async (
  payload: UpdateDNSPoliciesRequest,
): Promise<DNSPoliciesState> => {
  const fn = driver().dns?.updatePolicies

  if (!fn) throw new Error('Backend does not support DNS policy editing')
  const state = await fn(payload)

  dnsPoliciesState.value = state
  return state
}

export const quickAddDNSPolicy = async (
  payload: QuickDNSPolicyRequest,
): Promise<DNSPoliciesState> => {
  const fn = driver().dns?.quickAddPolicy

  if (!fn) throw new Error('Backend does not support DNS policy editing')
  const state = await fn(payload)

  dnsPoliciesState.value = state
  return state
}
