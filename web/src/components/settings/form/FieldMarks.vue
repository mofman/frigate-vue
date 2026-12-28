<script setup lang="ts">
/** Icons after a field's name: needs a restart, or runs with another value. */
import { computed } from "vue";
import { RotateCw } from "@lucide/vue";
import { useT } from "@/composables/useT";
import InfoTip from "@/components/ui/InfoTip.vue";

const props = defineProps<{
  needsRestart: boolean;
  /** the value the camera is running with, when it is not the saved one */
  runtime?: { value: unknown };
}>();
const { t } = useT(["views/settings", "common"]);
const runtimeText = computed(() => {
  const value = props.runtime?.value;
  if (typeof value !== "boolean") return String(value);
  return t(value ? "common:button.on" : "common:button.off");
});
</script>

<template>
  <span
    v-if="needsRestart"
    class="field-mark"
    role="img"
    :aria-label="t('configForm.restartRequiredField')"
    :title="t('configForm.restartRequiredField')"
  >
    <RotateCw :size="12" />
  </span>
  <span v-if="runtime" class="field-mark is-runtime">
    <span>{{ t("button.overriddenLive") }}</span>
    <InfoTip :label="t('button.overriddenLive')">
      <p>{{ t("button.overriddenLiveTooltip") }}</p>
      <p>{{ t("button.overriddenLiveValue", { value: runtimeText }) }}</p>
    </InfoTip>
  </span>
</template>

<style scoped>
.field-mark {
  display: inline-flex;
  align-items: center;
  color: var(--text-tertiary);

  &.is-runtime {
    padding-inline-start: 8px;
    border-radius: var(--radius-pill);
    background: var(--warning-surface);
    color: var(--warning);
    font-size: var(--text-xs);
    font-weight: 500;
  }
}
</style>
