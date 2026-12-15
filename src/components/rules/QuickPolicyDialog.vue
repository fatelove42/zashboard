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
      <div
        v-if="candidates.length > 0"
        class="flex flex-col gap-1.5"
      >
        <div class="text-base-content/60 text-xs font-medium">
          {{ $t('targetCandidates') }}
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in candidates"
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
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              for="qp-rule-type"
              class="text-base-content/70 text-xs"
            >
              {{ $t('type') }}
            </label>
            <input
              id="qp-rule-type"
              v-model="ruleType"
              list="qp-rule-type-list"
              type="text"
              class="input input-sm w-full font-mono"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              :aria-invalid="fieldInvalid.ruleType ? 'true' : 'false'"
              :aria-describedby="
                errorMsg && fieldInvalid.ruleType ? 'quick-policy-error' : undefined
              "
              @input="clearError('ruleType')"
            />
            <datalist id="qp-rule-type-list">
              <option
                v-for="tp in COMMON_RULE_TYPES"
                :key="tp"
                :value="tp"
              />
            </datalist>
          </div>

          <div class="flex flex-col gap-1">
            <label
              for="qp-rule-proxy"
              class="text-base-content/70 text-xs"
            >
              {{ $t('proxyGroup') }}
            </label>
            <select
              id="qp-rule-proxy"
              v-model="ruleProxy"
              class="select select-sm w-full"
            >
              <option
                v-for="p in availableProxies"
                :key="p"
                :value="p"
              >
                {{ p }}
              </option>
            </select>
          </div>
        </div>

        <div
          v-if="ruleType.trim().toUpperCase() !== 'MATCH'"
          class="flex flex-col gap-1"
        >
          <label
            for="qp-rule-payload"
            class="text-base-content/70 text-xs"
          >
            {{ $t('content') }}
          </label>
          <input
            id="qp-rule-payload"
            ref="rulePayloadInputRef"
            v-model="rulePayload"
            :list="ruleType.trim().toUpperCase() === 'RULE-SET' ? 'qp-ruleset-list' : undefined"
            type="text"
            class="input input-sm w-full font-mono"
            placeholder="example.com"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="fieldInvalid.rulePayload ? 'true' : 'false'"
            :aria-describedby="
              errorMsg && fieldInvalid.rulePayload ? 'quick-policy-error' : undefined
            "
            @input="clearError('rulePayload')"
          />
          <datalist id="qp-ruleset-list">
            <option
              v-for="rp in ruleProviderList"
              :key="rp.name"
              :value="rp.name"
            />
          </datalist>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

          <div
            v-if="showNoResolveOption"
            class="flex flex-col justify-end gap-1"
          >
            <div class="text-base-content/70 text-xs">{{ $t('ruleParams') }}</div>
            <div class="flex h-8 items-center gap-4">
              <label
                for="qp-opt-noresolve"
                class="flex cursor-pointer items-center gap-1.5 text-xs"
              >
                <input
                  id="qp-opt-noresolve"
                  v-model="optNoResolve"
                  type="checkbox"
                  class="checkbox checkbox-xs"
                />
                <span>no-resolve</span>
              </label>
              <label
                for="qp-opt-src"
                class="flex cursor-pointer items-center gap-1.5 text-xs"
              >
                <input
                  id="qp-opt-src"
                  v-model="optSrc"
                  type="checkbox"
                  class="checkbox checkbox-xs"
                />
                <span>src</span>
              </label>
            </div>
          </div>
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
          <input
            id="qp-dns-pattern"
            v-model="dnsPattern"
            type="text"
            class="input input-sm w-full font-mono"
            placeholder="+.example.com"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="fieldInvalid.dnsPattern ? 'true' : 'false'"
            :aria-describedby="
              errorMsg && fieldInvalid.dnsPattern ? 'quick-policy-error' : undefined
            "
            @input="clearError('dnsPattern')"
          />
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
import { dnsPoliciesState, fetchDNSPolicies, quickAddDNSPolicy } from '@/assembly/dns'
import {
  appendRuleProviderItems,
  fetchRawRules,
  insertLiveRule,
  rawRulesState,
  ruleProviderList,
} from '@/assembly/rules'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import SegmentedControl, { type SegmentOption } from '@/components/common/SegmentedControl.vue'
import {
  quickPolicyContext,
  quickPolicyOpen,
  type QuickPolicyTab,
} from '@/composables/use-quick-policy'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import {
  COMMON_RULE_TYPES,
  RULE_TYPES_WITH_NO_RESOLVE,
  disconnectMatchingConnections,
  formatProviderEntryForBehavior,
  getAvailableRuleProxies,
  getEditableRuleProviders,
  getRuleProviderProxyHint,
  serializeRuleLine,
  type PolicyCandidate,
} from '@/helper/rule-policy'
import type { InsertRulePosition, RuleProvider } from '@/types'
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
const dnsPattern = ref('')
const dnsServersText = ref('')
const dnsHostValuesText = ref('')
const dnsReplace = ref(true)

const persist = ref(true)
const clearDnsCache = ref(true)
const disconnectRelated = ref(true)
const submitting = ref(false)
const errorMsg = ref('')

const errorAlertRef = ref<HTMLElement>()
const rulePayloadInputRef = ref<HTMLInputElement>()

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
const matchedRuleIndex = computed(() => quickPolicyContext.value?.currentRuleIndex)
const availableProxies = computed(() => getAvailableRuleProxies())
const editableProviders = computed(() => getEditableRuleProviders())
const availableDnsServers = computed(() => dnsPoliciesState.value?.availableServers ?? [])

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
    payload: rulePayload.value,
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
  ruleType.value = candidate.ruleType
  rulePayload.value = candidate.payload
  optNoResolve.value = candidate.params?.includes('no-resolve') ?? false
  optSrc.value = candidate.params?.includes('src') ?? false

  if (candidate.dnsPattern) {
    dnsPattern.value = candidate.dnsPattern
  } else if (candidate.dnsDomain) {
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
  const ctx = quickPolicyContext.value

  activeTab.value = ctx?.defaultTab || 'rule'
  if (activeTab.value === 'dns' && !can('dnsPolicyEdit')) {
    activeTab.value = 'rule'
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
  await Promise.allSettled([
    fetchRawRules().catch(() => {}),
    can('dnsPolicyEdit') ? fetchDNSPolicies().catch(() => {}) : Promise.resolve(),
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
      await nextTick()
      rulePayloadInputRef.value?.focus()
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
