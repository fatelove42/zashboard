<template>
  <div class="hover:bg-base-200/40 flex flex-col gap-1 px-3 py-2.5 text-sm transition-colors">
    <div class="flex items-center gap-2">
      <span
        class="text-base-content/40 text-xs tabular-nums"
        :style="{ minWidth: `${(seqWithPadding.length + 1) * 0.62}em` }"
      >
        {{ seqWithPadding }}
      </span>
      <span
        class="text-[11px] tracking-wide uppercase"
        :class="colorMapForType[log.type as keyof typeof colorMapForType]"
      >
        <HighlightText
          :text="log.type"
          :filter="logFilter"
        />
      </span>
      <div class="flex-1"></div>
      <button
        v-if="hasPolicyTarget && (can('localRuleEdit') || can('dnsPolicyEdit'))"
        type="button"
        class="btn btn-ghost btn-xs h-5 min-h-5 gap-0.5 px-1.5 text-[11px]"
        :title="$t('quickAddPolicy')"
        @click="openQuickPolicyForLog(log.payload)"
      >
        <PlusIcon class="h-3 w-3" />
        <span>{{ $t('quickAddPolicy') }}</span>
      </button>
      <span class="text-base-content/40 text-xs tabular-nums">
        <HighlightText
          :text="log.time"
          :filter="logFilter"
        />
      </span>
    </div>
    <div class="w-full leading-snug break-words">
      <HighlightText
        :text="log.payload"
        :filter="logFilter"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { can } from '@/assembly/backend'
import HighlightText from '@/components/common/HighlightText.vue'
import { useBounceOnVisible } from '@/composables/use-bounce-on-visible'
import { openQuickPolicyForLog } from '@/composables/use-quick-policy'
import { LOG_LEVEL } from '@/constant'
import { extractTargetFromLogPayload } from '@/helper/rule-policy'
import { logFilter } from '@/store/logs'
import type { LogWithSeq } from '@/types'
import { PlusIcon } from '@heroicons/vue/24/outline'
import { computed } from 'vue'

const props = defineProps<{
  log: LogWithSeq
}>()

const hasPolicyTarget = computed(() => Boolean(extractTargetFromLogPayload(props.log.payload)))

const seqWithPadding = computed(() => {
  return props.log.seq.toString().padStart(2, '0')
})

const colorMapForType = {
  [LOG_LEVEL.Trace]: 'text-success',
  [LOG_LEVEL.Debug]: 'text-accent',
  [LOG_LEVEL.Info]: 'text-info',
  [LOG_LEVEL.Warning]: 'text-warning',
  [LOG_LEVEL.Error]: 'text-error',
  [LOG_LEVEL.Fatal]: 'text-error',
  [LOG_LEVEL.Panic]: 'text-error',
}

useBounceOnVisible()
</script>
