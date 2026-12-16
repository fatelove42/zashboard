import {
  buildPolicyCandidatesFromConnection,
  buildPolicyCandidatesFromDNS,
  extractTargetFromLogPayload,
  type PolicyCandidate,
} from '@/helper/rule-policy'
import type { Connection } from '@/types'
import { ref } from 'vue'

export type QuickPolicyTab = 'rule' | 'provider' | 'dns'

export type QuickPolicyContext = {
  source: 'connection' | 'dns' | 'log' | 'custom'
  title: string
  candidates: PolicyCandidate[]
  defaultTab?: QuickPolicyTab
  defaultDNSKind?: 'nameserver-policy' | 'fake-ip-filter' | 'hosts'
  defaultIP?: string
  currentRuleIndex?: number
  currentProxy?: string
  probeHost?: string
  probeIP?: string
  probePort?: number
  matchedRule?: string
  matchedRulePayload?: string
}

export const quickPolicyOpen = ref(false)
export const quickPolicyContext = ref<QuickPolicyContext | null>(null)

export const rulesEditorOpen = ref(false)
export const rulesEditorInitialIndex = ref<number | null>(null)
export const rulesEditorInitialMode = ref<'structured' | 'text'>('structured')

export const ruleProviderEditorOpen = ref(false)
export const ruleProviderEditorTarget = ref<string>('')

export const openQuickPolicyForConnection = (conn: Connection) => {
  const { title, candidates, currentRuleIndex, currentProxy } =
    buildPolicyCandidatesFromConnection(conn)

  const meta = (conn as { metadata?: Record<string, unknown> }).metadata || {}
  const probeHost = String(meta.host || meta.sniffHost || '').trim()
  const probeIP = String(meta.destinationIP || '').trim()
  const probePort = Number(meta.destinationPort || 443) || 443
  const matchedRule = String((conn as { rule?: string }).rule || '').trim()
  const matchedRulePayload = String((conn as { rulePayload?: string }).rulePayload || '').trim()

  quickPolicyContext.value = {
    source: 'connection',
    title,
    candidates,
    defaultTab: 'rule',
    currentRuleIndex,
    currentProxy,
    probeHost,
    probeIP,
    probePort,
    matchedRule,
    matchedRulePayload,
  }
  quickPolicyOpen.value = true
}

export const openQuickPolicyForDNS = (
  domain: string,
  answer?: string,
  defaultTab: QuickPolicyTab = 'rule',
  defaultDNSKind: 'nameserver-policy' | 'fake-ip-filter' | 'hosts' = 'nameserver-policy',
) => {
  const { title, candidates, defaultIP } = buildPolicyCandidatesFromDNS(domain, answer)

  quickPolicyContext.value = {
    source: 'dns',
    title,
    candidates,
    defaultTab,
    defaultDNSKind,
    defaultIP,
  }
  quickPolicyOpen.value = true
}

export const openQuickPolicyForLog = (payload: string) => {
  const target = extractTargetFromLogPayload(payload)

  if (!target) return
  const { title, candidates, defaultIP } = buildPolicyCandidatesFromDNS(
    target.domain || '',
    target.ip,
  )

  quickPolicyContext.value = {
    source: 'log',
    title,
    candidates,
    defaultTab: 'rule',
    defaultIP,
  }
  quickPolicyOpen.value = true
}

export const openQuickPolicyCustom = (defaultTab: QuickPolicyTab = 'rule') => {
  quickPolicyContext.value = {
    source: 'custom',
    title: '',
    candidates: [],
    defaultTab,
  }
  quickPolicyOpen.value = true
}

export const openRulesEditor = (options?: {
  index?: number | null
  mode?: 'structured' | 'text'
}) => {
  rulesEditorInitialIndex.value = options?.index ?? null
  rulesEditorInitialMode.value = options?.mode ?? 'structured'
  rulesEditorOpen.value = true
}

export const openRuleProviderEditor = (name: string) => {
  ruleProviderEditorTarget.value = name
  ruleProviderEditorOpen.value = true
}
