<template>
  <DialogWrapper
    v-if="isReady"
    v-model="quickPolicyOpen"
    :title="dialogTitle"
    box-class="max-w-160"
  >
    <form
      class="flex flex-col gap-3.5 text-sm"
      novalidate
      @submit.prevent="submit"
    >
      <!-- Current matched rule + Connection Probe (DIRECT / Proxy) -->
      <div
        v-if="quickPolicyContext?.source === 'connection'"
        class="bg-base-200/50 border-base-content/10 flex flex-col gap-2 rounded-lg border p-2.5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs">
            <span class="text-base-content/60">{{ $t('currentMatchedRule') }}: </span>
            <span class="font-mono font-medium">
              {{ quickPolicyContext.matchedRule || '-' }}
              <template v-if="quickPolicyContext.matchedRulePayload">
                ({{ quickPolicyContext.matchedRulePayload }})
              </template>
            </span>
            <span
              v-if="quickPolicyContext.currentProxy"
              class="text-base-content/60 ml-1"
            >
              → {{ quickPolicyContext.currentProxy }}
            </span>
          </div>
          <div class="flex items-center gap-1.5">
            <button
              v-if="quickPolicyContext.probeHost"
              type="button"
              class="btn btn-xs btn-soft"
              :disabled="matchingAllGeoSites"
              @click="runFullGeoSiteMatch"
            >
              <span
                v-if="matchingAllGeoSites"
                class="loading loading-spinner loading-xs"
              />
              {{ $t('geositeMatchedHint') }}
            </button>
            <button
              type="button"
              class="btn btn-xs btn-soft btn-primary"
              :disabled="probing"
              @click="runConnectionProbe"
            >
              <span
                v-if="probing"
                class="loading loading-spinner loading-xs"
              />
              {{ $t('probeConnectivity') }}
            </button>
          </div>
        </div>

        <div
          v-if="probeResults.length > 0"
          class="flex flex-wrap gap-1.5"
        >
          <div
            v-for="res in probeResults"
            :key="res.proxy"
            class="border-base-content/10 bg-base-100/80 flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs"
          >
            <span class="font-mono">{{ res.proxy }}</span>
            <span
              v-if="res.ok"
              class="text-success font-mono font-medium tabular-nums"
            >
              {{ res.delayMs }}ms
            </span>
            <span
              v-else
              class="text-error text-[11px]"
              :title="res.error"
            >
              {{ $t('probeFailed') }}
            </span>
            <button
              v-if="res.ok"
              type="button"
              class="btn btn-xs btn-ghost text-primary h-5 min-h-5 px-1"
              @click="selectProbedProxy(res.proxy)"
            >
              {{ $t('probeUseTarget') }}
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="allCandidates.length > 0"
        class="flex flex-col gap-1.5"
      >
        <div class="text-base-content/60 text-xs font-medium">
          {{ $t('targetCandidates') }}
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in allCandidates"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-6 py-0.5 font-mono text-xs"
            :class="selectedCandidateId === item.id ? 'btn-primary' : 'btn-soft'"
            @click="applyCandidate(item)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <SegmentedControl
        block
        :model-value="activeTab"
        :options="tabOptions"
        @update:model-value="activeTab = $event as QuickPolicyTab"
      />

      <div
        v-if="errorMsg"
        ref="errorAlertRef"
        id="quick-policy-error"
        role="alert"
        tabindex="-1"
        class="alert alert-error alert-soft px-3 py-2 text-xs break-all"
      >
        {{ errorMsg }}
      </div>

      <!-- Tab 1: Main rules -->
      <template v-if="activeTab === 'rule'">
        <RuleBuilderFields
          v-model:type="ruleType"
          v-model:payload="rulePayload"
          v-model:proxy="ruleProxy"
          v-model:no-resolve="optNoResolve"
          v-model:src="optSrc"
          :available-proxies="availableProxies"
          id-prefix="qp"
        />

        <div class="flex flex-col gap-1">
          <label
            for="qp-rule-position"
            class="text-base-content/70 text-xs"
          >
            {{ $t('ruleInsertPosition') }}
          </label>
          <select
            id="qp-rule-position"
            v-model="insertPosition"
            class="select select-sm w-full"
          >
            <option value="top">{{ $t('positionTop') }}</option>
            <option
              v-if="matchedRuleIndex !== undefined"
              value="before_index"
            >
              {{ $t('positionBeforeMatched', { index: matchedRuleIndex + 1 }) }}
            </option>
            <option value="before_match">{{ $t('positionBeforeMatch') }}</option>
            <option value="bottom">{{ $t('positionBottom') }}</option>
          </select>
        </div>

        <div class="bg-base-200/60 border-base-content/10 rounded-lg border px-3 py-2">
          <div class="text-base-content/50 text-[11px]">{{ $t('rulePreview') }}</div>
          <div class="mt-0.5 font-mono text-xs break-all">{{ rulePreview }}</div>
        </div>
      </template>

      <!-- Tab 2: Local rule-provider -->
      <template v-else-if="activeTab === 'provider'">
        <div
          v-if="editableProviders.length === 0"
          class="text-base-content/60 bg-base-200/50 rounded-lg p-4 text-center text-xs"
        >
          {{ $t('noEditableProviders') }}
        </div>
        <template v-else>
          <div class="flex flex-col gap-1">
            <label
              for="qp-provider-select"
              class="text-base-content/70 text-xs"
            >
              {{ $t('selectRuleProvider') }}
            </label>
            <select
              id="qp-provider-select"
              v-model="selectedProviderName"
              class="select select-sm w-full"
            >
              <option
                v-for="p in editableProviders"
                :key="p.name"
                :value="p.name"
              >
                {{ providerOptionLabel(p) }}
              </option>
            </select>
          </div>

          <div class="flex flex-col gap-1">
            <label
              for="qp-provider-entry"
              class="text-base-content/70 text-xs"
            >
              {{ $t('providerEntryValue') }}
            </label>
            <input
              id="qp-provider-entry"
              v-model="providerEntry"
              type="text"
              class="input input-sm w-full font-mono"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              :aria-invalid="fieldInvalid.providerEntry ? 'true' : 'false'"
              :aria-describedby="
                errorMsg && fieldInvalid.providerEntry ? 'quick-policy-error' : undefined
              "
              @input="clearError('providerEntry')"
            />
          </div>
        </template>
      </template>

      <!-- Tab 3: DNS policy -->
      <template v-else>
        <div
          v-if="dnsPoliciesState && !dnsPoliciesState.dnsEnabled"
          class="alert alert-warning alert-soft px-3 py-2 text-xs"
        >
          {{ $t('dnsDisabledWarning') }}
        </div>

        <div class="flex flex-col gap-1">
          <label
            for="qp-dns-kind"
            class="text-base-content/70 text-xs"
          >
            {{ $t('dnsPolicyKind') }}
          </label>
          <select
            id="qp-dns-kind"
            v-model="dnsKind"
            class="select select-sm w-full"
          >
            <option value="nameserver-policy">{{ $t('dnsNameserverPolicy') }}</option>
            <option value="fake-ip-filter">
              {{ $t('dnsFakeIpFilter') }}
              <template v-if="dnsPoliciesState?.fakeIpFilterMode">
                ({{ dnsPoliciesState.fakeIpFilterMode }})
              </template>
            </option>
            <option value="hosts">{{ $t('dnsHosts') }}</option>
          </select>
        </div>

        <div class="flex flex-col gap-1">
          <label
            for="qp-dns-pattern"
            class="text-base-content/70 text-xs"
          >
            {{ $t('dnsPattern') }}
          </label>
          <div
            v-if="dnsKind !== 'hosts'"
            class="flex flex-wrap gap-1 pb-0.5"
          >
            <button
              type="button"
              class="btn btn-xs h-5 min-h-5 px-2 text-[11px]"
              :class="dnsMatcherMode === 'domain' ? 'btn-primary' : 'btn-soft'"
              @click="setDnsMatcherMode('domain')"
            >
              Domain
            </button>
            <button
              type="button"
              class="btn btn-xs h-5 min-h-5 px-2 font-mono text-[11px]"
              :class="dnsMatcherMode === 'geosite' ? 'btn-primary' : 'btn-soft'"
              @click="setDnsMatcherMode('geosite')"
            >
              geosite:
            </button>
            <button
              type="button"
              class="btn btn-xs h-5 min-h-5 px-2 font-mono text-[11px]"
              :class="dnsMatcherMode === 'rule-set' ? 'btn-primary' : 'btn-soft'"
              @click="setDnsMatcherMode('rule-set')"
            >
              rule-set:
            </button>
          </div>

          <select
            v-if="dnsKind !== 'hosts' && dnsMatcherMode === 'rule-set'"
            id="qp-dns-pattern"
            :value="dnsPattern.replace(/^rule-set:/i, '')"
            class="select select-sm w-full font-mono text-xs"
            @change="selectDnsPattern(`rule-set:${($event.target as HTMLSelectElement).value}`)"
          >
            <option
              v-for="rp in allRuleProviders"
              :key="rp.name"
              :value="rp.name"
            >
              rule-set:{{ rp.name }} ({{ rp.behavior }})
            </option>
          </select>

          <input
            v-else
            id="qp-dns-pattern"
            v-model="dnsPattern"
            type="text"
            class="input input-sm w-full font-mono"
            :placeholder="
              dnsMatcherMode === 'geosite' ? 'geosite:cn / geosite:gfw' : '+.example.com'
            "
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="fieldInvalid.dnsPattern ? 'true' : 'false'"
            :aria-describedby="
              errorMsg && fieldInvalid.dnsPattern ? 'quick-policy-error' : undefined
            "
            @input="clearError('dnsPattern')"
          />

          <div
            v-if="dnsKind !== 'hosts' && dnsMatcherMode === 'geosite'"
            class="flex flex-wrap gap-1 pt-0.5"
          >
            <button
              v-for="code in [
                'cn',
                'gfw',
                'private',
                'geolocation-!cn',
                'google',
                'youtube',
                'microsoft@cn',
              ]"
              :key="code"
              type="button"
              class="btn btn-xs btn-soft h-5 min-h-5 px-1.5 font-mono text-[11px]"
              @click="selectDnsPattern(`geosite:${code}`)"
            >
              geosite:{{ code }}
            </button>
          </div>
        </div>

        <div
          v-if="dnsKind === 'nameserver-policy'"
          class="flex flex-col gap-1.5"
        >
          <label
            for="qp-dns-servers"
            class="text-base-content/70 text-xs"
          >
            {{ $t('dnsServers') }}
          </label>
          <input
            id="qp-dns-servers"
            v-model="dnsServersText"
            type="text"
            class="input input-sm w-full font-mono"
            :placeholder="$t('dnsServersHint')"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="fieldInvalid.dnsValues ? 'true' : 'false'"
            :aria-describedby="
              errorMsg && fieldInvalid.dnsValues ? 'quick-policy-error' : undefined
            "
            @input="clearError('dnsValues')"
          />
          <div
            v-if="availableDnsServers.length > 0"
            class="flex flex-wrap gap-1"
          >
            <button
              v-for="srv in availableDnsServers"
              :key="srv"
              type="button"
              class="btn btn-xs btn-soft font-mono text-[11px]"
              @click="appendDnsServer(srv)"
            >
              + {{ srv }}
            </button>
          </div>
        </div>

        <div
          v-else-if="dnsKind === 'hosts'"
          class="flex flex-col gap-1"
        >
          <label
            for="qp-dns-hosts"
            class="text-base-content/70 text-xs"
          >
            {{ $t('dnsHostValues') }}
          </label>
          <input
            id="qp-dns-hosts"
            v-model="dnsHostValuesText"
            type="text"
            class="input input-sm w-full font-mono"
            :placeholder="$t('dnsHostValuesHint')"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="fieldInvalid.dnsValues ? 'true' : 'false'"
            :aria-describedby="
              errorMsg && fieldInvalid.dnsValues ? 'quick-policy-error' : undefined
            "
            @input="clearError('dnsValues')"
          />
        </div>

        <label
          v-if="dnsKind !== 'fake-ip-filter'"
          for="qp-dns-replace"
          class="flex cursor-pointer items-center gap-2 text-xs"
        >
          <input
            id="qp-dns-replace"
            v-model="dnsReplace"
            type="checkbox"
            class="checkbox checkbox-xs"
          />
          <span>{{ $t('dnsReplaceExisting') }}</span>
        </label>
      </template>

      <!-- Common options -->
      <div class="border-base-content/10 flex flex-col gap-2 border-t pt-2.5">
        <label
          v-if="activeTab !== 'provider'"
          for="qp-persist"
          class="flex cursor-pointer items-center gap-2 text-xs"
        >
          <input
            id="qp-persist"
            v-model="persist"
            type="checkbox"
            class="checkbox checkbox-xs"
            :disabled="!canPersistCurrent"
          />
          <span>{{ $t('persistToFile') }}</span>
        </label>
        <div
          v-if="activeTab !== 'provider' && !canPersistCurrent"
          class="text-warning text-xs"
        >
          {{ currentPersistReason || $t('memoryOnlyWarning') }}
        </div>

        <label
          v-if="activeTab === 'dns'"
          for="qp-clear-dns"
          class="flex cursor-pointer items-center gap-2 text-xs"
        >
          <input
            id="qp-clear-dns"
            v-model="clearDnsCache"
            type="checkbox"
            class="checkbox checkbox-xs"
          />
          <span>{{ $t('clearDnsCacheAfterSave') }}</span>
        </label>

        <label
          v-if="matchedEditableRuleSet && activeTab !== 'dns'"
          for="qp-transfer-remove"
          class="flex cursor-pointer items-center gap-2 text-xs"
        >
          <input
            id="qp-transfer-remove"
            v-model="removeFromMatchedRuleSet"
            type="checkbox"
            class="checkbox checkbox-xs"
          />
          <span>{{ $t('transferRemoveFromSource', { name: matchedEditableRuleSet }) }}</span>
        </label>

        <label
          for="qp-disconnect"
          class="flex cursor-pointer items-center gap-2 text-xs"
        >
          <input
            id="qp-disconnect"
            v-model="disconnectRelated"
            type="checkbox"
            class="checkbox checkbox-xs"
          />
          <span>{{ $t('disconnectMatchingConnections') }}</span>
        </label>
      </div>

      <div class="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          @click="quickPolicyOpen = false"
        >
          {{ $t('cancel') }}
        </button>
        <button
          type="submit"
          class="btn btn-sm btn-primary"
          :disabled="submitting || (activeTab === 'provider' && editableProviders.length === 0)"
        >
          <span
            v-if="submitting"
            class="loading loading-spinner loading-xs"
          />
          {{ $t('saveAndApply') }}
        </button>
      </div>
    </form>
  </DialogWrapper>
</template>

<script setup lang="ts">
import { can } from '@/assembly/backend'
import { probeConnectionTarget } from '@/assembly/connections'
import { dnsPoliciesState, fetchDNSPolicies, quickAddDNSPolicy } from '@/assembly/dns'
import {
  appendRuleProviderItems,
  fetchRawRules,
  fetchRuleProviderContent,
  insertLiveRule,
  matchGeoSiteDomain,
  rawRulesState,
  ruleProviderList,
  updateRuleProviderContent,
} from '@/assembly/rules'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import SegmentedControl, { type SegmentOption } from '@/components/common/SegmentedControl.vue'
import RuleBuilderFields from '@/components/rules/RuleBuilderFields.vue'
import {
  quickPolicyContext,
  quickPolicyOpen,
  type QuickPolicyTab,
} from '@/composables/use-quick-policy'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import {
  RULE_TYPES_WITH_NO_RESOLVE,
  disconnectMatchingConnections,
  formatProviderEntryForBehavior,
  getAvailableRuleProxies,
  getEditableRuleProviders,
  getRuleProviderProxyHint,
  serializeRuleLine,
  type PolicyCandidate,
} from '@/helper/rule-policy'
import type { ConnectionProbeResult, InsertRulePosition, RuleProvider } from '@/types'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const isReady = ref(false)
onMounted(() => {
  isReady.value = true
})

const activeTab = ref<QuickPolicyTab>('rule')
const selectedCandidateId = ref('')
const ruleType = ref('DOMAIN-SUFFIX')
const rulePayload = ref('')
const ruleProxy = ref('DIRECT')
const insertPosition = ref<InsertRulePosition>('top')
const optNoResolve = ref(false)
const optSrc = ref(false)

const selectedProviderName = ref('')
const providerEntry = ref('')

const dnsKind = ref<'nameserver-policy' | 'fake-ip-filter' | 'hosts'>('nameserver-policy')
const dnsMatcherMode = ref<'domain' | 'geosite' | 'rule-set'>('domain')
const dnsPattern = ref('')
const dnsServersText = ref('')
const dnsHostValuesText = ref('')
const dnsReplace = ref(true)

const persist = ref(true)
const clearDnsCache = ref(true)
const disconnectRelated = ref(true)
const removeFromMatchedRuleSet = ref(true)
const submitting = ref(false)
const errorMsg = ref('')

const probing = ref(false)
const probeResults = ref<ConnectionProbeResult[]>([])
const matchedGeoSites = ref<string[]>([])
const matchingAllGeoSites = ref(false)

const errorAlertRef = ref<HTMLElement>()

const fieldInvalid = reactive({
  ruleType: false,
  rulePayload: false,
  providerEntry: false,
  dnsPattern: false,
  dnsValues: false,
})

const clearError = (field?: keyof typeof fieldInvalid) => {
  errorMsg.value = ''
  if (field) {
    fieldInvalid[field] = false
  } else {
    fieldInvalid.ruleType = false
    fieldInvalid.rulePayload = false
    fieldInvalid.providerEntry = false
    fieldInvalid.dnsPattern = false
    fieldInvalid.dnsValues = false
  }
}

const candidates = computed(() => quickPolicyContext.value?.candidates ?? [])
const allCandidates = computed<PolicyCandidate[]>(() => {
  const base = candidates.value
  if (matchedGeoSites.value.length === 0) return base
  const geoCandidates: PolicyCandidate[] = matchedGeoSites.value.map((code) => ({
    id: `geosite:${code}`,
    label: `GEOSITE · ${code}`,
    ruleType: 'GEOSITE',
    payload: code,
  }))
  return [...base, ...geoCandidates]
})
const matchedRuleIndex = computed(() => quickPolicyContext.value?.currentRuleIndex)
const availableProxies = computed(() => getAvailableRuleProxies())
const editableProviders = computed(() => getEditableRuleProviders())
const allRuleProviders = computed(() =>
  ruleProviderList.value.filter((p) => p.behavior !== 'IPCIDR'),
)
const availableDnsServers = computed(() => dnsPoliciesState.value?.availableServers ?? [])

const selectDnsPattern = (val: string) => {
  dnsPattern.value = val
  clearError('dnsPattern')
}

const setDnsMatcherMode = (mode: 'domain' | 'geosite' | 'rule-set') => {
  dnsMatcherMode.value = mode
  if (mode === 'rule-set') {
    const first = allRuleProviders.value[0]
    if (first && !dnsPattern.value.toLowerCase().startsWith('rule-set:')) {
      dnsPattern.value = `rule-set:${first.name}`
    }
  } else if (mode === 'geosite') {
    if (!dnsPattern.value.toLowerCase().startsWith('geosite:')) {
      dnsPattern.value = matchedGeoSites.value[0]
        ? `geosite:${matchedGeoSites.value[0]}`
        : 'geosite:cn'
    }
  } else if (
    dnsPattern.value.toLowerCase().startsWith('geosite:') ||
    dnsPattern.value.toLowerCase().startsWith('rule-set:')
  ) {
    dnsPattern.value = ''
  }
  clearError('dnsPattern')
}

const matchedEditableRuleSet = computed(() => {
  const ctx = quickPolicyContext.value
  if (!ctx || ctx.source !== 'connection') return ''
  if (ctx.matchedRule !== 'RuleSet' || !ctx.matchedRulePayload) return ''
  const provider = editableProviders.value.find((p) => p.name === ctx.matchedRulePayload)
  return provider ? provider.name : ''
})

const runFullGeoSiteMatch = async () => {
  const domain = quickPolicyContext.value?.probeHost?.trim()
  if (!domain || matchingAllGeoSites.value) return
  matchingAllGeoSites.value = true
  try {
    const data = await matchGeoSiteDomain(domain, true)
    matchedGeoSites.value = (data.matched || []).slice(0, 12)
  } catch (err) {
    showNotification({
      content: getRequestErrorMessage(err),
      type: 'alert-error',
    })
  } finally {
    matchingAllGeoSites.value = false
  }
}

const runConnectionProbe = async () => {
  const ctx = quickPolicyContext.value
  if (!ctx || probing.value) return
  const host = ctx.probeHost || ''
  const ip = ctx.probeIP || ''
  if (!host && !ip) return

  // Build candidate proxies: DIRECT, current proxy (if any), plus top proxy groups (up to 6 total)
  const testProxies: string[] = ['DIRECT']
  if (ctx.currentProxy && !testProxies.includes(ctx.currentProxy)) {
    testProxies.push(ctx.currentProxy)
  }
  for (const p of availableProxies.value) {
    if (testProxies.length >= 6) break
    if (['REJECT', 'REJECT-DROP', 'PASS'].includes(p)) continue
    if (!testProxies.includes(p)) {
      testProxies.push(p)
    }
  }

  probing.value = true
  probeResults.value = []
  try {
    const data = await probeConnectionTarget({
      host: host || undefined,
      ip: ip || undefined,
      port: ctx.probePort || 443,
      proxies: testProxies,
      timeout: 3500,
    })
    probeResults.value = data.results || []
  } catch (err) {
    showNotification({
      content: getRequestErrorMessage(err),
      type: 'alert-error',
    })
  } finally {
    probing.value = false
  }
}

const selectProbedProxy = (proxyName: string) => {
  activeTab.value = 'rule'
  ruleProxy.value = proxyName
}

const dialogTitle = computed(() => {
  const title = quickPolicyContext.value?.title

  return title ? `${t('quickAddPolicy')} · ${title}` : t('quickAddPolicy')
})

const tabOptions = computed<SegmentOption[]>(() => {
  const opts: SegmentOption[] = [
    { value: 'rule', label: t('ruleTargetRule') },
    { value: 'provider', label: t('ruleTargetProvider') },
  ]

  if (can('dnsPolicyEdit')) {
    opts.push({ value: 'dns', label: t('ruleTargetDns') })
  }

  return opts
})

const showNoResolveOption = computed(() =>
  RULE_TYPES_WITH_NO_RESOLVE.has(ruleType.value.trim().toUpperCase()),
)

const rulePreview = computed(() => {
  const params: string[] = []

  if (showNoResolveOption.value) {
    if (optNoResolve.value) params.push('no-resolve')
    if (optSrc.value) params.push('src')
  }

  return serializeRuleLine({
    type: ruleType.value,
    payload:
      ruleType.value.trim().toUpperCase() === 'MATCH'
        ? ''
        : rulePayload.value.trim() ||
          `<${ruleType.value.trim().toUpperCase() === 'GEOSITE' ? 'geosite' : 'payload'}>`,
    proxy: ruleProxy.value,
    params,
  })
})

const canPersistCurrent = computed(() => {
  if (activeTab.value === 'dns') {
    return dnsPoliciesState.value?.persistable ?? true
  }

  return rawRulesState.value?.persistable ?? true
})

const currentPersistReason = computed(() => {
  if (activeTab.value === 'dns') {
    return dnsPoliciesState.value?.reason || ''
  }

  return rawRulesState.value?.reason || ''
})

const providerOptionLabel = (provider: RuleProvider) => {
  const proxyHint = getRuleProviderProxyHint(provider.name)
  const suffix = proxyHint ? ` → ${proxyHint}` : ''

  return `${provider.name} (${provider.behavior} · ${provider.format}${suffix})`
}

const syncProviderEntry = () => {
  const provider = editableProviders.value.find((p) => p.name === selectedProviderName.value)

  if (!provider) return
  const params: string[] = []

  if (showNoResolveOption.value && optNoResolve.value) params.push('no-resolve')
  providerEntry.value = formatProviderEntryForBehavior(
    { ruleType: ruleType.value, payload: rulePayload.value, params },
    provider.behavior,
  )
}

const applyCandidate = (candidate: PolicyCandidate) => {
  selectedCandidateId.value = candidate.id
  if (candidate.ruleType === 'GEOSITE') {
    if (activeTab.value === 'dns') {
      dnsMatcherMode.value = 'geosite'
      dnsPattern.value = `geosite:${candidate.payload}`
    } else {
      activeTab.value = 'rule'
    }
  }
  ruleType.value = candidate.ruleType
  rulePayload.value = candidate.payload
  optNoResolve.value = candidate.params?.includes('no-resolve') ?? false
  optSrc.value = candidate.params?.includes('src') ?? false

  if (candidate.dnsPattern) {
    dnsMatcherMode.value = 'domain'
    dnsPattern.value = candidate.dnsPattern
  } else if (candidate.dnsDomain) {
    dnsMatcherMode.value = 'domain'
    dnsPattern.value = candidate.dnsDomain
  }

  if (candidate.ip && !dnsHostValuesText.value) {
    dnsHostValuesText.value = candidate.ip
  }

  syncProviderEntry()
  clearError()
}

watch(selectedProviderName, syncProviderEntry)
watch([ruleType, rulePayload, optNoResolve], () => {
  if (activeTab.value === 'provider') {
    syncProviderEntry()
  }
})

watch(quickPolicyOpen, async (open) => {
  if (!open) return

  clearError()
  probeResults.value = []
  matchedGeoSites.value = []
  removeFromMatchedRuleSet.value = true
  dnsMatcherMode.value = 'domain'
  const ctx = quickPolicyContext.value

  if (ctx?.defaultTab === 'dns' && can('dnsPolicyEdit')) {
    activeTab.value = 'dns'
  } else if (editableProviders.value.length > 0) {
    activeTab.value = 'provider'
  } else {
    activeTab.value = ctx?.defaultTab || 'rule'
  }
  dnsKind.value = ctx?.defaultDNSKind || 'nameserver-policy'
  dnsServersText.value = ''
  dnsHostValuesText.value = ctx?.defaultIP || ''
  dnsPattern.value = ''
  disconnectRelated.value = ctx?.source === 'connection' || ctx?.source === 'dns'

  // Pick a sensible default proxy (prefer DIRECT if currently proxied, or first non-DIRECT group if currently DIRECT)
  const proxies = availableProxies.value

  if (ctx?.currentProxy === 'DIRECT') {
    ruleProxy.value =
      proxies.find((p) => !['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].includes(p)) || 'DIRECT'
  } else {
    ruleProxy.value = proxies.includes('DIRECT') ? 'DIRECT' : proxies[0] || 'DIRECT'
  }

  insertPosition.value = ctx?.currentRuleIndex !== undefined ? 'before_index' : 'top'

  if (editableProviders.value.length > 0 && !selectedProviderName.value) {
    selectedProviderName.value = editableProviders.value[0].name
  }

  if (ctx && ctx.candidates.length > 0) {
    applyCandidate(ctx.candidates[0])
  } else {
    selectedCandidateId.value = ''
    ruleType.value = 'DOMAIN-SUFFIX'
    rulePayload.value = ''
    optNoResolve.value = false
    optSrc.value = false
    providerEntry.value = ''
  }

  // Refresh backend metadata silently
  const domainForGeoSite =
    ctx?.probeHost ||
    ctx?.candidates.find((c) => c.ruleType === 'DOMAIN' || c.ruleType === 'DOMAIN-SUFFIX')
      ?.payload ||
    ''

  await Promise.allSettled([
    fetchRawRules().catch(() => {}),
    can('dnsPolicyEdit') ? fetchDNSPolicies().catch(() => {}) : Promise.resolve(),
    domainForGeoSite
      ? matchGeoSiteDomain(domainForGeoSite)
          .then((data) => {
            matchedGeoSites.value = (data.matched || []).slice(0, 6)
          })
          .catch(() => {})
      : Promise.resolve(),
  ])

  persist.value = canPersistCurrent.value
  if (
    dnsKind.value === 'nameserver-policy' &&
    !dnsServersText.value &&
    availableDnsServers.value.length > 0
  ) {
    dnsServersText.value = availableDnsServers.value[0]
  }
})

watch(canPersistCurrent, (val) => {
  if (!val) persist.value = false
})

const appendDnsServer = (srv: string) => {
  const existing = dnsServersText.value
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (!existing.includes(srv)) {
    existing.push(srv)
    dnsServersText.value = existing.join(', ')
  }
  clearError('dnsValues')
}

const focusError = async () => {
  await nextTick()
  errorAlertRef.value?.focus()
}

const disconnectTargetIfEnabled = async () => {
  if (!disconnectRelated.value) return

  const tp = ruleType.value.trim().toUpperCase()
  const payload = rulePayload.value.trim()

  if (activeTab.value === 'dns') {
    const clean = dnsPattern.value
      .trim()
      .replace(/^\+\./, '')
      .replace(/^\*\./, '')
      .replace(/^\./, '')

    if (clean) {
      await disconnectMatchingConnections({ domainSuffix: clean })
    }
    return
  }

  if (tp === 'DOMAIN') {
    await disconnectMatchingConnections({ domain: payload })
  } else if (tp === 'DOMAIN-SUFFIX') {
    await disconnectMatchingConnections({ domainSuffix: payload })
  } else if (tp === 'IP-CIDR' || tp === 'IP-CIDR6') {
    await disconnectMatchingConnections({ ip: payload.split('/')[0] })
  } else if (tp === 'SRC-IP-CIDR') {
    await disconnectMatchingConnections({ sourceIP: payload.split('/')[0] })
  } else if (tp === 'PROCESS-NAME') {
    await disconnectMatchingConnections({ process: payload })
  }
}

const removeFromSourceRuleSetIfRequested = async () => {
  const sourceName = matchedEditableRuleSet.value
  if (!removeFromMatchedRuleSet.value || !sourceName) return
  if (activeTab.value === 'provider' && selectedProviderName.value === sourceName) return

  const targetPayload = rulePayload.value.trim().toLowerCase()
  if (!targetPayload) return

  try {
    const state = await fetchRuleProviderContent(sourceName)
    const filtered = state.items.filter((item) => {
      const clean = item
        .trim()
        .toLowerCase()
        .replace(/^\+\./, '')
        .replace(/^\*\./, '')
        .replace(/^\./, '')
      return clean !== targetPayload && !clean.endsWith(`,${targetPayload}`)
    })
    if (filtered.length < state.items.length) {
      await updateRuleProviderContent(sourceName, {
        items: filtered,
        hash: state.hash,
      })
    }
  } catch {
    // Non-fatal: destination rule was already applied safely
  }
}

const submit = async () => {
  if (submitting.value) return
  clearError()

  if (activeTab.value === 'rule') {
    const tp = ruleType.value.trim().toUpperCase()

    if (!tp) {
      fieldInvalid.ruleType = true
      errorMsg.value = 'Rule type is required'
      await focusError()
      return
    }
    if (tp !== 'MATCH' && !rulePayload.value.trim()) {
      fieldInvalid.rulePayload = true
      errorMsg.value = 'Rule payload is required'
      await focusError()
      document.getElementById('qp-payload')?.focus()
      return
    }
  } else if (activeTab.value === 'provider') {
    if (!selectedProviderName.value || !providerEntry.value.trim()) {
      fieldInvalid.providerEntry = true
      errorMsg.value = 'Rule entry value is required'
      await focusError()
      return
    }
  } else {
    if (!dnsPattern.value.trim()) {
      fieldInvalid.dnsPattern = true
      errorMsg.value = 'Domain / pattern is required'
      await focusError()
      return
    }
    if (dnsKind.value === 'nameserver-policy' && !dnsServersText.value.trim()) {
      fieldInvalid.dnsValues = true
      errorMsg.value = 'At least one nameserver is required'
      await focusError()
      return
    }
    if (dnsKind.value === 'hosts' && !dnsHostValuesText.value.trim()) {
      fieldInvalid.dnsValues = true
      errorMsg.value = 'At least one IP or domain value is required'
      await focusError()
      return
    }
  }

  submitting.value = true
  try {
    if (activeTab.value === 'rule') {
      const res = await insertLiveRule({
        rule: rulePreview.value,
        position: insertPosition.value,
        index: insertPosition.value === 'before_index' ? matchedRuleIndex.value : undefined,
        deduplicate: true,
        persist: canPersistCurrent.value ? persist.value : false,
      })

      await removeFromSourceRuleSetIfRequested()
      await disconnectTargetIfEnabled()
      showNotification({
        content: res.inserted || res.moved ? 'policyAddedSuccess' : 'policyAlreadyExists',
        type: 'alert-success',
        timeout: 2500,
      })
      quickPolicyOpen.value = false
    } else if (activeTab.value === 'provider') {
      const name = selectedProviderName.value
      const res = await appendRuleProviderItems(name, {
        items: [providerEntry.value.trim()],
        deduplicate: true,
      })

      await removeFromSourceRuleSetIfRequested()
      await disconnectTargetIfEnabled()
      showNotification({
        content: res.added > 0 ? 'providerAppendSuccess' : 'providerNoNewItems',
        params: { count: String(res.added), name },
        type: 'alert-success',
        timeout: 2500,
      })
      quickPolicyOpen.value = false
    } else {
      const rawValues =
        dnsKind.value === 'nameserver-policy'
          ? dnsServersText.value
          : dnsKind.value === 'hosts'
            ? dnsHostValuesText.value
            : ''
      const values = rawValues
        .split(/[,\n]/)
        .map((v) => v.trim())
        .filter(Boolean)

      await quickAddDNSPolicy({
        kind: dnsKind.value,
        pattern: dnsPattern.value.trim(),
        values: values.length > 0 ? values : undefined,
        position: 'top',
        replace: dnsReplace.value,
        persist: canPersistCurrent.value ? persist.value : false,
        clearCache: clearDnsCache.value,
      })

      await disconnectTargetIfEnabled()
      showNotification({
        content: 'policyAddedSuccess',
        type: 'alert-success',
        timeout: 2500,
      })
      quickPolicyOpen.value = false
    }
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await focusError()
  } finally {
    submitting.value = false
  }
}
</script>
