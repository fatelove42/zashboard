<template>
  <DialogWrapper
    v-model="ruleProviderEditorOpen"
    :title="`${$t('editRuleProvider')} · ${ruleProviderEditorTarget}`"
    :no-padding="true"
    box-class="max-w-3xl"
  >
    <form
      class="flex h-[76dvh] max-h-[76dvh] flex-col overflow-hidden text-sm"
      novalidate
      @submit.prevent="save"
    >
      <!-- Header bar -->
      <div class="border-base-content/10 flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <SegmentedControl
          :model-value="mode"
          :options="modeOptions"
          @update:model-value="switchMode($event as 'structured' | 'text')"
        />
        <span
          v-if="meta.behavior"
          class="badge badge-soft badge-xs"
        >
          {{ meta.behavior }}
        </span>
        <span
          v-if="meta.format"
          class="badge badge-ghost badge-xs"
        >
          {{ meta.format }}
        </span>
        <span class="text-base-content/50 text-xs tabular-nums">
          {{ $t('lineCount', { count: itemCount }) }}
        </span>
        <div class="flex-1" />
        <button
          type="button"
          class="btn btn-xs btn-ghost gap-1"
          :disabled="loading"
          @click="loadContent"
        >
          <ArrowPathIcon :class="['h-3.5 w-3.5', loading && 'animate-spin']" />
          {{ $t('reloadFromCore') }}
        </button>
      </div>

      <div
        v-if="meta.path"
        class="text-base-content/50 border-base-content/10 truncate border-b px-4 py-1 font-mono text-[11px]"
        :title="meta.path"
      >
        {{ meta.path }}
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
        <div
          class="border-base-content/10 bg-base-200/30 flex flex-wrap items-center gap-2 border-b p-3"
        >
          <input
            v-model="newItem"
            type="text"
            class="input input-xs min-w-0 flex-1 font-mono"
            :placeholder="behaviorPlaceholder"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            @keydown.enter="onAddEnter"
          />
          <button
            type="button"
            class="btn btn-xs btn-primary"
            @click="addItem"
          >
            <PlusIcon class="h-3.5 w-3.5" />
            {{ $t('addEntry') }}
          </button>
          <button
            type="button"
            class="btn btn-xs btn-soft"
            @click="deduplicateItems"
          >
            {{ $t('deduplicate') }}
          </button>
        </div>

        <div class="border-base-content/10 border-b px-3 py-2">
          <input
            v-model="filterText"
            type="search"
            class="input input-xs w-full max-w-sm"
            :placeholder="$t('search')"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
        </div>

        <div class="divide-base-content/8 flex-1 divide-y overflow-y-auto">
          <div
            v-for="row in filteredItems"
            :key="row.uid"
            class="hover:bg-base-200/40 flex items-center gap-2 px-3 py-1.5"
          >
            <span
              class="text-base-content/45 w-8 shrink-0 text-right font-mono text-xs tabular-nums"
            >
              {{ row.idx + 1 }}
            </span>

            <template v-if="editingUid === row.uid">
              <input
                v-model="editBuffer"
                type="text"
                class="input input-xs min-w-0 flex-1 font-mono"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                @keydown.enter="onEditEnter(row.idx, $event)"
                @keydown.escape.stop="editingUid = null"
              />
              <button
                type="button"
                class="btn btn-xs btn-primary"
                @click="commitEdit(row.idx)"
              >
                <CheckIcon class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="btn btn-xs btn-ghost"
                @click="editingUid = null"
              >
                <XMarkIcon class="h-3.5 w-3.5" />
              </button>
            </template>

            <template v-else>
              <div
                class="min-w-0 flex-1 cursor-pointer font-mono text-xs break-all"
                @dblclick="startEdit(row.uid, row.text)"
              >
                {{ row.text }}
              </div>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square"
                @click="startEdit(row.uid, row.text)"
              >
                <PencilSquareIcon class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error"
                @click="removeItem(row.idx)"
              >
                <TrashIcon class="h-3.5 w-3.5" />
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- Raw text mode -->
      <div
        v-else
        class="flex min-h-0 flex-1 flex-col p-4"
      >
        <textarea
          v-model="rawContent"
          class="textarea textarea-bordered min-h-0 flex-1 resize-none font-mono text-xs leading-5"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          @input="errorMsg = ''"
        />
      </div>

      <!-- Footer -->
      <div class="border-base-content/10 flex items-center justify-end gap-2 border-t px-4 py-2.5">
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          @click="ruleProviderEditorOpen = false"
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
    </form>
  </DialogWrapper>
</template>

<script setup lang="ts">
import { fetchRuleProviderContent, updateRuleProviderContent } from '@/assembly/rules'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import SegmentedControl, { type SegmentOption } from '@/components/common/SegmentedControl.vue'
import { ruleProviderEditorOpen, ruleProviderEditorTarget } from '@/composables/use-quick-policy'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import {
  ArrowPathIcon,
  CheckIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

type DraftItem = { uid: number; text: string }
let itemUid = 1
const toDrafts = (list: string[]): DraftItem[] => list.map((text) => ({ uid: itemUid++, text }))

const mode = ref<'structured' | 'text'>('structured')
const loading = ref(false)
const saving = ref(false)
const errorMsg = ref('')
const errorRef = ref<HTMLElement>()

const meta = reactive({
  behavior: '',
  format: '',
  path: '',
  hash: '',
})

const items = ref<DraftItem[]>([])
const rawContent = ref('')
const newItem = ref('')
const filterText = ref('')
const editingUid = ref<number | null>(null)
const editBuffer = ref('')

const modeOptions = computed<SegmentOption[]>(() => [
  { value: 'structured', label: t('structuredMode') },
  { value: 'text', label: t('rawTextMode') },
])

const behaviorPlaceholder = computed(() => {
  switch (meta.behavior.toLowerCase()) {
    case 'domain':
      return '+.example.com'
    case 'ipcidr':
      return '192.168.1.0/24'
    default:
      return 'DOMAIN-SUFFIX,example.com'
  }
})

const itemCount = computed(() => {
  if (mode.value === 'structured') return items.value.length
  return rawContent.value.split(/\r?\n/).filter((l) => l.trim()).length
})

const filteredItems = computed(() => {
  const q = filterText.value.trim().toLowerCase()

  return items.value
    .map((item, idx) => ({ ...item, idx }))
    .filter((item) => !q || item.text.toLowerCase().includes(q))
})

const switchMode = (nextMode: 'structured' | 'text') => {
  if (nextMode === mode.value) return
  if (nextMode === 'text') {
    if (meta.format === 'TextRule') {
      rawContent.value =
        items.value.map((i) => i.text).join('\n') + (items.value.length ? '\n' : '')
    } else {
      const yamlLines = items.value.map((i) => `  - '${i.text.replace(/'/g, "''")}'`)

      rawContent.value = yamlLines.length ? `payload:\n${yamlLines.join('\n')}\n` : 'payload: []\n'
    }
  }
  editingUid.value = null
  mode.value = nextMode
}

const loadContent = async () => {
  if (!ruleProviderEditorTarget.value) return
  loading.value = true
  errorMsg.value = ''
  editingUid.value = null
  try {
    const res = await fetchRuleProviderContent(ruleProviderEditorTarget.value)

    meta.behavior = res.behavior
    meta.format = res.format
    meta.path = res.path || ''
    meta.hash = res.hash
    items.value = toDrafts(res.items)
    rawContent.value = res.content
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(ruleProviderEditorOpen, async (open) => {
  if (!open) return
  mode.value = 'structured'
  filterText.value = ''
  newItem.value = ''
  await loadContent()
})

const addItem = () => {
  const val = newItem.value.trim()

  if (!val) return
  items.value.unshift({ uid: itemUid++, text: val })
  newItem.value = ''
  errorMsg.value = ''
}

const onAddEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  addItem()
}

const deduplicateItems = () => {
  const seen = new Set<string>()

  items.value = items.value.filter((row) => {
    const k = row.text.trim()

    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const startEdit = (uid: number, text: string) => {
  editingUid.value = uid
  editBuffer.value = text
}

const commitEdit = (idx: number) => {
  const val = editBuffer.value.trim()

  if (val && items.value[idx]) {
    items.value[idx].text = val
  }
  editingUid.value = null
}

const onEditEnter = (idx: number, e: KeyboardEvent) => {
  if (e.isComposing) return
  e.preventDefault()
  commitEdit(idx)
}

const removeItem = (idx: number) => {
  items.value.splice(idx, 1)
}

const save = async () => {
  if (saving.value || loading.value || !ruleProviderEditorTarget.value) return
  errorMsg.value = ''
  saving.value = true
  try {
    const payload =
      mode.value === 'text'
        ? { content: rawContent.value, hash: meta.hash }
        : { items: items.value.map((i) => i.text), hash: meta.hash }

    const res = await updateRuleProviderContent(ruleProviderEditorTarget.value, payload)

    meta.hash = res.hash
    items.value = toDrafts(res.items)
    rawContent.value = res.content
    showNotification({
      content: 'savedAndApplied',
      type: 'alert-success',
      timeout: 2500,
    })
    ruleProviderEditorOpen.value = false
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await nextTick()
    errorRef.value?.focus()
  } finally {
    saving.value = false
  }
}
</script>
