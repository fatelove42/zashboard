<template>
  <div class="hover:bg-base-200/40 px-4 py-2.5 sm:flex sm:items-center sm:gap-4">
    <div class="flex min-w-0 items-center gap-2 sm:flex-1">
      <span class="text-base-content/50 shrink-0 text-xs tabular-nums">{{ index }}</span>
      <span class="min-w-0 truncate text-sm">
        <HighlightText
          :text="ruleProvider.name"
          :filter="rulesFilter"
        />
      </span>
      <span class="text-base-content/50 shrink-0 text-xs tabular-nums">
        · {{ ruleProvider.ruleCount }} {{ $t('rules') }}
      </span>
    </div>
    <div class="text-base-content/50 mt-1.5 flex items-center gap-1.5 text-xs sm:mt-0">
      <span v-if="ruleProvider.behavior">
        <HighlightText
          :text="ruleProvider.behavior"
          :filter="rulesFilter"
        />
      </span>
      <span v-if="ruleProvider.behavior && ruleProvider.vehicleType">·</span>
      <span v-if="ruleProvider.vehicleType">
        <HighlightText
          :text="ruleProvider.vehicleType"
          :filter="rulesFilter"
        />
      </span>
    </div>
    <div class="mt-1 flex items-center justify-between sm:mt-0 sm:shrink-0">
      <span class="text-base-content/50 text-xs">
        {{ $t('updated') }} {{ fromNow(ruleProvider.updatedAt) }}
      </span>
      <div class="flex items-center gap-0.5 sm:ml-1.5">
        <button
          v-if="canEditProvider"
          type="button"
          class="btn btn-circle btn-ghost btn-xs"
          :title="$t('editRuleProvider')"
          @click="openRuleProviderEditor(ruleProvider.name)"
        >
          <PencilSquareIcon class="h-3.5 w-3.5 opacity-70" />
        </button>
        <button
          v-if="ruleProvider.vehicleType !== 'Inline'"
          type="button"
          :class="twMerge('btn btn-circle btn-ghost btn-xs', isUpdating ? 'animate-spin' : '')"
          @click="updateRuleProviderClickHandler"
        >
          <ArrowPathIcon class="h-3.5 w-3.5 opacity-60" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { can } from '@/assembly/backend'
import { rulesFilter } from '@/store/rules'
import { updateRuleProvider } from '@/assembly/rules'
import HighlightText from '@/components/common/HighlightText.vue'
import { useBounceOnVisible } from '@/composables/use-bounce-on-visible'
import { openRuleProviderEditor } from '@/composables/use-quick-policy'
import { notifyRequestError } from '@/helper/request-error'
import { isEditableLocalRuleProvider } from '@/helper/rule-policy'
import { fromNow } from '@/helper/utils'
import { fetchRules } from '@/assembly/rules'
import type { RuleProvider } from '@/types'
import { ArrowPathIcon, PencilSquareIcon } from '@heroicons/vue/24/outline'
import { twMerge } from 'tailwind-merge'
import { computed, ref } from 'vue'
const isUpdating = ref(false)
const props = defineProps<{
  ruleProvider: RuleProvider
  index: number
}>()
const canEditProvider = computed(
  () => can('localRuleEdit') && isEditableLocalRuleProvider(props.ruleProvider),
)

const updateRuleProviderClickHandler = async () => {
  if (isUpdating.value) return

  isUpdating.value = true
  try {
    await updateRuleProvider(props.ruleProvider.name)
    await fetchRules()
  } catch (e) {
    notifyRequestError(e)
  } finally {
    isUpdating.value = false
  }
}

useBounceOnVisible()
</script>
