import type { ProbeResult } from '@/helper/connectivity'
import { getUrlFromBackend } from '@/helper/utils'
import { activeBackend } from '@/store/setup'
import type {
  Backend,
  Config,
  ConnectionProbeResponse,
  CreateRuleProviderRequest,
  DNSPoliciesState,
  DNSQuery,
  DNSRecord,
  GeoSiteCatalogItem,
  GeoSiteInspectResult,
  HonkStats,
  InsertRuleRequest,
  InsertRuleResult,
  NodeRank,
  Proxy,
  ProxyProvider,
  QuickDNSPolicyRequest,
  RawProxyGroupsState,
  RawRuleProvidersState,
  RawRulesState,
  Rule,
  RuleProvider,
  RuleProviderContent,
  RulesMeta,
  SaveProxyGroupRequest,
  UpdateDNSPoliciesRequest,
} from '@/types'
import axios from 'axios'
import { debounce } from 'lodash'
import ReconnectingWebSocket from 'reconnectingwebsocket'
import { shallowRef } from 'vue'
import './http'

export const fetchClashVersion = () => axios.get<{ version: string }>('/version')

export const fetchProxiesAPI = () => {
  return axios.get<{ proxies: Record<string, Proxy> }>('/proxies')
}

export const selectProxyAPI = (proxyGroup: string, name: string) => {
  return axios.put(`/proxies/${encodeURIComponent(proxyGroup)}`, { name })
}

export const deleteFixedProxyAPI = (proxyGroup: string) => {
  return axios.delete(`/proxies/${encodeURIComponent(proxyGroup)}`)
}

export const fetchProxyLatencyAPI = (proxyName: string, url: string, timeout: number) => {
  return axios.get<{ delay: number }>(`/proxies/${encodeURIComponent(proxyName)}/delay`, {
    params: {
      url,
      timeout,
    },
  })
}

export const fetchProxyProviderLatencyAPI = (
  providerName: string,
  proxyName: string,
  url: string,
  timeout: number,
) => {
  return axios.get<{ delay: number }>(
    `/providers/proxies/${encodeURIComponent(providerName)}/${encodeURIComponent(proxyName)}/healthcheck`,
    {
      params: {
        url,
        timeout,
      },
    },
  )
}

export const fetchProxyGroupLatencyAPI = (proxyName: string, url: string, timeout: number) => {
  return axios.get<Record<string, number>>(`/group/${encodeURIComponent(proxyName)}/delay`, {
    params: {
      url,
      timeout,
    },
  })
}

export const fetchProxyProviderAPI = () => {
  return axios.get<{ providers: Record<string, ProxyProvider> }>('/providers/proxies')
}

export const updateProxyProviderAPI = (name: string) => {
  return axios.put(`/providers/proxies/${encodeURIComponent(name)}`)
}

export const proxyProviderHealthCheckAPI = (name: string) => {
  return axios.get<Record<string, number>>(
    `/providers/proxies/${encodeURIComponent(name)}/healthcheck`,
    {
      timeout: 15000,
    },
  )
}

export const fetchRulesAPI = () => {
  return axios.get<{ rules: Rule[] }>('/rules')
}

export const fetchRuleProvidersAPI = () => {
  return axios.get<{ providers: Record<string, RuleProvider> }>('/providers/rules')
}

export const updateRuleProviderAPI = (name: string) => {
  return axios.put(`/providers/rules/${encodeURIComponent(name)}`)
}

export const disconnectClashByIdAPI = (id: string) => {
  return axios.delete(`/connections/${id}`)
}

export const disconnectAllClashAPI = () => {
  return axios.delete('/connections')
}

export const getConfigsAPI = () => {
  return axios.get<Config>('/configs')
}

export const patchConfigsAPI = (configs: Record<string, string | boolean | object | number>) => {
  return axios.patch('/configs', configs)
}

export const flushFakeIPAPI = () => {
  return axios.post('/cache/fakeip/flush')
}

export const flushDNSCacheAPI = () => {
  return axios.post('/cache/dns/flush')
}

export const queryDNSAPI = (params: { name: string; type: string }) => {
  return axios.get<DNSQuery>('/dns/query', {
    params,
  })
}

export const createClashWebSocket = <T>(url: string, searchParams?: Record<string, string>) => {
  const backend = activeBackend.value!
  const resurl = new URL(`${getUrlFromBackend(backend).replace('http', 'ws')}/${url}`)

  resurl.searchParams.append('token', backend.password || '')

  if (searchParams) {
    Object.entries(searchParams).forEach(([key, value]) => {
      resurl.searchParams.append(key, value)
    })
  }

  const data = shallowRef<T>()
  const websocket = new ReconnectingWebSocket(resurl.toString())

  const close = () => {
    websocket.close()
  }

  const messageHandler = ({ data: message }: { data: string }) => {
    data.value = JSON.parse(message)
  }

  websocket.onmessage =
    url === 'logs' || url === 'dns/stream' ? messageHandler : debounce(messageHandler, 100)

  return {
    data,
    close,
  }
}

export const probeClashChannel = async (
  backend: Backend,
  timeout: number,
  signal?: AbortSignal,
): Promise<ProbeResult> => {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeout)
  const onAbort = () => controller.abort()

  signal?.addEventListener('abort', onAbort, { once: true })

  const startAt = Date.now()
  const latency = () => Date.now() - startAt

  try {
    const res = await fetch(`${getUrlFromBackend(backend)}/version`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${backend.password}`,
      },
      signal: controller.signal,
    })

    if (res.ok) {
      const data = await res.json().catch((error) => {
        if (controller.signal.aborted) throw error
        return null
      })

      if (typeof data?.version === 'string' && data.version.length > 0) {
        return { ok: true, latency: latency() }
      }

      return {
        ok: false,
        latency: latency(),
        kind: 'http',
        message: 'Invalid Clash API version response',
      }
    }

    return {
      ok: false,
      latency: latency(),
      kind: res.status === 401 ? 'unauthorized' : 'http',
      message: `HTTP ${res.status}`,
    }
  } catch (e) {
    return {
      ok: false,
      latency: latency(),
      kind: controller.signal.aborted ? 'timeout' : 'network',
      message: e instanceof Error ? e.message : String(e),
    }
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onAbort)
  }
}

export const toggleRuleDisabledAPI = (data: Record<number, boolean>) => {
  return axios.patch(`/rules/disable`, data)
}

export const reloadConfigsAPI = () => {
  return axios.put('/configs?reload=true', { path: '', payload: '' })
}

export const updateConfigsAPI = (
  config: { path?: string; payload?: string },
  force: boolean = false,
) => {
  return axios.put(`/configs${force ? '?force=true' : ''}`, {
    path: config.path || '',
    payload: config.payload || '',
  })
}

export const updateGeoDataAPI = () => {
  return axios.post('/configs/geo')
}

export const upgradeCoreAPI = (type: 'release' | 'alpha' | 'auto') => {
  const url = type === 'auto' ? '/upgrade' : `/upgrade?channel=${type}`

  return axios.post(url)
}

export const restartCoreAPI = () => {
  return axios.post('/restart')
}

export const upgradeUIAPI = () => {
  return axios.post('/upgrade/ui')
}

export const getStorageAPI = () => {
  return axios.get<Record<string, unknown>>(`/storage/zashboard`)
}

export const setStorageAPI = (value: Record<string, string>) => {
  return axios.put(`/storage/zashboard`, value)
}

export const deleteStorageAPI = () => {
  return axios.delete(`/storage/zashboard`)
}

export const fetchSmartWeightsAPI = () => {
  return axios.get<{
    message: string
    weights: Record<string, NodeRank[]>
  }>(`/group/weights`)
}

export const flushSmartGroupWeightsAPI = () => {
  return axios.post(`/cache/smart/flush`)
}

export const blockConnectionByIdAPI = (id: string) => {
  return axios.delete(`/connections/smart/${id}`)
}

export const fetchHonkStatsAPI = () => axios.get<HonkStats>('/stats')

export const toggleRuleDisabledRefindAPI = (uuid: string) => {
  return axios.put(`/rules/${encodeURIComponent(uuid)}`)
}

export const fetchRawRulesAPI = () => {
  return axios.get<RawRulesState>('/rules/raw')
}

export const updateLiveRulesAPI = (payload: {
  rules: string[]
  persist?: boolean
  hash?: string
}) => {
  return axios.put<RawRulesState>('/rules', payload)
}

export const insertLiveRuleAPI = (payload: InsertRuleRequest) => {
  return axios.post<InsertRuleResult>('/rules/insert', payload)
}

export const fetchRuleProviderContentAPI = (name: string) => {
  return axios.get<RuleProviderContent>(`/providers/rules/${encodeURIComponent(name)}/content`)
}

export const updateRuleProviderContentAPI = (
  name: string,
  payload: { content?: string; items?: string[]; hash?: string },
) => {
  return axios.put<RuleProviderContent>(
    `/providers/rules/${encodeURIComponent(name)}/content`,
    payload,
  )
}

export const appendRuleProviderItemsAPI = (
  name: string,
  payload: { items: string[]; deduplicate?: boolean },
) => {
  return axios.post<{ added: number; provider: RuleProviderContent }>(
    `/providers/rules/${encodeURIComponent(name)}/items`,
    payload,
  )
}

export const fetchDNSRecordsAPI = (params?: { limit?: number; q?: string; type?: string }) => {
  return axios.get<{ records: DNSRecord[] }>('/dns/records', { params })
}

export const clearDNSRecordsAPI = () => {
  return axios.delete('/dns/records')
}

export const fetchDNSPoliciesAPI = () => {
  return axios.get<DNSPoliciesState>('/dns/policies')
}

export const updateDNSPoliciesAPI = (payload: UpdateDNSPoliciesRequest) => {
  return axios.put<DNSPoliciesState>('/dns/policies', payload)
}

export const quickAddDNSPolicyAPI = (payload: QuickDNSPolicyRequest) => {
  return axios.post<DNSPoliciesState>('/dns/policies/quick', payload)
}

export const fetchRawProxyGroupsAPI = () => {
  return axios.get<RawProxyGroupsState>('/group/raw')
}

export const createLiveProxyGroupAPI = (payload: SaveProxyGroupRequest) => {
  return axios.post<RawProxyGroupsState>('/group', payload)
}

export const updateLiveProxyGroupAPI = (name: string, payload: SaveProxyGroupRequest) => {
  return axios.put<RawProxyGroupsState>(`/group/${encodeURIComponent(name)}`, payload)
}

export const deleteLiveProxyGroupAPI = (name: string, persist = true) => {
  return axios.delete<RawProxyGroupsState>(`/group/${encodeURIComponent(name)}`, {
    params: { persist },
  })
}

export const fetchRawRuleProvidersAPI = () => {
  return axios.get<RawRuleProvidersState>('/providers/rules/raw')
}

export const createLiveRuleProviderAPI = (payload: CreateRuleProviderRequest) => {
  return axios.post<RawRuleProvidersState>('/providers/rules', payload)
}

export const deleteLiveRuleProviderAPI = (name: string, persist = true) => {
  return axios.delete<RawRuleProvidersState>(`/providers/rules/${encodeURIComponent(name)}`, {
    params: { persist },
  })
}

export const fetchGeoSiteCatalogAPI = (params?: { q?: string; limit?: number }) => {
  return axios.get<{ items: GeoSiteCatalogItem[]; total: number }>('/geodata/geosite', { params })
}

export const matchGeoSiteDomainAPI = (domain: string, all = false) => {
  return axios.get<{ domain: string; matched: string[]; scope?: string }>(
    '/geodata/geosite/match',
    {
      params: all ? { domain, all: 'true' } : { domain },
    },
  )
}

export const inspectGeoSiteCodeAPI = (code: string, params?: { q?: string; limit?: number }) => {
  return axios.get<GeoSiteInspectResult>(`/geodata/geosite/${encodeURIComponent(code)}`, {
    params,
  })
}

export const fetchRulesMetaAPI = () => {
  return axios.get<RulesMeta>('/rules/meta')
}

export const probeConnectionTargetAPI = (payload: {
  host?: string
  ip?: string
  port?: number
  proxies: string[]
  timeout?: number
}) => {
  return axios.post<ConnectionProbeResponse>('/connections/probe', payload)
}
