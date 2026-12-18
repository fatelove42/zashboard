import {
  fetchGeoSiteCatalogAPI,
  fetchRulesMetaAPI,
  inspectGeoSiteCodeAPI,
  matchGeoSiteDomainAPI,
} from '@/api/clash'
import type {
  CreateRuleProviderRequest,
  InsertRuleRequest,
  RawRuleProvidersState,
  RawRulesState,
  Rule,
  RuleProvider,
  RuleProviderContent,
} from '@/types'
import { ref } from 'vue'
import { driver } from './driver'

export const rules = ref<Rule[]>([])
export const ruleProviderList = ref<RuleProvider[]>([])
export const rawRulesState = ref<RawRulesState | null>(null)

export const fetchRules = async () => {
  const payload = await driver().rules.fetch()

  rules.value = payload.rules
  ruleProviderList.value = payload.providers
}

export const toggleRuleDisabled = (rule: Rule, disabled: boolean) =>
  driver().rules.toggleDisabled(rule, disabled)

export const updateRuleProvider = (name: string) => driver().rules.updateProvider(name)

export const fetchRawRules = async (): Promise<RawRulesState> => {
  const fn = driver().rules.fetchRaw

  if (!fn) throw new Error('Backend does not support live rule editing')
  const state = await fn()

  rawRulesState.value = state
  return state
}

export const updateLiveRules = async (payload: {
  rules: string[]
  persist?: boolean
  hash?: string
}): Promise<RawRulesState> => {
  const fn = driver().rules.updateLive

  if (!fn) throw new Error('Backend does not support live rule editing')
  const state = await fn(payload)

  rawRulesState.value = state
  await fetchRules()
  return state
}

export const insertLiveRule = async (payload: InsertRuleRequest) => {
  const fn = driver().rules.insertLive

  if (!fn) throw new Error('Backend does not support live rule editing')
  const res = await fn(payload)

  rawRulesState.value = res
  await fetchRules()
  return res
}

export const fetchRuleProviderContent = async (name: string): Promise<RuleProviderContent> => {
  const fn = driver().rules.fetchProviderContent

  if (!fn) throw new Error('Backend does not support rule provider editing')
  return fn(name)
}

export const updateRuleProviderContent = async (
  name: string,
  payload: { content?: string; items?: string[]; hash?: string },
): Promise<RuleProviderContent> => {
  const fn = driver().rules.updateProviderContent

  if (!fn) throw new Error('Backend does not support rule provider editing')
  const res = await fn(name, payload)

  await fetchRules()
  return res
}

export const appendRuleProviderItems = async (
  name: string,
  payload: { items: string[]; deduplicate?: boolean },
) => {
  const fn = driver().rules.appendProviderItems

  if (!fn) throw new Error('Backend does not support rule provider editing')
  const res = await fn(name, payload)

  await fetchRules()
  return res
}

export const fetchRawRuleProviders = async (): Promise<RawRuleProvidersState> => {
  const fn = driver().rules.fetchRawProviders

  if (!fn) throw new Error('Backend does not support rule provider management')
  return fn()
}

export const createLiveRuleProvider = async (
  payload: CreateRuleProviderRequest,
): Promise<RawRuleProvidersState> => {
  const fn = driver().rules.createProvider

  if (!fn) throw new Error('Backend does not support rule provider management')
  const res = await fn(payload)

  await fetchRules()
  return res
}

export const deleteLiveRuleProvider = async (
  name: string,
  persist = true,
): Promise<RawRuleProvidersState> => {
  const fn = driver().rules.deleteProvider

  if (!fn) throw new Error('Backend does not support rule provider management')
  const res = await fn(name, persist)

  await fetchRules()
  return res
}

export const fetchGeoSiteCatalog = async (params?: { q?: string; limit?: number }) => {
  const { data } = await fetchGeoSiteCatalogAPI(params)
  return data
}

export const matchGeoSiteDomain = async (domain: string, all = false) => {
  const { data } = await matchGeoSiteDomainAPI(domain, all)
  return data
}

export const inspectGeoSiteCode = async (code: string, params?: { q?: string; limit?: number }) => {
  const { data } = await inspectGeoSiteCodeAPI(code, params)
  return data
}

export const fetchRulesMeta = async () => {
  const { data } = await fetchRulesMetaAPI()
  return data
}
