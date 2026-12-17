import { activeConnections, disconnectById } from '@/assembly/connections'
import { proxyGroupList } from '@/assembly/proxies'
import { fetchRawRules, ruleProviderList, rules, updateLiveRules } from '@/assembly/rules'
import { showConfirmDialog } from '@/helper/confirm-dialog'
import { showNotification } from '@/helper/notification'
import type { ClashConnectionRawMessage, Connection, Rule, RuleProvider } from '@/types'
import * as ipaddr from 'ipaddr.js'
import { parse as parseDomain } from 'tldts'

export const COMMON_RULE_TYPES = [
  'DOMAIN',
  'DOMAIN-SUFFIX',
  'DOMAIN-KEYWORD',
  'DOMAIN-REGEX',
  'DOMAIN-WILDCARD',
  'IP-CIDR',
  'IP-CIDR6',
  'SRC-IP-CIDR',
  'GEOIP',
  'GEOSITE',
  'RULE-SET',
  'PROCESS-NAME',
  'PROCESS-PATH',
  'DST-PORT',
  'SRC-PORT',
  'NETWORK',
  'AND',
  'OR',
  'NOT',
  'MATCH',
] as const

export const RULE_TYPES_WITH_NO_RESOLVE = new Set([
  'IP-CIDR',
  'IP-CIDR6',
  'GEOIP',
  'IP-ASN',
  'IP-SUFFIX',
  'RULE-SET',
])

export const BUILTIN_RULE_PROXIES = ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'] as const

export const getAvailableRuleProxies = (): string[] => {
  const seen = new Set<string>()
  const result: string[] = []

  for (const name of [...BUILTIN_RULE_PROXIES, ...proxyGroupList.value]) {
    if (name && !seen.has(name)) {
      seen.add(name)
      result.push(name)
    }
  }

  return result
}

export const isEditableLocalRuleProvider = (provider: RuleProvider): boolean => {
  if (typeof provider.editable === 'boolean') {
    return provider.editable
  }

  if (provider.vehicleType !== 'File') return false
  if (provider.format === 'MrsRule') {
    return provider.behavior === 'Domain' || provider.behavior === 'IPCIDR'
  }
  return true
}

export const getEditableRuleProviders = (): RuleProvider[] => {
  return ruleProviderList.value.filter(isEditableLocalRuleProvider)
}

export const getRuleProviderProxyHint = (providerName: string): string => {
  const found = rules.value.find((rule) => rule.type === 'RuleSet' && rule.payload === providerName)

  return found?.proxy ?? ''
}

export type PolicyCandidate = {
  id: string
  label: string
  ruleType: string
  payload: string
  params?: string[]
  dnsDomain?: string
  dnsPattern?: string
  ip?: string
  sourceIP?: string
  process?: string
}

export const normalizeHost = (raw: string): string => {
  let host = raw.trim().toLowerCase()

  if (host.startsWith('[') && host.includes(']')) {
    host = host.slice(1, host.indexOf(']'))
  } else {
    const colonCount = (host.match(/:/g) || []).length

    if (colonCount === 1) {
      host = host.slice(0, host.indexOf(':'))
    }
  }

  return host.replace(/\.+$/, '')
}

export const isIPAddress = (value: string): boolean => {
  if (!value) return false
  try {
    return ipaddr.isValid(value)
  } catch {
    return false
  }
}

export const extractDomainSuffixes = (host: string): string[] => {
  const clean = normalizeHost(host)

  if (!clean || isIPAddress(clean) || !clean.includes('.')) {
    return clean && !isIPAddress(clean) ? [clean] : []
  }

  const parsed = parseDomain(clean)
  const rootDomain = parsed.domain || clean
  const labels = clean.split('.').filter(Boolean)
  const rootLabelsCount = rootDomain.split('.').filter(Boolean).length

  const suffixes: string[] = []

  for (let i = 0; i <= labels.length - rootLabelsCount; i++) {
    const candidate = labels.slice(i).join('.')

    if (candidate && !suffixes.includes(candidate)) {
      suffixes.push(candidate)
    }
  }

  return suffixes
}

export const toSingleHostCidr = (ip: string): { type: 'IP-CIDR' | 'IP-CIDR6'; cidr: string } => {
  const parsed = ipaddr.parse(ip)

  if (parsed.kind() === 'ipv6') {
    return { type: 'IP-CIDR6', cidr: `${parsed.toNormalizedString()}/128` }
  }

  return { type: 'IP-CIDR', cidr: `${parsed.toString()}/32` }
}

export const toSubnetCidr = (ip: string): { type: 'IP-CIDR' | 'IP-CIDR6'; cidr: string } | null => {
  try {
    const parsed = ipaddr.parse(ip)

    if (parsed.kind() === 'ipv4') {
      const octets = (parsed as ipaddr.IPv4).octets

      return { type: 'IP-CIDR', cidr: `${octets[0]}.${octets[1]}.${octets[2]}.0/24` }
    }
    const parts = (parsed as ipaddr.IPv6).parts

    return {
      type: 'IP-CIDR6',
      cidr: `${parts
        .slice(0, 4)
        .map((p) => p.toString(16))
        .join(':')}::/64`,
    }
  } catch {
    return null
  }
}

export const buildPolicyCandidatesFromConnection = (
  conn: Connection,
): {
  title: string
  candidates: PolicyCandidate[]
  currentRuleIndex?: number
  currentProxy?: string
} => {
  const clash = conn as ClashConnectionRawMessage
  const meta = clash.metadata
  const candidates: PolicyCandidate[] = []
  const seen = new Set<string>()

  const pushCandidate = (c: PolicyCandidate) => {
    const key = `${c.ruleType}:${c.payload}`

    if (seen.has(key)) return
    seen.add(key)
    candidates.push(c)
  }

  const rawHost = normalizeHost(meta?.host || meta?.sniffHost || '')
  const rawSniff = normalizeHost(meta?.sniffHost || '')
  const dstIP = normalizeHost(meta?.destinationIP || '')
  const srcIP = normalizeHost(meta?.sourceIP || '')
  const dstPort = (meta?.destinationPort || '').trim()
  const processName = (
    meta?.process ||
    meta?.processPath?.replace(/^.*[/\\](.*)$/, '$1') ||
    ''
  ).trim()

  const domainSource =
    rawHost && !isIPAddress(rawHost) ? rawHost : rawSniff && !isIPAddress(rawSniff) ? rawSniff : ''

  if (domainSource) {
    const suffixes = extractDomainSuffixes(domainSource)

    // Exact domain first
    pushCandidate({
      id: `domain:${domainSource}`,
      label: `DOMAIN · ${domainSource}`,
      ruleType: 'DOMAIN',
      payload: domainSource,
      dnsDomain: domainSource,
      dnsPattern: domainSource,
    })

    // Parent domain suffixes (root domain highlighted first among suffixes)
    const rootSuffix = suffixes[suffixes.length - 1]
    const orderedSuffixes =
      rootSuffix && rootSuffix !== domainSource
        ? [rootSuffix, ...suffixes.filter((s) => s !== rootSuffix)]
        : suffixes

    for (const suffix of orderedSuffixes) {
      pushCandidate({
        id: `suffix:${suffix}`,
        label: `DOMAIN-SUFFIX · ${suffix}`,
        ruleType: 'DOMAIN-SUFFIX',
        payload: suffix,
        dnsDomain: suffix,
        dnsPattern: `+.${suffix}`,
      })
    }
  }

  const targetIP = isIPAddress(dstIP) ? dstIP : isIPAddress(rawHost) ? rawHost : ''

  if (targetIP) {
    const single = toSingleHostCidr(targetIP)

    pushCandidate({
      id: `ip:${single.cidr}`,
      label: `${single.type} · ${single.cidr}`,
      ruleType: single.type,
      payload: single.cidr,
      params: ['no-resolve'],
      ip: targetIP,
    })

    const subnet = toSubnetCidr(targetIP)

    if (subnet) {
      pushCandidate({
        id: `subnet:${subnet.cidr}`,
        label: `${subnet.type} · ${subnet.cidr}`,
        ruleType: subnet.type,
        payload: subnet.cidr,
        params: ['no-resolve'],
        ip: targetIP,
      })
    }
  }

  if (processName && processName !== '-') {
    pushCandidate({
      id: `proc:${processName}`,
      label: `PROCESS-NAME · ${processName}`,
      ruleType: 'PROCESS-NAME',
      payload: processName,
      process: processName,
    })
  }

  if (isIPAddress(srcIP)) {
    const srcCidr = toSingleHostCidr(srcIP)

    pushCandidate({
      id: `srcip:${srcCidr.cidr}`,
      label: `SRC-IP-CIDR · ${srcCidr.cidr}`,
      ruleType: 'SRC-IP-CIDR',
      payload: srcCidr.cidr,
      sourceIP: srcIP,
    })
  }

  if (dstPort && /^\d+$/.test(dstPort)) {
    pushCandidate({
      id: `port:${dstPort}`,
      label: `DST-PORT · ${dstPort}`,
      ruleType: 'DST-PORT',
      payload: dstPort,
    })
  }

  // Locate current matched rule index in live rules list
  let currentRuleIndex: number | undefined

  if (clash.rule) {
    const matched = rules.value.find(
      (r) =>
        r.type.toLowerCase() === clash.rule.toLowerCase() &&
        (r.payload || '') === (clash.rulePayload || ''),
    )

    if (matched) {
      currentRuleIndex = matched.index
    }
  }

  const title = domainSource || targetIP || processName || conn.id
  const currentProxy = clash.chains?.[clash.chains.length - 1]

  return { title, candidates, currentRuleIndex, currentProxy }
}

export const buildPolicyCandidatesFromDNS = (
  domain: string,
  answer?: string,
): {
  title: string
  candidates: PolicyCandidate[]
  defaultIP?: string
} => {
  const candidates: PolicyCandidate[] = []
  const seen = new Set<string>()

  const pushCandidate = (c: PolicyCandidate) => {
    const key = `${c.ruleType}:${c.payload}`

    if (seen.has(key)) return
    seen.add(key)
    candidates.push(c)
  }

  const cleanDomain = normalizeHost(domain)
  let cleanAnswer = (answer || '').trim()

  if (cleanAnswer.startsWith('CNAME ')) {
    cleanAnswer = normalizeHost(cleanAnswer.slice(6))
  }

  let defaultIP: string | undefined

  if (cleanAnswer && isIPAddress(cleanAnswer)) {
    defaultIP = cleanAnswer
    const single = toSingleHostCidr(cleanAnswer)

    pushCandidate({
      id: `ip:${single.cidr}`,
      label: `${single.type} · ${single.cidr}`,
      ruleType: single.type,
      payload: single.cidr,
      params: ['no-resolve'],
      ip: cleanAnswer,
      dnsDomain: cleanDomain || undefined,
      dnsPattern: cleanDomain || undefined,
    })

    const subnet = toSubnetCidr(cleanAnswer)

    if (subnet) {
      pushCandidate({
        id: `subnet:${subnet.cidr}`,
        label: `${subnet.type} · ${subnet.cidr}`,
        ruleType: subnet.type,
        payload: subnet.cidr,
        params: ['no-resolve'],
        ip: cleanAnswer,
      })
    }
  }

  const targetDomain =
    cleanAnswer && !isIPAddress(cleanAnswer) && cleanAnswer.includes('.')
      ? cleanAnswer
      : cleanDomain

  if (targetDomain && !isIPAddress(targetDomain)) {
    const suffixes = extractDomainSuffixes(targetDomain)

    pushCandidate({
      id: `domain:${targetDomain}`,
      label: `DOMAIN · ${targetDomain}`,
      ruleType: 'DOMAIN',
      payload: targetDomain,
      dnsDomain: targetDomain,
      dnsPattern: targetDomain,
    })

    const rootSuffix = suffixes[suffixes.length - 1]
    const orderedSuffixes =
      rootSuffix && rootSuffix !== targetDomain
        ? [rootSuffix, ...suffixes.filter((s) => s !== rootSuffix)]
        : suffixes

    for (const suffix of orderedSuffixes) {
      pushCandidate({
        id: `suffix:${suffix}`,
        label: `DOMAIN-SUFFIX · ${suffix}`,
        ruleType: 'DOMAIN-SUFFIX',
        payload: suffix,
        dnsDomain: suffix,
        dnsPattern: `+.${suffix}`,
      })
    }
  }

  // If answer was an IP and we also have a domain, put domain options first unless user clicked the IP specifically
  return {
    title: cleanAnswer || cleanDomain || 'DNS',
    candidates,
    defaultIP,
  }
}

export const extractTargetFromLogPayload = (
  payload: string,
): { domain?: string; ip?: string } | null => {
  if (!payload) return null

  // Match mihomo connection log: `--> host:port`
  const connMatch = payload.match(/-->\s*(\[?[a-zA-Z0-9.-:]+\]?):(\d+)/)

  if (connMatch) {
    const target = normalizeHost(connMatch[1])

    if (isIPAddress(target)) return { ip: target }
    if (target.includes('.')) return { domain: target }
  }

  // Match DNS log: `[DNS] cache hit example.com --> 1.2.3.4` or `[DNS] example.com --> 1.2.3.4`
  const dnsMatch = payload.match(
    /\[DNS\][^a-zA-Z0-9]*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\s*-->\s*([0-9a-fA-F.:]+)/,
  )

  if (dnsMatch) {
    return {
      domain: normalizeHost(dnsMatch[1]),
      ip: isIPAddress(dnsMatch[2]) ? dnsMatch[2] : undefined,
    }
  }

  // Generic domain fallback
  const domainMatch = payload.match(
    /\b([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9-]{2,})+)\b/,
  )

  if (domainMatch) {
    const candidate = normalizeHost(domainMatch[1])

    if (!isIPAddress(candidate)) return { domain: candidate }
  }

  return null
}

export const formatProviderEntryForBehavior = (
  candidate: { ruleType: string; payload: string; params?: string[] },
  behavior: string,
): string => {
  const b = behavior.toLowerCase()
  const tp = candidate.ruleType.toUpperCase()
  const payload = candidate.payload.trim()

  if (b === 'domain') {
    if (tp === 'DOMAIN-SUFFIX') {
      return payload.startsWith('+.') || payload.startsWith('.') ? payload : `+.${payload}`
    }
    return payload
  }

  if (b === 'ipcidr') {
    if (isIPAddress(payload)) {
      return toSingleHostCidr(payload).cidr
    }
    return payload
  }

  // Classical format has no target proxy
  const parts = [tp, payload]

  if (candidate.params?.length) {
    parts.push(...candidate.params)
  }

  return parts.join(',')
}

export type ParsedRuleFields = {
  type: string
  payload: string
  proxy: string
  params: string[]
  isComplex: boolean
  raw: string
}

export const parseRuleLine = (rawLine: string): ParsedRuleFields => {
  const raw = rawLine.trim()

  if (!raw) {
    return {
      type: 'DOMAIN-SUFFIX',
      payload: '',
      proxy: 'DIRECT',
      params: [],
      isComplex: false,
      raw: '',
    }
  }

  const upper = raw.toUpperCase()

  if (upper.startsWith('AND,') || upper.startsWith('OR,') || upper.startsWith('NOT,')) {
    const lastComma = raw.lastIndexOf(',')
    const firstComma = raw.indexOf(',')

    if (firstComma > 0 && lastComma > firstComma) {
      return {
        type: raw.slice(0, firstComma).trim().toUpperCase(),
        payload: raw.slice(firstComma + 1, lastComma).trim(),
        proxy: raw.slice(lastComma + 1).trim(),
        params: [],
        isComplex: true,
        raw,
      }
    }
  }

  const parts = raw.split(',').map((p) => p.trim())
  const type = (parts[0] || '').toUpperCase()

  if (type === 'MATCH') {
    return {
      type: 'MATCH',
      payload: '',
      proxy: parts[1] || 'DIRECT',
      params: parts.slice(2),
      isComplex: false,
      raw,
    }
  }

  return {
    type,
    payload: parts[1] || '',
    proxy: parts[2] || 'DIRECT',
    params: parts.slice(3).filter(Boolean),
    isComplex: false,
    raw,
  }
}

export const serializeRuleLine = (fields: {
  type: string
  payload: string
  proxy: string
  params?: string[]
}): string => {
  const type = fields.type.trim().toUpperCase()
  const payload = fields.payload.trim()
  const proxy = fields.proxy.trim()
  const params = (fields.params || []).map((p) => p.trim()).filter(Boolean)

  if (type === 'MATCH') {
    return `MATCH,${proxy}`
  }

  return [type, payload, proxy, ...params].join(',')
}

export const getRuleRawText = (rule: Rule): string => {
  if (rule.raw) return rule.raw

  const typeMap: Record<string, string> = {
    Domain: 'DOMAIN',
    DomainSuffix: 'DOMAIN-SUFFIX',
    DomainKeyword: 'DOMAIN-KEYWORD',
    DomainRegex: 'DOMAIN-REGEX',
    DomainWildcard: 'DOMAIN-WILDCARD',
    GeoSite: 'GEOSITE',
    GeoIP: 'GEOIP',
    SrcGeoIP: 'SRC-GEOIP',
    IPASN: 'IP-ASN',
    SrcIPASN: 'SRC-IP-ASN',
    IPCIDR: 'IP-CIDR',
    SrcIPCIDR: 'SRC-IP-CIDR',
    IPSuffix: 'IP-SUFFIX',
    SrcIPSuffix: 'SRC-IP-SUFFIX',
    SrcPort: 'SRC-PORT',
    DstPort: 'DST-PORT',
    InPort: 'IN-PORT',
    DSCP: 'DSCP',
    InUser: 'IN-USER',
    InName: 'IN-NAME',
    InType: 'IN-TYPE',
    ProcessName: 'PROCESS-NAME',
    ProcessPath: 'PROCESS-PATH',
    ProcessNameRegex: 'PROCESS-NAME-REGEX',
    ProcessPathRegex: 'PROCESS-PATH-REGEX',
    ProcessNameWildcard: 'PROCESS-NAME-WILDCARD',
    ProcessPathWildcard: 'PROCESS-PATH-WILDCARD',
    RematchName: 'REMATCH-NAME',
    RuleSet: 'RULE-SET',
    Network: 'NETWORK',
    Uid: 'UID',
    SubRules: 'SUB-RULE',
    Match: 'MATCH',
    AND: 'AND',
    OR: 'OR',
    NOT: 'NOT',
  }

  const tp = typeMap[rule.type] || rule.type.toUpperCase()

  if (tp === 'MATCH') {
    return `MATCH,${rule.proxy}`
  }

  return `${tp},${rule.payload},${rule.proxy}`
}

export const disconnectMatchingConnections = async (target: {
  domain?: string
  domainSuffix?: string
  ip?: string
  sourceIP?: string
  process?: string
}): Promise<number> => {
  const domain = target.domain ? normalizeHost(target.domain) : ''
  const suffix = target.domainSuffix ? normalizeHost(target.domainSuffix) : ''
  const ip = target.ip ? normalizeHost(target.ip) : ''
  const srcIP = target.sourceIP ? normalizeHost(target.sourceIP) : ''
  const proc = target.process?.trim().toLowerCase() || ''

  const matched = activeConnections.value.filter((conn) => {
    const meta = (conn as ClashConnectionRawMessage).metadata

    if (!meta) return false
    const host = normalizeHost(meta.host || meta.sniffHost || '')
    const sniff = normalizeHost(meta.sniffHost || '')
    const dstIP = normalizeHost(meta.destinationIP || '')
    const connSrc = normalizeHost(meta.sourceIP || '')
    const connProc = (meta.process || '').trim().toLowerCase()

    if (domain && (host === domain || sniff === domain)) return true
    if (
      suffix &&
      (host === suffix ||
        host.endsWith(`.${suffix}`) ||
        sniff === suffix ||
        sniff.endsWith(`.${suffix}`))
    ) {
      return true
    }
    if (ip && (dstIP === ip || host === ip)) return true
    if (srcIP && connSrc === srcIP) return true
    if (proc && connProc === proc) return true

    return false
  })

  await Promise.allSettled(matched.map((conn) => disconnectById(conn.id)))
  return matched.length
}

export const deleteLiveRuleWithConfirm = async (
  rule: Rule,
  labels: { title: string; message: string },
): Promise<boolean> => {
  const { confirmed } = await showConfirmDialog({
    title: labels.title,
    message: `${labels.message}\n\n${getRuleRawText(rule)}`,
    confirmButtonClass: 'btn-error',
  })

  if (!confirmed) return false

  const state = await fetchRawRules()

  if (rule.index < 0 || rule.index >= state.rules.length) {
    return false
  }
  const nextRules = [...state.rules]

  nextRules.splice(rule.index, 1)
  await updateLiveRules({
    rules: nextRules,
    persist: state.persistable,
    hash: state.hash,
  })
  showNotification({
    content: 'ruleDeleted',
    type: 'alert-success',
    timeout: 2000,
  })
  return true
}
