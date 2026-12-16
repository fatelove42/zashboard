<template>
  <DialogWrapper
    v-model="isOpen"
    :title="dialogTitle"
    :no-padding="true"
    box-class="max-w-3xl"
  >
    <div class="flex h-[78dvh] max-h-[78dvh] flex-col overflow-hidden text-sm">
      <!-- Top bar -->
      <div class="border-base-content/10 flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <template v-if="viewMode === 'list'">
          <input
            v-model="searchText"
            type="search"
            class="input input-xs max-w-xs min-w-0 flex-1"
            :placeholder="$t('searchProxyGroup')"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
          />
          <div class="flex-1" />
          <button
            type="button"
            class="btn btn-xs btn-ghost gap-1"
            :disabled="loading"
            @click="loadState"
          >
            <ArrowPathIcon :class="['h-3.5 w-3.5', loading && 'animate-spin']" />
            {{ $t('reloadFromCore') }}
          </button>
          <button
            type="button"
            class="btn btn-xs btn-primary gap-1"
            @click="openCreateForm"
          >
            <PlusIcon class="h-3.5 w-3.5" />
            {{ $t('createProxyGroup') }}
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="btn btn-xs btn-ghost gap-1"
            @click="viewMode = 'list'"
          >
            <ArrowLeftIcon class="h-3.5 w-3.5" />
            {{ $t('manageProxyGroups') }}
          </button>
          <div class="flex-1" />
          <span class="text-base-content/60 text-xs">
            {{ editingOriginalName ? $t('editProxyGroup') : $t('createProxyGroup') }}
          </span>
        </template>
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

      <!-- List view -->
      <div
        v-if="viewMode === 'list'"
        class="divide-base-content/8 flex-1 divide-y overflow-y-auto"
      >
        <div
          v-for="group in filteredGroups"
          :key="group.name"
          class="hover:bg-base-200/40 flex items-center gap-3 px-4 py-2.5"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="truncate font-medium">{{ group.name }}</span>
              <span class="badge badge-xs badge-soft font-mono">{{ group.type }}</span>
              <span
                v-if="group['include-all']"
                class="badge badge-xs badge-ghost"
              >
                include-all
              </span>
              <span
                v-if="group.hidden"
                class="badge badge-xs badge-ghost opacity-60"
              >
                hidden
              </span>
            </div>
            <div class="text-base-content/50 mt-0.5 truncate text-xs">
              <template v-if="group.proxies?.length">
                {{ group.proxies.length }} {{ $t('proxies') }}
              </template>
              <template v-if="group.use?.length">
                <span v-if="group.proxies?.length"> · </span>
                use: {{ group.use.join(', ') }}
              </template>
              <template v-if="group.filter">
                <span v-if="group.proxies?.length || group.use?.length"> · </span>
                /{{ group.filter }}/
              </template>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-square"
              :title="$t('editProxyGroup')"
              @click="openEditForm(group)"
            >
              <PencilSquareIcon class="h-4 w-4" />
            </button>
            <button
              v-if="group.name !== 'GLOBAL'"
              type="button"
              class="btn btn-ghost btn-xs btn-square text-error"
              :title="$t('delete')"
              :disabled="deletingName === group.name"
              @click="handleDelete(group.name)"
            >
              <span
                v-if="deletingName === group.name"
                class="loading loading-spinner loading-xs"
              />
              <TrashIcon
                v-else
                class="h-4 w-4"
              />
            </button>
          </div>
        </div>
      </div>

      <!-- Create / Edit Form -->
      <form
        v-else
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
        novalidate
        @submit.prevent="handleSave"
      >
        <div class="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label
                for="pg-name"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupName') }}
              </label>
              <input
                id="pg-name"
                v-model="form.name"
                type="text"
                class="input input-sm w-full"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                :aria-invalid="nameInvalid ? 'true' : 'false'"
                @input="onGroupNameInput"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label
                for="pg-type"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupType') }}
              </label>
              <select
                id="pg-type"
                v-model="form.type"
                class="select select-sm w-full"
              >
                <option value="select">select</option>
                <option value="url-test">url-test</option>
                <option value="fallback">fallback</option>
                <option value="load-balance">load-balance</option>
              </select>
            </div>
          </div>

          <div
            v-if="!editingOriginalName"
            class="flex flex-col gap-1"
          >
            <label
              for="pg-pos"
              class="text-base-content/70 text-xs"
            >
              {{ $t('ruleInsertPosition') }}
            </label>
            <select
              id="pg-pos"
              v-model="form.position"
              class="select select-sm w-full sm:w-56"
            >
              <option value="top">{{ $t('positionTop') }}</option>
              <option value="bottom">{{ $t('positionBottom') }}</option>
            </select>
          </div>

          <!-- Include all toggle -->
          <label
            for="pg-include-all"
            class="flex cursor-pointer items-center gap-2 text-xs"
          >
            <input
              id="pg-include-all"
              v-model="form.includeAll"
              type="checkbox"
              class="checkbox checkbox-xs"
            />
            <span>{{ $t('proxyGroupIncludeAll') }}</span>
          </label>

          <!-- Members selection -->
          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-base-content/70 text-xs">
                {{ $t('proxyGroupMembers') }} ({{ form.proxies.length }})
              </span>
              <input
                v-model="memberSearch"
                type="search"
                class="input input-xs w-44"
                :placeholder="$t('search')"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              />
            </div>
            <div
              class="border-base-content/10 bg-base-200/30 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border p-2"
            >
              <button
                v-for="member in filteredMemberOptions"
                :key="member"
                type="button"
                class="btn btn-xs h-auto min-h-6 py-0.5 text-xs"
                :class="form.proxies.includes(member) ? 'btn-primary' : 'btn-soft'"
                @click="toggleMember(member)"
              >
                {{ member }}
              </button>
            </div>
          </div>

          <!-- Proxy providers (use) -->
          <div
            v-if="availableProviders.length > 0"
            class="flex flex-col gap-1.5"
          >
            <span class="text-base-content/70 text-xs">{{ $t('proxyGroupProviders') }}</span>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="prov in availableProviders"
                :key="prov"
                type="button"
                class="btn btn-xs"
                :class="form.use.includes(prov) ? 'btn-primary' : 'btn-soft'"
                @click="toggleProvider(prov)"
              >
                {{ prov }}
              </button>
            </div>
          </div>

          <!-- Regex filters -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label
                for="pg-filter"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupFilter') }}
              </label>
              <input
                id="pg-filter"
                v-model="form.filter"
                type="text"
                class="input input-sm w-full font-mono"
                placeholder="HK|TW|SG"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label
                for="pg-exclude-filter"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupExcludeFilter') }}
              </label>
              <input
                id="pg-exclude-filter"
                v-model="form.excludeFilter"
                type="text"
                class="input input-sm w-full font-mono"
                placeholder="剩余流量|过期"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              />
            </div>
          </div>

          <!-- Auto-test params -->
          <div
            v-if="form.type !== 'select'"
            class="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <div class="flex flex-col gap-1 sm:col-span-3">
              <label
                for="pg-url"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupTestUrl') }}
              </label>
              <input
                id="pg-url"
                v-model="form.url"
                type="url"
                class="input input-sm w-full font-mono"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label
                for="pg-interval"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupInterval') }}
              </label>
              <input
                id="pg-interval"
                v-model.number="form.interval"
                type="number"
                min="10"
                class="input input-sm w-full"
              />
            </div>
            <div
              v-if="form.type === 'url-test'"
              class="flex flex-col gap-1"
            >
              <label
                for="pg-tolerance"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupTolerance') }}
              </label>
              <input
                id="pg-tolerance"
                v-model.number="form.tolerance"
                type="number"
                min="0"
                class="input input-sm w-full"
              />
            </div>
          </div>

          <!-- Icon & Hidden -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label
                for="pg-icon"
                class="text-base-content/70 text-xs"
              >
                {{ $t('proxyGroupIcon') }}
              </label>
              <input
                id="pg-icon"
                v-model="form.icon"
                type="url"
                class="input input-sm w-full font-mono"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              />
            </div>
            <div class="flex items-end pb-1.5">
              <label
                for="pg-hidden"
                class="flex cursor-pointer items-center gap-2 text-xs"
              >
                <input
                  id="pg-hidden"
                  v-model="form.hidden"
                  type="checkbox"
                  class="checkbox checkbox-xs"
                />
                <span>{{ $t('proxyGroupHidden') }}</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div
          class="border-base-content/10 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
        >
          <label
            for="pg-persist"
            class="flex cursor-pointer items-center gap-2 text-xs"
          >
            <input
              id="pg-persist"
              v-model="persist"
              type="checkbox"
              class="checkbox checkbox-xs"
              :disabled="!persistable"
            />
            <span>{{ $t('persistToFile') }}</span>
          </label>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="btn btn-sm btn-ghost"
              @click="viewMode = 'list'"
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
        </div>
      </form>
    </div>
  </DialogWrapper>
</template>

<script setup lang="ts">
import { driver } from '@/assembly/driver'
import { fetchProxies } from '@/assembly/proxies'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import { TEST_URL } from '@/constant'
import { showConfirmDialog } from '@/helper/confirm-dialog'
import { showNotification } from '@/helper/notification'
import { getRequestErrorMessage } from '@/helper/request-error'
import type { RawProxyGroup } from '@/types'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/vue/24/outline'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const isOpen = defineModel<boolean>({ default: false })
const { t } = useI18n()

const viewMode = ref<'list' | 'form'>('list')
const loading = ref(false)
const saving = ref(false)
const deletingName = ref('')
const errorMsg = ref('')
const errorRef = ref<HTMLElement>()
const searchText = ref('')
const memberSearch = ref('')
const nameInvalid = ref(false)
const onGroupNameInput = () => {
  nameInvalid.value = false
  errorMsg.value = ''
}

const groups = ref<RawProxyGroup[]>([])
const availableProxies = ref<string[]>([])
const availableProviders = ref<string[]>([])
const currentHash = ref('')
const persistable = ref(true)
const persist = ref(true)

const editingOriginalName = ref<string | null>(null)
const editingBaseGroup = ref<RawProxyGroup | null>(null)

const form = reactive({
  name: '',
  type: 'select',
  position: 'top' as 'top' | 'bottom',
  includeAll: false,
  proxies: [] as string[],
  use: [] as string[],
  filter: '',
  excludeFilter: '',
  url: TEST_URL,
  interval: 300,
  tolerance: 50,
  icon: '',
  hidden: false,
})

const dialogTitle = computed(() =>
  viewMode.value === 'list'
    ? t('manageProxyGroups')
    : editingOriginalName.value
      ? `${t('editProxyGroup')} · ${editingOriginalName.value}`
      : t('createProxyGroup'),
)

const filteredGroups = computed(() => {
  const q = searchText.value.trim().toLowerCase()

  return groups.value.filter(
    (g) => !q || g.name.toLowerCase().includes(q) || g.type.toLowerCase().includes(q),
  )
})

const filteredMemberOptions = computed(() => {
  const q = memberSearch.value.trim().toLowerCase()
  const selfName = editingOriginalName.value || form.name.trim()

  return availableProxies.value.filter((p) => p !== selfName && (!q || p.toLowerCase().includes(q)))
})

const loadState = async () => {
  const fn = driver().proxies.fetchRawGroups

  if (!fn) return
  loading.value = true
  errorMsg.value = ''
  try {
    const state = await fn()

    groups.value = state.groups
    availableProxies.value = state.availableProxies
    availableProviders.value = state.availableProviders
    currentHash.value = state.hash
    persistable.value = state.persistable
    persist.value = state.persistable
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(isOpen, async (open) => {
  if (!open) return
  viewMode.value = 'list'
  searchText.value = ''
  errorMsg.value = ''
  await loadState()
})

const openCreateForm = () => {
  errorMsg.value = ''
  nameInvalid.value = false
  editingOriginalName.value = null
  editingBaseGroup.value = null
  memberSearch.value = ''
  form.name = ''
  form.type = 'select'
  form.position = 'top'
  form.includeAll = false
  form.proxies = ['DIRECT']
  form.use = []
  form.filter = ''
  form.excludeFilter = ''
  form.url = TEST_URL
  form.interval = 300
  form.tolerance = 50
  form.icon = ''
  form.hidden = false
  viewMode.value = 'form'
}

const openEditForm = (group: RawProxyGroup) => {
  errorMsg.value = ''
  nameInvalid.value = false
  editingOriginalName.value = group.name
  editingBaseGroup.value = { ...group }
  memberSearch.value = ''
  form.name = group.name
  form.type = group.type || 'select'
  form.includeAll = Boolean(group['include-all'])
  form.proxies = Array.isArray(group.proxies) ? [...group.proxies] : []
  form.use = Array.isArray(group.use) ? [...group.use] : []
  form.filter = typeof group.filter === 'string' ? group.filter : ''
  form.excludeFilter = typeof group['exclude-filter'] === 'string' ? group['exclude-filter'] : ''
  form.url = typeof group.url === 'string' && group.url ? group.url : TEST_URL
  form.interval = typeof group.interval === 'number' && group.interval > 0 ? group.interval : 300
  form.tolerance = typeof group.tolerance === 'number' ? group.tolerance : 50
  form.icon = typeof group.icon === 'string' ? group.icon : ''
  form.hidden = Boolean(group.hidden)
  viewMode.value = 'form'
}

const toggleMember = (name: string) => {
  const idx = form.proxies.indexOf(name)

  if (idx >= 0) {
    form.proxies.splice(idx, 1)
  } else {
    form.proxies.push(name)
  }
}

const toggleProvider = (name: string) => {
  const idx = form.use.indexOf(name)

  if (idx >= 0) {
    form.use.splice(idx, 1)
  } else {
    form.use.push(name)
  }
}

const buildGroupPayload = (): RawProxyGroup => {
  const base: RawProxyGroup = editingBaseGroup.value
    ? { ...editingBaseGroup.value }
    : { name: '', type: 'select' }

  base.name = form.name.trim()
  base.type = form.type

  if (form.proxies.length > 0) {
    base.proxies = [...form.proxies]
  } else {
    delete base.proxies
  }

  if (form.use.length > 0) {
    base.use = [...form.use]
  } else {
    delete base.use
  }

  if (form.includeAll) {
    base['include-all'] = true
  } else {
    delete base['include-all']
  }

  if (form.filter.trim()) {
    base.filter = form.filter.trim()
  } else {
    delete base.filter
  }

  if (form.excludeFilter.trim()) {
    base['exclude-filter'] = form.excludeFilter.trim()
  } else {
    delete base['exclude-filter']
  }

  if (form.type !== 'select') {
    base.url = form.url.trim() || TEST_URL
    base.interval = Number(form.interval) || 300
    if (form.type === 'url-test') {
      base.tolerance = Number(form.tolerance) || 50
    } else {
      delete base.tolerance
    }
  } else {
    delete base.url
    delete base.interval
    delete base.tolerance
  }

  if (form.icon.trim()) {
    base.icon = form.icon.trim()
  } else {
    delete base.icon
  }

  if (form.hidden) {
    base.hidden = true
  } else {
    delete base.hidden
  }

  return base
}

const handleSave = async () => {
  if (saving.value) return
  errorMsg.value = ''

  if (!form.name.trim()) {
    nameInvalid.value = true
    errorMsg.value = 'Group name is required'
    await nextTick()
    errorRef.value?.focus()
    return
  }

  const groupPayload = buildGroupPayload()
  const persistFlag = persistable.value ? persist.value : false

  saving.value = true
  try {
    const state = editingOriginalName.value
      ? await driver().proxies.updateGroup!(editingOriginalName.value, {
          group: groupPayload,
          persist: persistFlag,
          hash: currentHash.value,
        })
      : await driver().proxies.createGroup!({
          group: groupPayload,
          position: form.position,
          persist: persistFlag,
          hash: currentHash.value,
        })

    groups.value = state.groups
    availableProxies.value = state.availableProxies
    availableProviders.value = state.availableProviders
    currentHash.value = state.hash
    await fetchProxies()
    showNotification({
      content: 'proxyGroupSaved',
      type: 'alert-success',
      timeout: 2500,
    })
    viewMode.value = 'list'
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await nextTick()
    errorRef.value?.focus()
  } finally {
    saving.value = false
  }
}

const handleDelete = async (name: string) => {
  const { confirmed } = await showConfirmDialog({
    title: t('manageProxyGroups'),
    message: t('deleteProxyGroupConfirm', { name }),
    confirmButtonClass: 'btn-error',
  })

  if (!confirmed) return

  deletingName.value = name
  errorMsg.value = ''
  try {
    const state = await driver().proxies.deleteGroup!(
      name,
      persistable.value ? persist.value : false,
    )

    groups.value = state.groups
    availableProxies.value = state.availableProxies
    availableProviders.value = state.availableProviders
    currentHash.value = state.hash
    await fetchProxies()
    showNotification({
      content: 'proxyGroupDeleted',
      type: 'alert-success',
      timeout: 2500,
    })
  } catch (e) {
    errorMsg.value = getRequestErrorMessage(e)
    await nextTick()
    errorRef.value?.focus()
  } finally {
    deletingName.value = ''
  }
}
</script>
