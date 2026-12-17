<template>
  <DialogWrapper
    v-model="isOpen"
    :title="$t('createRuleProvider')"
    box-class="max-w-lg"
  >
    <form
      class="flex flex-col gap-3 text-sm"
      novalidate
      @submit.prevent="handleSubmit"
    >
      <div
        v-if="errorMsg"
        ref="errorRef"
        role="alert"
        tabindex="-1"
        class="alert alert-error alert-soft px-3 py-2 text-xs break-all"
      >
        {{ errorMsg }}
      </div>

      <div class="flex flex-col gap-1">
        <label
          for="rp-create-name"
          class="text-base-content/70 text-xs"
        >
          {{ $t('ruleProviderName') }}
        </label>
        <input
          id="rp-create-name"
          v-model="form.name"
          type="text"
          class="input input-sm w-full font-mono"
          placeholder="MyDirectRules"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          :aria-invalid="nameInvalid ? 'true' : 'false'"
          @input="onNameInput"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <label
            for="rp-create-type"
            class="text-base-content/70 text-xs"
          >
            {{ $t('type') }}
          </label>
          <select
            id="rp-create-type"
            v-model="form.type"
            class="select select-sm w-full"
          >
            <option value="file">file</option>
            <option value="http">http</option>
            <option value="inline">inline</option>
          </select>
        </div>

        <div class="flex flex-col gap-1">
          <label
            for="rp-create-behavior"
            class="text-base-content/70 text-xs"
          >
            {{ $t('behavior') }}
          </label>
          <select
            id="rp-create-behavior"
            v-model="form.behavior"
            class="select select-sm w-full"
          >
            <option value="domain">domain</option>
            <option value="ipcidr">ipcidr</option>
            <option value="classical">classical</option>
          </select>
        </div>

        <div
          v-if="form.type !== 'inline'"
          class="flex flex-col gap-1"
        >
          <label
            for="rp-create-format"
            class="text-base-content/70 text-xs"
          >
            Format
          </label>
          <select
            id="rp-create-format"
            v-model="form.format"
            class="select select-sm w-full"
            @change="syncDefaultPath"
          >
            <option
              v-if="form.behavior !== 'classical'"
              value="mrs"
            >
              mrs
            </option>
            <option value="text">text</option>
            <option value="yaml">yaml</option>
          </select>
        </div>
      </div>

      <div
        v-if="form.type !== 'inline'"
        class="flex flex-col gap-1"
      >
        <label
          for="rp-create-path"
          class="text-base-content/70 text-xs"
        >
          {{ $t('ruleProviderPath') }}
        </label>
        <input
          id="rp-create-path"
          v-model="form.path"
          type="text"
          class="input input-sm w-full font-mono"
          placeholder="./etc/my_rules.list"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          @input="pathTouched = true"
        />
      </div>

      <template v-if="form.type === 'http'">
        <div class="flex flex-col gap-1">
          <label
            for="rp-create-url"
            class="text-base-content/70 text-xs"
          >
            {{ $t('ruleProviderUrl') }}
          </label>
          <input
            id="rp-create-url"
            v-model="form.url"
            type="url"
            class="input input-sm w-full font-mono"
            placeholder="https://example.com/rules.list"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              for="rp-create-interval"
              class="text-base-content/70 text-xs"
            >
              {{ $t('ruleProviderInterval') }}
            </label>
            <input
              id="rp-create-interval"
              v-model.number="form.interval"
              type="number"
              min="0"
              class="input input-sm w-full"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              for="rp-create-proxy"
              class="text-base-content/70 text-xs"
            >
              {{ $t('proxyGroup') }}
            </label>
            <select
              id="rp-create-proxy"
              v-model="form.proxy"
              class="select select-sm w-full"
            >
              <option value="">(Default)</option>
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
      </template>

      <div
        v-if="form.type === 'inline'"
        class="flex flex-col gap-1"
      >
        <label
          for="rp-create-payload"
          class="text-base-content/70 text-xs"
        >
          {{ $t('ruleProviderPayload') }}
        </label>
        <textarea
          id="rp-create-payload"
          v-model="form.payloadText"
          rows="5"
          class="textarea textarea-bordered font-mono text-xs"
          placeholder="+.example.com"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
        />
      </div>

      <label
        for="rp-create-persist"
        class="flex cursor-pointer items-center gap-2 text-xs"
      >
        <input
          id="rp-create-persist"
          v-model="persist"
          type="checkbox"
          class="checkbox checkbox-xs"
          :disabled="!persistable"
        />
        <span>{{ $t('persistToFile') }}</span>
      </label>

      <div class="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          @click="isOpen = false"
        >
          {{ $t('cancel') }}
        </button>
        <button
          type="submit"
          class="btn btn-sm btn-primary"
          :disabled="saving"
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
import { createLiveRuleProvider, fetchRawRuleProviders } from '@/assembly/rules'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import { getAvailableRuleProxies } from '@/helper/rule-policy'
import { computed, nextTick, reactive, ref, watch } from 'vue'

const isOpen = defineModel<boolean>({ default: false })

const saving = ref(false)
const errorMsg = ref('')
const errorRef = ref<HTMLElement>()
const nameInvalid = ref(false)
const pathTouched = ref(false)
const persistable = ref(true)
const persist = ref(true)
const currentHash = ref('')

const form = reactive({
  name: '',
  type: 'file' as 'file' | 'http' | 'inline',
  behavior: 'domain' as 'domain' | 'ipcidr' | 'classical',
  format: 'text' as 'text' | 'yaml' | 'mrs',
  path: '',
  url: '',
  interval: 86400,
  proxy: '',
  payloadText: '',
})

const availableProxies = computed(() => getAvailableRuleProxies())

const suggestPath = (name: string, format: string, type: string) => {
  const safe = name.trim().replace(/[^a-zA-Z0-9._-]+/g, '_')

  if (!safe) return ''
  const dir = type === 'file' ? './etc' : './ruleset'
  const ext = format === 'yaml' ? 'yaml' : format === 'mrs' ? 'mrs' : 'list'

  return `${dir}/${safe}.${ext}`
}

const syncDefaultPath = () => {
  if (!pathTouched.value) {
    form.path = suggestPath(form.name, form.format, form.type)
  }
}

const onNameInput = () => {
  nameInvalid.value = false
  errorMsg.value = ''
  syncDefaultPath()
}

watch(
  () => [form.type, form.behavior] as const,
  ([, behavior]) => {
    if (behavior === 'classical' && form.format === 'mrs') {
      form.format = 'text'
    }
    syncDefaultPath()
  },
)

watch(isOpen, async (open) => {
  if (!open) return
  errorMsg.value = ''
  nameInvalid.value = false
  pathTouched.value = false
  form.name = ''
  form.type = 'file'
  form.behavior = 'domain'
  form.format = 'mrs'
  form.path = ''
  form.url = ''
  form.interval = 86400
  form.proxy = ''
  form.payloadText = ''

  try {
    const state = await fetchRawRuleProviders()

    currentHash.value = state.hash
    persistable.value = state.persistable
    persist.value = state.persistable
  } catch {
    // ignore metadata probe failure
  }
})

const handleSubmit = async () => {
  if (saving.value) return
  errorMsg.value = ''

  const name = form.name.trim()

  if (!name) {
    nameInvalid.value = true
    errorMsg.value = 'Rule-provider name is required'
    await nextTick()
    errorRef.value?.focus()
    return
  }

  const provider: Record<string, unknown> = {
    type: form.type,
    behavior: form.behavior,
  }

  if (form.type !== 'inline') {
    provider.format = form.format
    const path = form.path.trim() || suggestPath(name, form.format, form.type)

    if (path) provider.path = path
  }

  if (form.type === 'http') {
    if (!form.url.trim()) {
      errorMsg.value = 'Subscription URL is required for http rule-provider'
      await nextTick()
      errorRef.value?.focus()
      return
    }
    provider.url = form.url.trim()
    if (form.interval > 0) provider.interval = Number(form.interval)
    if (form.proxy) provider.proxy = form.proxy
  }

  if (form.type === 'inline') {
    provider.payload = form.payloadText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  }

  saving.value = true
  try {
    await createLiveRuleProvider({
      name,
      provider,
      persist: persistable.value ? persist.value : false,
      hash: currentHash.value,
    })
    showNotification({
      content: 'ruleProviderCreated',
      type: 'alert-success',
      timeout: 2500,
    })
    isOpen.value = false
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await nextTick()
    errorRef.value?.focus()
  } finally {
    saving.value = false
  }
}
</script>
