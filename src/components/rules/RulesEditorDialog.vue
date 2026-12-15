<template>
  <DialogWrapper
    v-model="rulesEditorOpen"
    :title="$t('liveEditRules')"
    :no-padding="true"
    box-class="max-w-4xl"
  >
    <form
      class="flex h-[78dvh] max-h-[78dvh] flex-col overflow-hidden text-sm"
      novalidate
      @submit.prevent="save"
    >
      <!-- Top bar -->
      <div class="border-base-content/10 flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <SegmentedControl
          :model-value="mode"
          :options="modeOptions"
          @update:model-value="switchMode($event as 'structured' | 'text')"
        />
        <span class="text-base-content/50 text-xs tabular-nums">
          {{ $t('lineCount', { count: currentRuleCount }) }}
        </span>
        <span
          v-if="hasChanges"
          class="badge badge-warning badge-xs"
        >
          {{ $t('unsavedChanges') }}
        </span>
        <div class="flex-1" />
        <button
          type="button"
          class="btn btn-xs btn-ghost gap-1"
          :disabled="loading"
          @click="loadFromBackend"
        >
          <ArrowPathIcon :class="['h-3.5 w-3.5', loading && 'animate-spin']" />
          {{ $t('reloadFromCore') }}
        </button>
      </div>

      <div
        v-if="errorMsg"
        ref="errorRef"
        role="alert"
        tabindex="-1"
        class="alert alert-error alert-soft mx-4 mt-3 px-3 py-2 text-xs break-all"
      >
        {{ errorMsg }}
      </div>

      <!-- Structured mode -->
      <div
        v-if="mode === 'structured'"
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <!-- Quick add bar -->
        <div
          class="border-base-content/10 bg-base-200/30 grid grid-cols-1 gap-2 border-b p-3 sm:grid-cols-12"
        >
          <div class="sm:col-span-3">
            <input
              v-model="newRule.type"
              list="re-rule-types"
              type="text"
              class="input input-xs w-full font-mono"
              :placeholder="$t('type')"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
            />
            <datalist id="re-rule-types">
              <option
                v-for="tp in COMMON_RULE_TYPES"
                :key="tp"
                :value="tp"
              />
            </datalist>
          </div>
          <div class="sm:col-span-4">
            <input
              v-model="newRule.payload"
              :list="newRule.type.trim().toUpperCase() === 'RULE-SET' ? 're-rulesets' : undefined"
              type="text"
              class="input input-xs w-full font-mono"
              :placeholder="$t('content')"
              :disabled="newRule.type.trim().toUpperCase() === 'MATCH'"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              @keydown.enter="onQuickAddEnter"
            />
            <datalist id="re-rulesets">
              <option
                v-for="rp in ruleProviderList"
                :key="rp.name"
                :value="rp.name"
              />
            </datalist>
          </div>
          <div class="sm:col-span-2">
            <select
              v-model="newRule.proxy"
              class="select select-xs w-full"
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
          <div class="flex items-center gap-1.5 sm:col-span-3">
            <select
              v-model="newRulePosition"
              class="select select-xs min-w-0 flex-1"
            >
              <option value="top">{{ $t('positionTop') }}</option>
              <option value="before_match">{{ $t('positionBeforeMatch') }}</option>
              <option value="bottom">{{ $t('positionBottom') }}</option>
            </select>
            <button
              type="button"
              class="btn btn-xs btn-primary shrink-0"
              @click="addStructuredRule"
            >
              <PlusIcon class="h-3.5 w-3.5" />
              {{ $t('addEntry') }}
            </button>
          </div>
        </div>

        <!-- Search filter -->
        <div class="border-base-content/10 flex items-center gap-2 border-b px-3 py-2">
          <input
            v-model="filterText"
            type="search"
            class="input input-xs w-full max-w-sm"
            :placeholder="$t('search')"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
          <label class="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
            <input
              v-model="newRuleNoResolve"
              type="checkbox"
              class="checkbox checkbox-xs"
            />
            <span>no-resolve</span>
          </label>
        </div>

        <!-- Rule rows -->
        <div
          ref="listContainerRef"
          class="divide-base-content/8 flex-1 divide-y overflow-y-auto"
        >
          <div
            v-for="item in filteredDrafts"
            :key="item.uid"
            :data-rule-index="item.idx"
            class="hover:bg-base-200/40 flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-center"
            :class="{ 'bg-primary/10': highlightedIndex === item.idx }"
          >
            <span
              class="text-base-content/45 w-9 shrink-0 text-right font-mono text-xs tabular-nums"
            >
              {{ item.idx + 1 }}
            </span>

            <template v-if="editingUid === item.uid">
              <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <input
                  v-model="editLineBuffer"
                  type="text"
                  class="input input-xs min-w-0 flex-1 font-mono"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  @keydown.enter="onEditLineEnter(item.idx, $event)"
                  @keydown.escape.stop="cancelInlineEdit"
                />
                <button
                  type="button"
                  class="btn btn-xs btn-primary"
                  @click="commitInlineEdit(item.idx)"
                >
                  <CheckIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-xs btn-ghost"
                  @click="cancelInlineEdit"
                >
                  <XMarkIcon class="h-3.5 w-3.5" />
                </button>
              </div>
            </template>

            <template v-else>
              <div
                class="min-w-0 flex-1 cursor-pointer font-mono text-xs break-all"
                @dblclick="startInlineEdit(item.uid, item.text)"
              >
                {{ item.text }}
              </div>
              <div class="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :title="$t('moveToTop')"
                  :disabled="item.idx === 0"
                  @click="moveRule(item.idx, 0)"
                >
                  <ChevronDoubleUpIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :title="$t('moveUp')"
                  :disabled="item.idx === 0"
                  @click="moveRule(item.idx, item.idx - 1)"
                >
                  <ChevronUpIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :title="$t('moveDown')"
                  :disabled="item.idx === draftLines.length - 1"
                  @click="moveRule(item.idx, item.idx + 1)"
                >
                  <ChevronDownIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square"
                  :title="$t('liveEditRules')"
                  @click="startInlineEdit(item.uid, item.text)"
                >
                  <PencilSquareIcon class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square text-error"
                  :title="$t('deleteRule')"
                  @click="removeRule(item.idx)"
                >
                  <TrashIcon class="h-3.5 w-3.5" />
                </button>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- Raw text mode -->
      <div
        v-else
        class="flex min-h-0 flex-1 flex-col gap-1.5 p-4"
      >
        <label
          for="re-raw-textarea"
          class="text-base-content/60 text-xs"
        >
          {{ $t('rawRulesHint') }}
        </label>
        <textarea
          id="re-raw-textarea"
          v-model="rawText"
          class="textarea textarea-bordered min-h-0 flex-1 resize-none font-mono text-xs leading-5"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          @input="errorMsg = ''"
        />
      </div>

      <!-- Footer -->
      <div
        class="border-base-content/10 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
      >
        <div class="flex flex-col gap-0.5">
          <label
            for="re-persist"
            class="flex cursor-pointer items-center gap-2 text-xs"
          >
            <input
              id="re-persist"
              v-model="persist"
              type="checkbox"
              class="checkbox checkbox-xs"
              :disabled="!persistable"
            />
            <span>{{ $t('persistToFile') }}</span>
          </label>
          <span
            v-if="!persistable"
            class="text-warning text-[11px]"
          >
            {{ persistReason || $t('memoryOnlyWarning') }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            @click="rulesEditorOpen = false"
          >
            {{ $t('cancel') }}
          </button>
          <button
            type="submit"
            class="btn btn-sm btn-primary"
            :disabled="saving || loading"
          >
            <span
              v-if="saving"
              class="loading loading-spinner loading-xs"
            />
            {{ $t('saveAndApply') }}
          </button>
        </div>
      </div>
    </form>
  </DialogWrapper>
</template>

<script setup lang="ts">
import { fetchRawRules, ruleProviderList, updateLiveRules } from '@/assembly/rules'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import SegmentedControl, { type SegmentOption } from '@/components/common/SegmentedControl.vue'
import {
  rulesEditorInitialIndex,
  rulesEditorInitialMode,
  rulesEditorOpen,
} from '@/composables/use-quick-policy'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import {
  COMMON_RULE_TYPES,
  RULE_TYPES_WITH_NO_RESOLVE,
  getAvailableRuleProxies,
  serializeRuleLine,
} from '@/helper/rule-policy'
import {
  ArrowPathIcon,
  CheckIcon,
  ChevronDoubleUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

type DraftLine = { uid: number; text: string }

let uidSeq = 1
const makeDrafts = (lines: string[]): DraftLine[] => lines.map((text) => ({ uid: uidSeq++, text }))

const mode = ref<'structured' | 'text'>('structured')
const loading = ref(false)
const saving = ref(false)
const errorMsg = ref('')
const errorRef = ref<HTMLElement>()
const listContainerRef = ref<HTMLElement>()

const originalLines = ref<string[]>([])
const draftLines = ref<DraftLine[]>([])
const rawText = ref('')
const currentHash = ref('')
const persistable = ref(true)
const persistReason = ref('')
const persist = ref(true)

const filterText = ref('')
const highlightedIndex = ref<number | null>(null)
const editingUid = ref<number | null>(null)
const editLineBuffer = ref('')

const newRule = reactive({
  type: 'DOMAIN-SUFFIX',
  payload: '',
  proxy: 'DIRECT',
})
const newRulePosition = ref<'top' | 'before_match' | 'bottom'>('top')
const newRuleNoResolve = ref(false)

const availableProxies = computed(() => getAvailableRuleProxies())

const modeOptions = computed<SegmentOption[]>(() => [
  { value: 'structured', label: t('structuredMode') },
  { value: 'text', label: t('rawTextMode') },
])

const linesFromCurrentMode = (): string[] => {
  if (mode.value === 'text') {
    return rawText.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  }

  return draftLines.value.map((d) => d.text.trim()).filter(Boolean)
}

const currentRuleCount = computed(() => linesFromCurrentMode().length)

const hasChanges = computed(() => {
  const cur = linesFromCurrentMode()

  if (cur.length !== originalLines.value.length) return true
  return cur.some((line, i) => line !== originalLines.value[i])
})

const filteredDrafts = computed(() => {
  const q = filterText.value.trim().toLowerCase()

  return draftLines.value
    .map((item, idx) => ({ ...item, idx }))
    .filter((item) => !q || item.text.toLowerCase().includes(q))
})

const switchMode = (nextMode: 'structured' | 'text') => {
  if (nextMode === mode.value) return
  if (nextMode === 'text') {
    rawText.value = draftLines.value.map((d) => d.text).join('\n')
  } else {
    draftLines.value = makeDrafts(
      rawText.value
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
    )
  }
  editingUid.value = null
  mode.value = nextMode
}

const loadFromBackend = async () => {
  loading.value = true
  errorMsg.value = ''
  editingUid.value = null
  try {
    const state = await fetchRawRules()

    originalLines.value = [...state.rules]
    draftLines.value = makeDrafts(state.rules)
    rawText.value = state.rules.join('\n')
    currentHash.value = state.hash
    persistable.value = state.persistable
    persistReason.value = state.reason || ''
    persist.value = state.persistable
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(rulesEditorOpen, async (open) => {
  if (!open) return

  mode.value = rulesEditorInitialMode.value
  filterText.value = ''
  highlightedIndex.value = rulesEditorInitialIndex.value
  await loadFromBackend()

  if (highlightedIndex.value !== null && mode.value === 'structured') {
    const target = draftLines.value[highlightedIndex.value]

    if (target) {
      startInlineEdit(target.uid, target.text)
      await nextTick()
      const el = listContainerRef.value?.querySelector(
        `[data-rule-index="${highlightedIndex.value}"]`,
      )

      el?.scrollIntoView({ block: 'center' })
    }
  }
})

const addStructuredRule = () => {
  const tp = newRule.type.trim().toUpperCase()

  if (!tp) return
  if (tp !== 'MATCH' && !newRule.payload.trim()) return

  const params: string[] = []

  if (newRuleNoResolve.value && RULE_TYPES_WITH_NO_RESOLVE.has(tp)) {
    params.push('no-resolve')
  }

  const line = serializeRuleLine({
    type: tp,
    payload: newRule.payload,
    proxy: newRule.proxy,
    params,
  })
  const entry: DraftLine = { uid: uidSeq++, text: line }

  if (newRulePosition.value === 'top') {
    draftLines.value.unshift(entry)
  } else if (newRulePosition.value === 'before_match') {
    const matchIdx = draftLines.value.findIndex((d) =>
      d.text.trim().toUpperCase().startsWith('MATCH,'),
    )

    if (matchIdx >= 0) {
      draftLines.value.splice(matchIdx, 0, entry)
    } else {
      draftLines.value.push(entry)
    }
  } else {
    draftLines.value.push(entry)
  }

  newRule.payload = ''
  errorMsg.value = ''
}

const onQuickAddEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  addStructuredRule()
}

const startInlineEdit = (uid: number, text: string) => {
  editingUid.value = uid
  editLineBuffer.value = text
}

const commitInlineEdit = (idx: number) => {
  const trimmed = editLineBuffer.value.trim()

  if (trimmed && draftLines.value[idx]) {
    draftLines.value[idx].text = trimmed
  }
  editingUid.value = null
}

const onEditLineEnter = (idx: number, e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  commitInlineEdit(idx)
}

const cancelInlineEdit = () => {
  editingUid.value = null
}

const moveRule = (from: number, to: number) => {
  if (from === to || to < 0 || to >= draftLines.value.length) return
  const [item] = draftLines.value.splice(from, 1)

  draftLines.value.splice(to, 0, item)
}

const removeRule = (idx: number) => {
  draftLines.value.splice(idx, 1)
}

const save = async () => {
  if (saving.value || loading.value) return
  errorMsg.value = ''
  const nextRules = linesFromCurrentMode()

  saving.value = true
  try {
    const state = await updateLiveRules({
      rules: nextRules,
      persist: persistable.value ? persist.value : false,
      hash: currentHash.value,
    })

    originalLines.value = [...state.rules]
    draftLines.value = makeDrafts(state.rules)
    rawText.value = state.rules.join('\n')
    currentHash.value = state.hash
    showNotification({
      content: 'savedAndApplied',
      type: 'alert-success',
      timeout: 2500,
    })
    rulesEditorOpen.value = false
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await nextTick()
    errorRef.value?.focus()
  } finally {
    saving.value = false
  }
}
</script>
