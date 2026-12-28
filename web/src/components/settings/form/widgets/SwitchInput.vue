<script setup lang="ts">
/** Boolean. */
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import type { WidgetProps } from "../context";

defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
</script>

<template>
  <ToggleSwitch
    :input-id="id"
    :label="label"
    hide-label
    :model-value="modelValue === true"
    :disabled="disabled"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
