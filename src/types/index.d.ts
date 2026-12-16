export * from './dae'
import type { DaeConnectionRawMessage } from './dae'

export type BackendType = 'clash' | 'dae'

export type Backend = {
  type: BackendType
  protocol: string
  host: string
  port: string
  secondaryPath: string
  password: string
  username?: string
  uuid: string
  label?: string
  disableUpgradeCore?: boolean
  disableTunMode?: boolean
}

export type Config = {
  port: number
  'socks-port': number
  'redir-port': number
  'tproxy-port': number
  'mixed-port': number
  'allow-lan': boolean
  'bind-address': string
  mode: string
  'mode-list': string[]
  modes: string[]
  'log-level': string
  ipv6: boolean
  tun: {
    enable: boolean
    stack?: string
  }
}

export type History = {
  time: string
  delay: number
}[]

export type Proxy = {
  id?: string
  name: string
  type: string
  history: History
  extra: Record<
    string,
    {
      alive: boolean
      history: History
    }
  >
  all?: string[]
  udp?: boolean
  xudp?: boolean
  now: string
  fixed?: string
  icon: string
  hidden?: boolean
  selectable?: boolean
  testUrl?: string
  'dialer-proxy'?: string
  'provider-name'?: string
}

export type SubscriptionInfo = {
  Download?: number
  Upload?: number
  Total?: number
  Expire?: number
}

export type ProxyProvider = {
  subscriptionInfo?: SubscriptionInfo
  id?: string
  name: string
  proxies: Proxy[]
  testUrl: string
  updatedAt: string
  vehicleType: string
}

export type Rule = {
  type: string
  payload: string
  proxy: string
  size: number
  uuid: string
  disabled?: boolean
  index: number
  raw?: string
  extra?: {
    disabled: false
    hitAt: string
    hitCount: number
    missAt: string
    missCount: number
  }
}

export type RuleProvider = {
  behavior: string
  format: string
  name: string
  ruleCount: number
  type: string
  updatedAt: string
  vehicleType: string
  editable?: boolean
}

export type RawRulesState = {
  rules: string[]
  editable: boolean
  persistable: boolean
  path?: string
  hash: string
  reason?: string
  count: number
}

export type InsertRulePosition = 'top' | 'before_index' | 'before_match' | 'bottom'

export type InsertRuleRequest = {
  rule: string
  position?: InsertRulePosition
  index?: number
  deduplicate?: boolean
  persist?: boolean
}

export type InsertRuleResult = RawRulesState & {
  inserted: boolean
  moved: boolean
  index: number
}

export type RuleProviderContent = {
  name: string
  behavior: string
  format: string
  vehicleType: string
  editable: boolean
  path?: string
  content: string
  items: string[]
  hash: string
  ruleCount: number
  updatedAt: string
}

export type DNSRecord = {
  id: number
  time: string
  domain: string
  qType: string
  source: 'inbound' | 'internal' | string
  dnsType: 'host' | 'fakeip' | 'cache' | 'raw' | string
  rcode: string
  answers: string[]
  elapsedMs: number
  error?: string
}

export type NameServerPolicyEntry = {
  pattern: string
  servers: string[]
}

export type HostEntry = {
  domain: string
  values: string[]
}

export type DNSPoliciesState = {
  dnsEnabled: boolean
  enhancedMode: string
  useHosts: boolean
  fakeIpFilterMode: string
  nameserverPolicy: NameServerPolicyEntry[]
  fakeIpFilter: string[]
  hosts: HostEntry[]
  availableServers: string[]
  editable: boolean
  persistable: boolean
  path?: string
  hash: string
  reason?: string
}

export type UpdateDNSPoliciesRequest = {
  nameserverPolicy?: NameServerPolicyEntry[]
  fakeIpFilter?: string[]
  hosts?: HostEntry[]
  persist?: boolean
  clearCache?: boolean
  hash?: string
}

export type QuickDNSPolicyRequest = {
  kind: 'nameserver-policy' | 'fake-ip-filter' | 'hosts'
  pattern: string
  values?: string[]
  position?: 'top' | 'bottom'
  replace?: boolean
  persist?: boolean
  clearCache?: boolean
}

export type RawProxyGroup = Record<string, unknown> & {
  name: string
  type: string
  proxies?: string[]
  use?: string[]
  'include-all'?: boolean
  'include-all-proxies'?: boolean
  'include-all-providers'?: boolean
  filter?: string
  'exclude-filter'?: string
  url?: string
  interval?: number
  tolerance?: number
  lazy?: boolean
  strategy?: string
  hidden?: boolean
  icon?: string
}

export type RawProxyGroupsState = {
  groups: RawProxyGroup[]
  availableProxies: string[]
  availableProviders: string[]
  editable: boolean
  persistable: boolean
  path?: string
  hash: string
  reason?: string
}

export type SaveProxyGroupRequest = {
  group: RawProxyGroup
  position?: 'top' | 'bottom'
  persist?: boolean
  hash?: string
}

export type RawRuleProvidersState = {
  providers: Record<string, Record<string, unknown>>
  editable: boolean
  persistable: boolean
  path?: string
  hash: string
  reason?: string
}

export type CreateRuleProviderRequest = {
  name: string
  provider: Record<string, unknown>
  persist?: boolean
  hash?: string
}

export type GeoSiteCatalogItem = {
  code: string
  loaded: boolean
}

export type GeoSiteInspectResult = {
  code: string
  count: number
  attributes: string[]
  samples: string[]
  loaded: boolean
}

export type RulesMeta = {
  subRules: string[]
  ruleTypes: string[]
}

export type ConnectionProbeResult = {
  proxy: string
  ok: boolean
  delayMs: number
  error?: string
}

export type ConnectionProbeResponse = {
  target: string
  results: ConnectionProbeResult[]
}

export type ClashConnectionRawMessage = {
  id: string
  download: number
  upload: number
  chains: string[]
  rule: string
  rulePayload: string
  start: string | number
  metadata: {
    destinationGeoIP: string
    destinationIP: string
    destinationIPASN: string
    destinationPort: string
    dnsMode: string
    dscp: number
    host: string
    inboundIP: string
    inboundName: string
    inboundPort: string
    inboundUser: string
    network: string
    process: string
    processPath: string
    remoteDestination: string
    sniffHost: string
    sourceGeoIP: string
    sourceIP: string
    sourceIPASN: string
    sourcePort: string
    specialProxy: string
    specialRules: string
    type: string
    uid: number
    smartBlock: string
  }
}

export type ConnectionRawMessage = ClashConnectionRawMessage | DaeConnectionRawMessage

export type Connection = ConnectionRawMessage & {
  downloadSpeed: number
  uploadSpeed: number
}

export type Log = {
  type: LOG_LEVEL
  payload: string
}

export type LogWithSeq = Log & { seq: number; time: string }

export type DNSQuery = {
  AD: boolean
  CD: boolean
  RA: boolean
  RD: boolean
  TC: boolean
  status: number
  Question: {
    Name: string
    Qtype: number
    Qclass: number
  }[]
  Answer?: {
    TTL: number
    data: string
    name: string
    type: number
  }[]
}

export type SourceIPLabel = {
  key: string
  label: string
  id: string
  scope?: string[]
}

export interface NodeRank {
  Name: string
  Rank: string
  Weight: number
}

export type HonkStats = {
  outbounds: {
    name: string
    totalConns: number
    activeConns: number
    upload: number
    download: number
    errors: number
  }[]
}
