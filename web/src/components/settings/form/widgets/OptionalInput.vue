<script setup lang="ts">
/** A value that can be switched off, with another widget for the value. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { useFormContext, type WidgetProps } from "../context";
import { widgetFor } from "./index";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["common"]);
const form = useFormContext();

const inner = computed(
  () =>
    props.schema.anyOf?.find((branch) => branch.type !== "null") ??
    props.schema,
);
const isOn = computed(
  () => props.modelValue !== undefined && props.modelValue !== null,
);
const fallback = computed(
  () =>
    inner.value.default ??
    inner.value.minimum ??
    ([inner.value.type].flat().includes("string") ? "" : 0),
);
const widget = computed(() =>
  widgetFor(inner.value, props.options.innerWidget as string | undefined),
);
// a profile cannot unset a value, only the config file can
const canToggle = computed(() => !form.value.profileName);
</script>

<template>
  <div class="optional-input">
    <ToggleSwitch
      v-if="canToggle"
      :label="`${label}: ${t('button.enabled')}`"
      hide-label
      :model-value="isOn"
      :disabled="disabled"
      @update:model-value="
        emit('update:modelValue', $event ? fallback : undefined)
      "
    />
    <component
      :is="widget"
      v-bind="props"
      class="optional-input__value"
      :schema="inner"
      :model-value="isOn ? modelValue : fallback"
      :disabled="disabled || (canToggle && !isOn)"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </div>
</template>

<style scoped>
.optional-input {
  display: flex;
  align-items: center;
  gap: 14px;
}

.optional-input__value {
  flex: 1;
  min-inline-size: 0;
}
</style>
