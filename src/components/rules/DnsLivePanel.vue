<template>
  <div class="flex flex-col gap-3">
    <!-- Top sub-navigation -->
    <div class="flex flex-wrap items-center gap-2">
      <SegmentedControl
        :model-value="subTab"
        :options="subTabOptions"
        @update:model-value="subTab = $event as 'live' | 'policies'"
      />

      <template v-if="subTab === 'live'">
        <div class="flex flex-wrap items-center gap-1">
          <button
            v-for="tp in typeFilterOptions"
            :key="tp.value"
            type="button"
            class="btn btn-xs"
            :class="dnsTypeFilter === tp.value ? 'btn-primary' : 'btn-ghost'"
            @click="dnsTypeFilter = tp.value"
          >
            {{ tp.label }}
          </button>
        </div>
        <div class="flex-1" />
        <button
          type="button"
          class="btn btn-xs btn-soft gap-1"
          @click="dnsRecordsPaused = !dnsRecordsPaused"
        >
          <PlayIcon
            v-if="dnsRecordsPaused"
            class="h-3.5 w-3.5"
          />
          <PauseIcon
            v-else
            class="h-3.5 w-3.5"
          />
          {{ dnsRecordsPaused ? $t('dnsResumeStream') : $t('dnsPauseStream') }}
        </button>
        <button
          type="button"
          class="btn btn-xs btn-ghost gap-1"
          @click="handleClearRecords"
        >
          <TrashIcon class="h-3.5 w-3.5" />
          {{ $t('dnsClearRecords') }}
        </button>
      </template>

      <template v-else>
        <SegmentedControl
          :model-value="policyMode"
          :options="policyModeOptions"
          @update:model-value="switchPolicyMode($event as 'structured' | 'text')"
        />
        <div class="flex-1" />
        <button
          type="button"
          class="btn btn-xs btn-ghost gap-1"
          :disabled="policyLoading"
          @click="loadPolicies"
        >
          <ArrowPathIcon :class="['h-3.5 w-3.5', policyLoading && 'animate-spin']" />
          {{ $t('reloadFromCore') }}
        </button>
      </template>
    </div>

    <!-- Sub-tab 1: Real-time DNS resolutions -->
    <template v-if="subTab === 'live'">
      <div
        v-if="filteredRecords.length === 0"
        class="base-container text-base-content/50 p-8 text-center text-sm"
      >
        {{ $t('dnsNoRecords') }}
      </div>
      <div
        v-else
        class="flex flex-col gap-2"
      >
        <div
          v-for="rec in filteredRecords"
          :key="rec.id"
          class="base-container hover:bg-base-200/40 px-3.5 py-2.5 text-sm transition-colors"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base-content/45 font-mono text-xs tabular-nums">
              {{ formatTime(rec.time) }}
            </span>
            <span class="badge badge-xs badge-soft font-mono">
              {{ rec.qType }}
            </span>
            <span
              class="badge badge-xs font-mono uppercase"
              :class="dnsTypeBadgeClass(rec.dnsType)"
            >
              {{ rec.dnsType }}
            </span>
            <span
              class="min-w-0 flex-1 truncate font-mono text-xs font-medium sm:text-sm"
              :title="rec.domain"
            >
              <HighlightText
                :text="rec.domain"
                :filter="rulesFilter"
              />
            </span>
            <span class="text-base-content/50 font-mono text-xs tabular-nums">
              {{ rec.elapsedMs.toFixed(1) }} ms
            </span>
            <div
              v-if="can('localRuleEdit') || can('dnsPolicyEdit')"
              class="flex shrink-0 items-center gap-1"
            >
              <button
                type="button"
                class="btn btn-xs btn-soft gap-1"
                :title="$t('quickAddPolicy')"
                @click="openQuickPolicyForDNS(rec.domain, rec.answers[0], 'rule')"
              >
                <PlusIcon class="h-3.5 w-3.5" />
                <span class="hidden sm:inline">{{ $t('quickAddPolicy') }}</span>
              </button>
              <button
                v-if="can('dnsPolicyEdit')"
                type="button"
                class="btn btn-xs btn-ghost font-mono"
                :title="$t('ruleTargetDns')"
                @click="
                  openQuickPolicyForDNS(
                    rec.domain,
                    rec.answers[0],
                    'dns',
                    rec.dnsType === 'fakeip' ? 'fake-ip-filter' : 'nameserver-policy',
                  )
                "
              >
                DNS+
              </button>
            </div>
          </div>

          <div
            v-if="rec.answers.length > 0 || rec.error"
            class="mt-1.5 flex flex-wrap items-center gap-1.5"
          >
            <span
              v-if="rec.error"
              class="text-error font-mono text-xs break-all"
            >
              {{ rec.error }}
            </span>
            <button
              v-for="(ans, idx) in rec.answers"
              :key="`${rec.id}-${idx}`"
              type="button"
              class="badge badge-sm badge-ghost hover:badge-primary cursor-pointer gap-1 font-mono text-xs"
              :title="$t('quickAddPolicy')"
              @click="openQuickPolicyForDNS(rec.domain, ans, 'rule')"
            >
              <HighlightText
                :text="ans"
                :filter="rulesFilter"
              />
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Sub-tab 2: DNS Policies Editor -->
    <form
      v-else
      class="flex flex-col gap-3 text-sm"
      novalidate
      @submit.prevent="savePolicies"
    >
      <div
        v-if="dnsPoliciesState && !dnsPoliciesState.dnsEnabled"
        class="alert alert-warning alert-soft px-3 py-2 text-xs"
      >
        {{ $t('dnsDisabledWarning') }}
      </div>

      <div
        v-if="policyError"
        ref="policyErrorRef"
        role="alert"
        tabindex="-1"
        class="alert alert-error alert-soft px-3 py-2 text-xs break-all"
      >
        {{ policyError }}
      </div>

      <template v-if="policyMode === 'structured'">
        <!-- Section 1: nameserver-policy -->
        <div class="base-container flex flex-col gap-2.5 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="text-sm font-semibold">{{ $t('dnsNameserverPolicy') }}</div>
            <span class="text-base-content/50 text-xs tabular-nums">
              {{ nspDraft.length }}
            </span>
          </div>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              v-model="newNsp.pattern"
              list="dns-nsp-matcher-presets"
              type="text"
              class="input input-xs font-mono sm:col-span-4"
              placeholder="+.example.com / geosite:cn / rule-set:WeChat"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
            />
            <datalist id="dns-nsp-matcher-presets">
              <option value="geosite:cn" />
              <option value="geosite:gfw" />
              <option value="geosite:private" />
              <option value="geosite:geolocation-!cn" />
              <option value="geosite:google" />
              <option value="geosite:youtube" />
              <option value="geosite:microsoft@cn" />
              <option
                v-for="rp in domainRuleProviders"
                :key="rp.name"
                :value="`rule-set:${rp.name}`"
              />
            </datalist>
            <input
              v-model="newNsp.servers"
              type="text"
              class="input input-xs font-mono sm:col-span-6"
              :placeholder="$t('dnsServersHint')"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @keydown.enter="onAddNspEnter"
            />
            <button
              type="button"
              class="btn btn-xs btn-primary sm:col-span-2"
              @click="addNspEntry"
            >
              <PlusIcon class="h-3.5 w-3.5" />
              {{ $t('addEntry') }}
            </button>
          </div>

          <div
            v-if="availableServers.length > 0"
            class="flex flex-wrap gap-1"
          >
            <button
              v-for="srv in availableServers"
              :key="srv"
              type="button"
              class="btn btn-xs btn-soft font-mono text-[11px]"
              @click="appendNewNspServer(srv)"
            >
              + {{ srv }}
            </button>
          </div>

          <div
            v-if="nspDraft.length > 0"
            class="divide-base-content/8 border-base-content/10 divide-y rounded-lg border"
          >
            <div
              v-for="(item, idx) in nspDraft"
              :key="`${item.pattern}-${idx}`"
              class="flex flex-wrap items-center gap-2 px-3 py-2"
            >
              <span class="font-mono text-xs font-medium">{{ item.pattern }}</span>
              <span class="text-base-content/40 text-xs">→</span>
              <span class="text-base-content/75 min-w-0 flex-1 font-mono text-xs break-all">
                {{ item.servers.join(', ') }}
              </span>
              <div class="flex items-center gap-0.5">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :disabled="idx === 0"
                  @click="moveNsp(idx, idx - 1)"
                >
                  <ChevronUpIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :disabled="idx === nspDraft.length - 1"
                  @click="moveNsp(idx, idx + 1)"
                >
                  <ChevronDownIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square text-error"
                  @click="nspDraft.splice(idx, 1)"
                >
                  <TrashIcon class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Section 2: fake-ip-filter -->
        <div class="base-container flex flex-col gap-2.5 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-sm font-semibold">{{ $t('dnsFakeIpFilter') }}</span>
              <span
                v-if="dnsPoliciesState?.fakeIpFilterMode"
                class="badge badge-xs badge-soft"
              >
                {{ $t('dnsFilterModeLabel') }}: {{ dnsPoliciesState.fakeIpFilterMode }}
              </span>
            </div>
            <span class="text-base-content/50 text-xs tabular-nums">
              {{ fakeIpFilterDraft.length }}
            </span>
          </div>

          <div class="flex gap-2">
            <input
              v-model="newFakeIpItem"
              type="text"
              class="input input-xs min-w-0 flex-1 font-mono"
              placeholder="+.stun.* / *.lan"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @keydown.enter="onAddFakeIpEnter"
            />
            <button
              type="button"
              class="btn btn-xs btn-primary"
              @click="addFakeIpItem"
            >
              <PlusIcon class="h-3.5 w-3.5" />
              {{ $t('addEntry') }}
            </button>
          </div>

          <div
            v-if="fakeIpFilterDraft.length > 0"
            class="flex flex-wrap gap-1.5"
          >
            <span
              v-for="(item, idx) in fakeIpFilterDraft"
              :key="`${item}-${idx}`"
              class="badge badge-soft gap-1 font-mono text-xs"
            >
              {{ item }}
              <button
                type="button"
                class="hover:text-error cursor-pointer"
                :aria-label="$t('deleteRule')"
                @click="fakeIpFilterDraft.splice(idx, 1)"
              >
                <XMarkIcon class="h-3 w-3" />
              </button>
            </span>
          </div>
        </div>

        <!-- Section 3: hosts -->
        <div class="base-container flex flex-col gap-2.5 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="text-sm font-semibold">{{ $t('dnsHosts') }}</div>
            <span class="text-base-content/50 text-xs tabular-nums">
              {{ hostsDraft.length }}
            </span>
          </div>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              v-model="newHost.domain"
              type="text"
              class="input input-xs font-mono sm:col-span-4"
              placeholder="nas.local"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
            />
            <input
              v-model="newHost.values"
              type="text"
              class="input input-xs font-mono sm:col-span-6"
              :placeholder="$t('dnsHostValuesHint')"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @keydown.enter="onAddHostEnter"
            />
            <button
              type="button"
              class="btn btn-xs btn-primary sm:col-span-2"
              @click="addHostEntry"
            >
              <PlusIcon class="h-3.5 w-3.5" />
              {{ $t('addEntry') }}
            </button>
          </div>

          <div
            v-if="hostsDraft.length > 0"
            class="divide-base-content/8 border-base-content/10 divide-y rounded-lg border"
          >
            <div
              v-for="(item, idx) in hostsDraft"
              :key="`${item.domain}-${idx}`"
              class="flex flex-wrap items-center gap-2 px-3 py-2"
            >
              <span class="font-mono text-xs font-medium">{{ item.domain }}</span>
              <span class="text-base-content/40 text-xs">→</span>
              <span class="text-base-content/75 min-w-0 flex-1 font-mono text-xs break-all">
                {{ item.values.join(', ') }}
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error"
                @click="hostsDraft.splice(idx, 1)"
              >
                <TrashIcon class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- Raw text mode for DNS policies -->
      <div
        v-else
        class="grid grid-cols-1 gap-3 lg:grid-cols-3"
      >
        <div class="base-container flex flex-col gap-1.5 p-3">
          <label
            for="dns-raw-nsp"
            class="text-xs font-semibold"
          >
            {{ $t('dnsNameserverPolicy') }}
          </label>
          <span class="text-base-content/50 text-[11px]">pattern = server1, server2</span>
          <textarea
            id="dns-raw-nsp"
            v-model="rawNspText"
            rows="12"
            class="textarea textarea-bordered font-mono text-xs leading-5"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
        </div>
        <div class="base-container flex flex-col gap-1.5 p-3">
          <label
            for="dns-raw-fakeip"
            class="text-xs font-semibold"
          >
            {{ $t('dnsFakeIpFilter') }}
          </label>
          <span class="text-base-content/50 text-[11px]">one pattern per line</span>
          <textarea
            id="dns-raw-fakeip"
            v-model="rawFakeIpText"
            rows="12"
            class="textarea textarea-bordered font-mono text-xs leading-5"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
        </div>
        <div class="base-container flex flex-col gap-1.5 p-3">
          <label
            for="dns-raw-hosts"
            class="text-xs font-semibold"
          >
            {{ $t('dnsHosts') }}
          </label>
          <span class="text-base-content/50 text-[11px]">domain = ip1, ip2</span>
          <textarea
            id="dns-raw-hosts"
            v-model="rawHostsText"
            rows="12"
            class="textarea textarea-bordered font-mono text-xs leading-5"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
        </div>
      </div>

      <!-- Save bar -->
      <div class="base-container flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div class="flex flex-wrap items-center gap-4">
          <label
            for="dns-persist"
            class="flex cursor-pointer items-center gap-2 text-xs"
          >
            <input
              id="dns-persist"
              v-model="policyPersist"
              type="checkbox"
              class="checkbox checkbox-xs"
              :disabled="!policyPersistable"
            />
            <span>{{ $t('persistToFile') }}</span>
          </label>
          <label
            for="dns-clear-cache"
            class="flex cursor-pointer items-center gap-2 text-xs"
          >
            <input
              id="dns-clear-cache"
              v-model="policyClearCache"
              type="checkbox"
              class="checkbox checkbox-xs"
            />
            <span>{{ $t('clearDnsCacheAfterSave') }}</span>
          </label>
        </div>

        <button
          type="submit"
          class="btn btn-sm btn-primary"
          :disabled="policySaving || policyLoading"
        >
          <span
            v-if="policySaving"
            class="loading loading-spinner loading-xs"
          />
          {{ $t('saveAndApply') }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { can } from '@/assembly/backend'
import { ruleProviderList } from '@/assembly/rules'
import {
  clearDNSRecords,
  dnsPoliciesState,
  dnsRecords,
  dnsRecordsPaused,
  fetchDNSPolicies,
  startDNSRecordsStream,
  stopDNSRecordsStream,
  updateDNSPolicies,
} from '@/assembly/dns'
import HighlightText from '@/components/common/HighlightText.vue'
import SegmentedControl, { type SegmentOption } from '@/components/common/SegmentedControl.vue'
import { openQuickPolicyForDNS } from '@/composables/use-quick-policy'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage, notifyRequestError } from '@/helper/request-error'
import { toSearchRegex } from '@/helper/search'
import { rulesFilter } from '@/store/rules'
import type { HostEntry, NameServerPolicyEntry } from '@/types'
import {
  ArrowPathIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import dayjs from 'dayjs'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const subTab = ref<'live' | 'policies'>('live')
const dnsTypeFilter = ref<string>('all')

const subTabOptions = computed<SegmentOption[]>(() => {
  const opts: SegmentOption[] = [
    { value: 'live', label: t('dnsRealtimeRecords'), count: dnsRecords.value.length },
  ]

  if (can('dnsPolicyEdit')) {
    opts.push({ value: 'policies', label: t('dnsPoliciesManage') })
  }

  return opts
})

const typeFilterOptions = computed(() => [
  { value: 'all', label: t('dnsAllTypes') },
  { value: 'fakeip', label: 'FakeIP' },
  { value: 'host', label: 'Hosts' },
  { value: 'cache', label: 'Cache' },
  { value: 'raw', label: 'Upstream' },
])

const filteredRecords = computed(() => {
  const regex = toSearchRegex(rulesFilter.value)

  return dnsRecords.value.filter((rec) => {
    if (dnsTypeFilter.value !== 'all' && rec.dnsType.toLowerCase() !== dnsTypeFilter.value) {
      return false
    }
    if (!regex) return true
    return regex.testAny([rec.domain, rec.qType, rec.dnsType, rec.rcode, ...rec.answers])
  })
})

const formatTime = (iso: string) => dayjs(iso).format('HH:mm:ss')

const dnsTypeBadgeClass = (tp: string) => {
  switch (tp.toLowerCase()) {
    case 'fakeip':
      return 'badge-secondary'
    case 'host':
      return 'badge-accent'
    case 'cache':
      return 'badge-info'
    default:
      return 'badge-neutral'
  }
}

const handleClearRecords = async () => {
  try {
    await clearDNSRecords()
  } catch (e) {
    notifyRequestError(e)
  }
}

// DNS Policies editor state
const policyMode = ref<'structured' | 'text'>('structured')
const policyLoading = ref(false)
const policySaving = ref(false)
const policyError = ref('')
const policyErrorRef = ref<HTMLElement>()
const policyHash = ref('')
const policyPersistable = ref(true)
const policyPersist = ref(true)
const policyClearCache = ref(true)

const nspDraft = ref<NameServerPolicyEntry[]>([])
const fakeIpFilterDraft = ref<string[]>([])
const hostsDraft = ref<HostEntry[]>([])

const rawNspText = ref('')
const rawFakeIpText = ref('')
const rawHostsText = ref('')

const newNsp = reactive({ pattern: '', servers: '' })
const newFakeIpItem = ref('')
const newHost = reactive({ domain: '', values: '' })

const availableServers = computed(() => dnsPoliciesState.value?.availableServers ?? [])
const domainRuleProviders = computed(() =>
  ruleProviderList.value.filter((p) => p.behavior !== 'IPCIDR'),
)

const policyModeOptions = computed<SegmentOption[]>(() => [
  { value: 'structured', label: t('structuredMode') },
  { value: 'text', label: t('rawTextMode') },
])

const syncPolicyTextFromDraft = () => {
  rawNspText.value = nspDraft.value.map((e) => `${e.pattern} = ${e.servers.join(', ')}`).join('\n')
  rawFakeIpText.value = fakeIpFilterDraft.value.join('\n')
  rawHostsText.value = hostsDraft.value
    .map((e) => `${e.domain} = ${e.values.join(', ')}`)
    .join('\n')
}

const parseKVText = (text: string): { key: string; vals: string[] }[] => {
  const out: { key: string; vals: string[] }[] = []

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()

    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')

    if (eqIdx <= 0) {
      throw new Error(`Invalid line "${line}": expected "pattern = value1, value2"`)
    }
    const key = line.slice(0, eqIdx).trim()
    const vals = line
      .slice(eqIdx + 1)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (!key || vals.length === 0) {
      throw new Error(`Invalid line "${line}": key and values cannot be empty`)
    }
    out.push({ key, vals })
  }

  return out
}

const switchPolicyMode = (nextMode: 'structured' | 'text') => {
  if (nextMode === policyMode.value) return
  policyError.value = ''
  if (nextMode === 'text') {
    syncPolicyTextFromDraft()
    policyMode.value = 'text'
  } else {
    try {
      nspDraft.value = parseKVText(rawNspText.value).map(({ key, vals }) => ({
        pattern: key,
        servers: vals,
      }))
      fakeIpFilterDraft.value = rawFakeIpText.value
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
      hostsDraft.value = parseKVText(rawHostsText.value).map(({ key, vals }) => ({
        domain: key,
        values: vals,
      }))
      policyMode.value = 'structured'
    } catch (e) {
      policyError.value = e instanceof Error ? e.message : String(e)
    }
  }
}

const loadPolicies = async () => {
  if (!can('dnsPolicyEdit')) return
  policyLoading.value = true
  policyError.value = ''
  try {
    const state = await fetchDNSPolicies()

    nspDraft.value = state.nameserverPolicy.map((e) => ({
      pattern: e.pattern,
      servers: [...e.servers],
    }))
    fakeIpFilterDraft.value = [...state.fakeIpFilter]
    hostsDraft.value = state.hosts.map((e) => ({ domain: e.domain, values: [...e.values] }))
    policyHash.value = state.hash
    policyPersistable.value = state.persistable
    policyPersist.value = state.persistable
    syncPolicyTextFromDraft()
  } catch (e) {
    policyError.value = getRequestErrorMessage(e)
  } finally {
    policyLoading.value = false
  }
}

const appendNewNspServer = (srv: string) => {
  const list = newNsp.servers
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  if (!list.includes(srv)) {
    list.push(srv)
    newNsp.servers = list.join(', ')
  }
}

const addNspEntry = () => {
  const pattern = newNsp.pattern.trim()
  const servers = newNsp.servers
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (!pattern || servers.length === 0) return
  const idx = nspDraft.value.findIndex((e) => e.pattern === pattern)

  if (idx >= 0) {
    nspDraft.value[idx] = { pattern, servers }
  } else {
    nspDraft.value.unshift({ pattern, servers })
  }
  newNsp.pattern = ''
  newNsp.servers = ''
}

const onAddNspEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  addNspEntry()
}

const moveNsp = (from: number, to: number) => {
  if (to < 0 || to >= nspDraft.value.length) return
  const [item] = nspDraft.value.splice(from, 1)

  nspDraft.value.splice(to, 0, item)
}

const addFakeIpItem = () => {
  const val = newFakeIpItem.value.trim()

  if (!val) return
  if (!fakeIpFilterDraft.value.includes(val)) {
    fakeIpFilterDraft.value.push(val)
  }
  newFakeIpItem.value = ''
}

const onAddFakeIpEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  addFakeIpItem()
}

const addHostEntry = () => {
  const domain = newHost.domain.trim()
  const values = newHost.values
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (!domain || values.length === 0) return
  const idx = hostsDraft.value.findIndex((e) => e.domain === domain)

  if (idx >= 0) {
    hostsDraft.value[idx] = { domain, values }
  } else {
    hostsDraft.value.push({ domain, values })
  }
  newHost.domain = ''
  newHost.values = ''
}

const onAddHostEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  addHostEntry()
}

const savePolicies = async () => {
  if (policySaving.value || policyLoading.value) return
  policyError.value = ''

  let nextNsp = nspDraft.value
  let nextFakeIp = fakeIpFilterDraft.value
  let nextHosts = hostsDraft.value

  if (policyMode.value === 'text') {
    try {
      nextNsp = parseKVText(rawNspText.value).map(({ key, vals }) => ({
        pattern: key,
        servers: vals,
      }))
      nextFakeIp = rawFakeIpText.value
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
      nextHosts = parseKVText(rawHostsText.value).map(({ key, vals }) => ({
        domain: key,
        values: vals,
      }))
    } catch (e) {
      policyError.value = e instanceof Error ? e.message : String(e)
      await nextTick()
      policyErrorRef.value?.focus()
      return
    }
  }

  policySaving.value = true
  try {
    const state = await updateDNSPolicies({
      nameserverPolicy: nextNsp,
      fakeIpFilter: nextFakeIp,
      hosts: nextHosts,
      persist: policyPersistable.value ? policyPersist.value : false,
      clearCache: policyClearCache.value,
      hash: policyHash.value,
    })

    nspDraft.value = state.nameserverPolicy.map((e) => ({
      pattern: e.pattern,
      servers: [...e.servers],
    }))
    fakeIpFilterDraft.value = [...state.fakeIpFilter]
    hostsDraft.value = state.hosts.map((e) => ({ domain: e.domain, values: [...e.values] }))
    policyHash.value = state.hash
    syncPolicyTextFromDraft()
    showNotification({
      content: 'savedAndApplied',
      type: 'alert-success',
      timeout: 2500,
    })
  } catch (e) {
    policyError.value = getRequestErrorMessage(e)
    await nextTick()
    policyErrorRef.value?.focus()
  } finally {
    policySaving.value = false
  }
}

onMounted(() => {
  startDNSRecordsStream()
  loadPolicies()
})

onUnmounted(() => {
  stopDNSRecordsStream()
})
</script>
