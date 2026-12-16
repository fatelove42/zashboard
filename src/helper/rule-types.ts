export type RuleTypeCategory = 'domain' | 'geo' | 'ipPort' | 'processInbound' | 'logic' | 'fallback'

export type RuleTypeMeta = {
  type: string
  category: RuleTypeCategory
  placeholder: string
  supportsNoResolve?: boolean
  supportsSrc?: boolean
  isLogic?: boolean
  isSubRule?: boolean
  isMatch?: boolean
  presets?: string[]
}

export const GEOIP_PRESETS = ['CN', 'PRIVATE', 'US', 'HK', 'JP', 'SG', 'TW', '!CN']
export const NETWORK_PRESETS = ['tcp', 'udp']
export const IN_TYPE_PRESETS = ['HTTP', 'SOCKS', 'MIXED', 'TPROXY', 'REDIR', 'TUN', 'INNER']

export const ALL_RULE_TYPES_META: RuleTypeMeta[] = [
  // 1. Domain
  { type: 'DOMAIN', category: 'domain', placeholder: 'www.example.com' },
  { type: 'DOMAIN-SUFFIX', category: 'domain', placeholder: 'example.com' },
  { type: 'DOMAIN-KEYWORD', category: 'domain', placeholder: 'google' },
  { type: 'DOMAIN-REGEX', category: 'domain', placeholder: '^.+\\.example\\.com$' },
  { type: 'DOMAIN-WILDCARD', category: 'domain', placeholder: '*.example.com' },

  // 2. Geo & Rule-Set
  { type: 'GEOSITE', category: 'geo', placeholder: 'cn / gfw / google@cn / !cn' },
  {
    type: 'GEOIP',
    category: 'geo',
    placeholder: 'CN / US / PRIVATE',
    supportsNoResolve: true,
    supportsSrc: true,
    presets: GEOIP_PRESETS,
  },
  {
    type: 'SRC-GEOIP',
    category: 'geo',
    placeholder: 'CN / PRIVATE',
    presets: GEOIP_PRESETS,
  },
  {
    type: 'IP-ASN',
    category: 'geo',
    placeholder: '13335',
    supportsNoResolve: true,
    supportsSrc: true,
  },
  { type: 'SRC-IP-ASN', category: 'geo', placeholder: '13335' },
  {
    type: 'RULE-SET',
    category: 'geo',
    placeholder: 'provider-name',
    supportsNoResolve: true,
    supportsSrc: true,
  },

  // 3. IP & Port
  {
    type: 'IP-CIDR',
    category: 'ipPort',
    placeholder: '192.168.1.0/24',
    supportsNoResolve: true,
    supportsSrc: true,
  },
  {
    type: 'IP-CIDR6',
    category: 'ipPort',
    placeholder: '2001:db8::/32',
    supportsNoResolve: true,
    supportsSrc: true,
  },
  { type: 'SRC-IP-CIDR', category: 'ipPort', placeholder: '192.168.8.100/32' },
  {
    type: 'IP-SUFFIX',
    category: 'ipPort',
    placeholder: '8.8.8.8/24',
    supportsNoResolve: true,
    supportsSrc: true,
  },
  { type: 'SRC-IP-SUFFIX', category: 'ipPort', placeholder: '192.168.1.1/24' },
  { type: 'DST-PORT', category: 'ipPort', placeholder: '443 / 80/443 / 8000-8080' },
  { type: 'SRC-PORT', category: 'ipPort', placeholder: '10000-20000' },
  { type: 'IN-PORT', category: 'ipPort', placeholder: '7890' },
  { type: 'DSCP', category: 'ipPort', placeholder: '4' },

  // 4. Process & Inbound
  { type: 'PROCESS-NAME', category: 'processInbound', placeholder: 'curl' },
  { type: 'PROCESS-PATH', category: 'processInbound', placeholder: '/usr/bin/curl' },
  { type: 'PROCESS-NAME-REGEX', category: 'processInbound', placeholder: '^chrome.*' },
  { type: 'PROCESS-PATH-REGEX', category: 'processInbound', placeholder: '^/usr/bin/.*' },
  { type: 'PROCESS-NAME-WILDCARD', category: 'processInbound', placeholder: '*chrome*' },
  { type: 'PROCESS-PATH-WILDCARD', category: 'processInbound', placeholder: '/opt/*/bin/*' },
  {
    type: 'NETWORK',
    category: 'processInbound',
    placeholder: 'tcp / udp',
    presets: NETWORK_PRESETS,
  },
  { type: 'UID', category: 'processInbound', placeholder: '1000' },
  {
    type: 'IN-TYPE',
    category: 'processInbound',
    placeholder: 'HTTP / SOCKS / TPROXY',
    presets: IN_TYPE_PRESETS,
  },
  { type: 'IN-USER', category: 'processInbound', placeholder: 'nikki' },
  { type: 'IN-NAME', category: 'processInbound', placeholder: 'DEFAULT-TPROXY' },
  { type: 'REMATCH-NAME', category: 'processInbound', placeholder: 'rematch-tag' },

  // 5. Logic & Sub-Rule
  {
    type: 'AND',
    category: 'logic',
    placeholder: '((DOMAIN-SUFFIX,example.com),(DST-PORT,443))',
    isLogic: true,
  },
  {
    type: 'OR',
    category: 'logic',
    placeholder: '((DOMAIN,a.com),(DOMAIN,b.com))',
    isLogic: true,
  },
  {
    type: 'NOT',
    category: 'logic',
    placeholder: '((DOMAIN-SUFFIX,cn))',
    isLogic: true,
  },
  {
    type: 'SUB-RULE',
    category: 'logic',
    placeholder: '(DOMAIN-SUFFIX,example.com)',
    isSubRule: true,
  },

  // 6. Fallback
  { type: 'MATCH', category: 'fallback', placeholder: '', isMatch: true },
]

export const RULE_TYPE_META_MAP: Record<string, RuleTypeMeta> = Object.fromEntries(
  ALL_RULE_TYPES_META.map((item) => [item.type, item]),
)

export const RULE_TYPE_CATEGORIES: { key: RuleTypeCategory; labelKey: string }[] = [
  { key: 'domain', labelKey: 'ruleCatDomain' },
  { key: 'geo', labelKey: 'ruleCatGeo' },
  { key: 'ipPort', labelKey: 'ruleCatIpPort' },
  { key: 'processInbound', labelKey: 'ruleCatProcessInbound' },
  { key: 'logic', labelKey: 'ruleCatLogic' },
  { key: 'fallback', labelKey: 'ruleCatFallback' },
]

export const getRuleTypeMeta = (type: string): RuleTypeMeta => {
  const upper = type.trim().toUpperCase()

  return (
    RULE_TYPE_META_MAP[upper] || {
      type: upper || 'DOMAIN-SUFFIX',
      category: 'domain',
      placeholder: 'example.com',
    }
  )
}

export type LogicCondition = {
  type: string
  payload: string
}

export const buildLogicPayload = (logicType: string, conditions: LogicCondition[]): string => {
  const valid = conditions
    .map((c) => ({ type: c.type.trim().toUpperCase(), payload: c.payload.trim() }))
    .filter((c) => c.type && c.payload)

  if (valid.length === 0) return ''
  const upper = logicType.trim().toUpperCase()
  const parts = valid.map((c) => `(${c.type},${c.payload})`)

  if (upper === 'NOT') {
    return `(${parts[0]})`
  }

  return `(${parts.join(',')})`
}
