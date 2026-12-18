<template>
  <div class="flex flex-col gap-2.5">
    <!-- Row 1: Rule Type + Target Proxy / Sub-Rule -->
    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <div class="flex flex-col gap-1">
        <label
          :for="`${idPrefix}-type`"
          class="text-base-content/70 text-xs"
        >
          {{ $t('type') }}
        </label>
        <select
          :id="`${idPrefix}-type`"
          :value="normalizedType"
          class="select select-sm w-full font-mono text-xs"
          @change="onTypeChange(($event.target as HTMLSelectElement).value)"
        >
          <optgroup
            v-for="cat in RULE_TYPE_CATEGORIES"
            :key="cat.key"
            :label="$t(cat.labelKey)"
          >
            <option
              v-for="item in typesByCategory(cat.key)"
              :key="item.type"
              :value="item.type"
            >
              {{ item.type }}
            </option>
          </optgroup>
        </select>
      </div>

      <div class="flex flex-col gap-1">
        <label
          :for="`${idPrefix}-proxy`"
          class="text-base-content/70 text-xs"
        >
          {{ typeMeta.isSubRule ? 'SUB-RULE' : $t('proxyGroup') }}
        </label>
        <select
          :id="`${idPrefix}-proxy`"
          :value="proxy"
          class="select select-sm w-full text-xs"
          @change="$emit('update:proxy', ($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="target in targetOptions"
            :key="target"
            :value="target"
          >
            {{ target }}
          </option>
        </select>
      </div>
    </div>

    <!-- Row 2: Payload (varies by rule type) -->
    <template v-if="!typeMeta.isMatch">
      <!-- Special: GEOSITE smart picker -->
      <div
        v-if="normalizedType === 'GEOSITE'"
        class="bg-base-200/40 border-base-content/10 flex flex-col gap-2 rounded-lg border p-2.5"
      >
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-0 flex-1">
            <input
              :id="`${idPrefix}-payload`"
              v-model="geositeCode"
              type="text"
              class="input input-sm w-full font-mono text-xs"
              :placeholder="typeMeta.placeholder"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @focus="openGeositeDropdown"
              @blur="closeGeositeDropdownDelayed"
              @input="onGeositeCodeInput"
              @change="onGeositeCodeCommit"
              @keydown.enter="$emit('enter', $event)"
            />
            <div
              v-if="geositeDropdownOpen && geositeCatalog.length > 0"
              class="bg-base-100 border-base-content/15 absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border shadow-lg"
            >
              <button
                v-for="item in geositeCatalog"
                :key="item.code"
                type="button"
                class="hover:bg-base-200 flex w-full items-center justify-between px-2.5 py-1.5 text-left font-mono text-xs"
                @mousedown.prevent="selectGeositeCode(item.code)"
                @click="selectGeositeCode(item.code)"
              >
                <span class="truncate">{{ item.code }}</span>
                <span
                  v-if="item.loaded"
                  class="badge badge-xs badge-primary badge-soft shrink-0"
                >
                  loaded
                </span>
              </button>
            </div>
          </div>

          <label class="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
            <input
              v-model="geositeNegate"
              type="checkbox"
              class="checkbox checkbox-xs"
              @change="syncGeositePayload"
            />
            <span>{{ $t('geositeNegate') }}</span>
          </label>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1.5">
            <span class="text-base-content/60 text-xs">{{ $t('geositeAttr') }} (@)</span>
            <input
              v-model="geositeAttr"
              :list="`${idPrefix}-geosite-attrs`"
              type="text"
              class="input input-xs w-28 font-mono text-xs"
              placeholder="cn / !cn"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @input="syncGeositePayload"
            />
            <datalist :id="`${idPrefix}-geosite-attrs`">
              <option
                v-for="attr in geositeInspect?.attributes || []"
                :key="attr"
                :value="attr"
              />
              <option
                v-for="attr in geositeInspect?.attributes || []"
                :key="`!${attr}`"
                :value="`!${attr}`"
              />
            </datalist>
          </div>

          <span
            v-if="geositeInspect"
            class="text-base-content/60 text-[11px] tabular-nums"
          >
            {{ geositeInspect.count }} domains
            <template v-if="geositeInspect.attributes.length > 0">
              · @{{ geositeInspect.attributes.slice(0, 4).join(', @') }}
            </template>
          </span>
        </div>

        <div
          v-if="geositeInspect && geositeInspect.samples.length > 0"
          class="text-base-content/55 truncate font-mono text-[11px]"
          :title="geositeInspect.samples.slice(0, 10).join(', ')"
        >
          {{ geositeInspect.samples.slice(0, 5).join(', ') }}
        </div>
      </div>

      <!-- Special: Logic rules (AND / OR / NOT) -->
      <div
        v-else-if="typeMeta.isLogic"
        class="bg-base-200/40 border-base-content/10 flex flex-col gap-2 rounded-lg border p-2.5"
      >
        <div class="flex items-center justify-between">
          <span class="text-base-content/70 text-xs font-medium">{{ $t('logicConditions') }}</span>
          <button
            type="button"
            class="btn btn-xs btn-ghost"
            @click="logicRawMode = !logicRawMode"
          >
            {{ logicRawMode ? $t('structuredMode') : $t('rawTextMode') }}
          </button>
        </div>

        <template v-if="!logicRawMode">
          <div
            v-for="(cond, idx) in logicConditions"
            :key="idx"
            class="flex items-center gap-1.5"
          >
            <select
              v-model="cond.type"
              class="select select-xs w-36 shrink-0 font-mono text-xs"
              @change="syncLogicPayload"
            >
              <option
                v-for="sub in nonLogicTypes"
                :key="sub.type"
                :value="sub.type"
              >
                {{ sub.type }}
              </option>
            </select>
            <input
              v-model="cond.payload"
              type="text"
              class="input input-xs min-w-0 flex-1 font-mono text-xs"
              :placeholder="getRuleTypeMeta(cond.type).placeholder"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @input="syncLogicPayload"
            />
            <button
              v-if="logicConditions.length > 1"
              type="button"
              class="btn btn-xs btn-ghost btn-square text-error"
              @click="removeLogicCondition(idx)"
            >
              ×
            </button>
          </div>
          <div v-if="normalizedType !== 'NOT'">
            <button
              type="button"
              class="btn btn-xs btn-soft"
              @click="addLogicCondition"
            >
              + {{ $t('addCondition') }}
            </button>
          </div>
        </template>

        <input
          v-else
          :id="`${idPrefix}-payload`"
          :value="payload"
          type="text"
          class="input input-sm w-full font-mono text-xs"
          :placeholder="typeMeta.placeholder"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          @input="$emit('update:payload', ($event.target as HTMLInputElement).value)"
        />
      </div>

      <!-- Standard payload input -->
      <div
        v-else
        class="flex flex-col gap-1"
      >
        <label
          :for="`${idPrefix}-payload`"
          class="text-base-content/70 text-xs"
        >
          {{ $t('content') }}
        </label>
        <input
          :id="`${idPrefix}-payload`"
          :value="payload"
          :list="normalizedType === 'RULE-SET' ? `${idPrefix}-ruleset-list` : undefined"
          type="text"
          class="input input-sm w-full font-mono text-xs"
          :placeholder="typeMeta.placeholder"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          @input="$emit('update:payload', ($event.target as HTMLInputElement).value)"
          @keydown.enter="$emit('enter', $event)"
        />
        <datalist :id="`${idPrefix}-ruleset-list`">
          <option
            v-for="rp in ruleProviderList"
            :key="rp.name"
            :value="rp.name"
          />
        </datalist>

        <!-- Presets chips for GEOIP / NETWORK / IN-TYPE -->
        <div
          v-if="typeMeta.presets && typeMeta.presets.length > 0"
          class="flex flex-wrap gap-1 pt-0.5"
        >
          <button
            v-for="preset in typeMeta.presets"
            :key="preset"
            type="button"
            class="btn btn-xs h-5 min-h-5 px-1.5 font-mono text-[11px]"
            :class="
              payload.trim().toUpperCase() === preset.toUpperCase() ? 'btn-primary' : 'btn-soft'
            "
            @click="$emit('update:payload', preset)"
          >
            {{ preset }}
          </button>
        </div>
      </div>
    </template>

    <!-- Optional params: no-resolve / src -->
    <div
      v-if="typeMeta.supportsNoResolve || typeMeta.supportsSrc"
      class="flex items-center gap-4"
    >
      <label
        v-if="typeMeta.supportsNoResolve"
        class="flex cursor-pointer items-center gap-1.5 text-xs"
      >
        <input
          :checked="noResolve"
          type="checkbox"
          class="checkbox checkbox-xs"
          @change="$emit('update:noResolve', ($event.target as HTMLInputElement).checked)"
        />
        <span>no-resolve</span>
      </label>
      <label
        v-if="typeMeta.supportsSrc"
        class="flex cursor-pointer items-center gap-1.5 text-xs"
      >
        <input
          :checked="src"
          type="checkbox"
          class="checkbox checkbox-xs"
          @change="$emit('update:src', ($event.target as HTMLInputElement).checked)"
        />
        <span>src</span>
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  fetchGeoSiteCatalog,
  fetchRulesMeta,
  inspectGeoSiteCode,
  ruleProviderList,
} from '@/assembly/rules'
import {
  ALL_RULE_TYPES_META,
  RULE_TYPE_CATEGORIES,
  buildLogicPayload,
  getRuleTypeMeta,
  type LogicCondition,
  type RuleTypeCategory,
} from '@/helper/rule-types'
import type { GeoSiteCatalogItem, GeoSiteInspectResult } from '@/types'
import { computed, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    type: string
    payload: string
    proxy: string
    noResolve: boolean
    src: boolean
    availableProxies: string[]
    idPrefix?: string
  }>(),
  {
    idPrefix: 'rb',
  },
)

const emit = defineEmits<{
  'update:type': [value: string]
  'update:payload': [value: string]
  'update:proxy': [value: string]
  'update:noResolve': [value: boolean]
  'update:src': [value: boolean]
  enter: [event: KeyboardEvent]
}>()

const geositeCatalog = ref<GeoSiteCatalogItem[]>([])
const geositeInspect = ref<GeoSiteInspectResult | null>(null)
const subRulesList = ref<string[]>([])

const geositeCode = ref('')
const geositeNegate = ref(false)
const geositeAttr = ref('')
const geositeDropdownOpen = ref(false)
const lastEmittedPayload = ref<string | null>(null)
let geositeSearchTimer: ReturnType<typeof setTimeout> | null = null
let geositeBlurTimer: ReturnType<typeof setTimeout> | null = null

const logicRawMode = ref(false)
const logicConditions = ref<LogicCondition[]>([
  { type: 'DOMAIN-SUFFIX', payload: '' },
  { type: 'DST-PORT', payload: '443' },
])

const normalizedType = computed(() => props.type.trim().toUpperCase() || 'DOMAIN-SUFFIX')
const typeMeta = computed(() => getRuleTypeMeta(normalizedType.value))

const nonLogicTypes = computed(() =>
  ALL_RULE_TYPES_META.filter((m) => !m.isLogic && !m.isSubRule && !m.isMatch),
)

const typesByCategory = (cat: RuleTypeCategory) =>
  ALL_RULE_TYPES_META.filter((m) => m.category === cat)

const targetOptions = computed(() => {
  if (typeMeta.value.isSubRule) {
    return subRulesList.value.length > 0 ? subRulesList.value : props.availableProxies
  }
  return props.availableProxies
})

const parseGeositeFromPayload = (raw: string) => {
  let s = raw.trim()
  let negate = false
  if (s.startsWith('!')) {
    negate = true
    s = s.slice(1)
  }
  const atIdx = s.indexOf('@')
  if (atIdx >= 0) {
    geositeCode.value = s.slice(0, atIdx)
    geositeAttr.value = s.slice(atIdx + 1)
  } else {
    geositeCode.value = s
    geositeAttr.value = ''
  }
  geositeNegate.value = negate
}

const syncGeositePayload = () => {
  const code = geositeCode.value.trim()
  if (!code) {
    lastEmittedPayload.value = ''
    emit('update:payload', '')
    return
  }
  const prefix = geositeNegate.value && !code.startsWith('!') ? '!' : ''
  const attr = geositeAttr.value.trim() && !code.includes('@') ? `@${geositeAttr.value.trim()}` : ''
  const combined = `${prefix}${code}${attr}`
  lastEmittedPayload.value = combined
  emit('update:payload', combined)
}

const openGeositeDropdown = () => {
  if (geositeBlurTimer) {
    clearTimeout(geositeBlurTimer)
    geositeBlurTimer = null
  }
  geositeDropdownOpen.value = true
  loadGeositeCatalog(geositeCode.value.trim())
}

const closeGeositeDropdownDelayed = () => {
  geositeBlurTimer = setTimeout(() => {
    geositeDropdownOpen.value = false
  }, 150)
}

const onGeositeCodeInput = () => {
  syncGeositePayload()
  geositeDropdownOpen.value = true
  if (geositeSearchTimer) clearTimeout(geositeSearchTimer)
  geositeSearchTimer = setTimeout(() => {
    loadGeositeCatalog(geositeCode.value.trim())
  }, 150)
}

const selectGeositeCode = (code: string) => {
  geositeCode.value = code
  geositeDropdownOpen.value = false
  syncGeositePayload()
  onGeositeCodeCommit()
}

const onGeositeCodeCommit = async () => {
  const raw = geositeCode.value.trim().toLowerCase().replace(/^!/, '')
  const code = raw.includes('@') ? raw.slice(0, raw.indexOf('@')) : raw
  if (!code) {
    geositeInspect.value = null
    return
  }
  try {
    geositeInspect.value = await inspectGeoSiteCode(code, { limit: 10 })
  } catch {
    geositeInspect.value = null
  }
}

const syncLogicPayload = () => {
  emit('update:payload', buildLogicPayload(normalizedType.value, logicConditions.value))
}

const addLogicCondition = () => {
  logicConditions.value.push({ type: 'DOMAIN-SUFFIX', payload: '' })
}

const removeLogicCondition = (idx: number) => {
  logicConditions.value.splice(idx, 1)
  syncLogicPayload()
}

const onTypeChange = (nextType: string) => {
  emit('update:type', nextType)
  const meta = getRuleTypeMeta(nextType)
  if (!meta.supportsNoResolve) emit('update:noResolve', false)
  if (!meta.supportsSrc) emit('update:src', false)
  if (nextType === 'GEOSITE' && props.payload.includes('.')) {
    geositeCode.value = ''
    geositeAttr.value = ''
    geositeNegate.value = false
    geositeInspect.value = null
    lastEmittedPayload.value = ''
    emit('update:payload', '')
  }
  if (meta.isSubRule && subRulesList.value.length > 0) {
    emit('update:proxy', subRulesList.value[0])
  }
}

const loadGeositeCatalog = async (q = '') => {
  try {
    const data = await fetchGeoSiteCatalog({ q: q || undefined, limit: 80 })
    geositeCatalog.value = data.items || []
  } catch {
    // ignore if backend doesn't support geodata catalog
  }
}

const loadRulesMeta = async () => {
  try {
    const data = await fetchRulesMeta()
    subRulesList.value = data.subRules || []
  } catch {
    // ignore
  }
}

watch(
  () => [normalizedType.value, props.payload] as const,
  ([tp, pl]) => {
    if (tp === 'GEOSITE') {
      if (geositeCatalog.value.length === 0) {
        loadGeositeCatalog()
      }
      if (pl !== lastEmittedPayload.value) {
        parseGeositeFromPayload(pl)
      }
    }
  },
  { immediate: true },
)

onMounted(() => {
  loadRulesMeta()
  if (normalizedType.value === 'GEOSITE') {
    loadGeositeCatalog()
  }
})
</script>
